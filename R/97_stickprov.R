# R/97_stickprov.R
# Stickprov: jämför slumpade värden i app/data/*.json mot SCB:s API.
# Läser bara app/data/ och R/00_installningar.R. Skriver bara i output/.
# Ingår inte i den vanliga körkedjan; körs vid behov, t.ex. efter
# ändringar i bearbetningen eller exporten.
#
# Körs från projektroten:
#   Rscript R/97_stickprov.R          nytt slumpat urval
#   Rscript R/97_stickprov.R 12345    samma urval som en tidigare körning

library(tidyverse)
library(pxweb)
library(here)
library(jsonlite)

source(here("R", "00_installningar.R"))

# Nytt urval varje körning; fröet skrivs ut så att körningen kan
# upprepas med samma urval
argument <- commandArgs(trailingOnly = TRUE)
fro <- if (length(argument) > 0) {
  as.integer(argument[1])
} else {
  as.integer(Sys.time()) %% 100000L
}
set.seed(fro)
pausa <- 0.5   # sekunder mellan anrop till SCB

# Koder för ArbStatusM enligt R/01_hamta_data.R och 10_bearbeta.R
arbstatus_koder <- c(
  sysselsatta = "000006HI",
  arbetslosa = "000004YH",
  arbetskraften = "000006IU",
  studerande = "000006IE",
  pensionarer = "000006IF",
  sjuka = "000006IG",
  ovriga = "000006IH",
  totalt = "000006I8",
  arbetsloshet = "000006II",
  arbetskraftsdeltagande = "000006IJ",
  sysselsattningsgrad = "000006IK"
)
belagenhet_koder <- c(arbetsstalle = "0000054D", bostad = "0000056A")

# --- Läsning och formatering av JSON ---

las <- function(fil) {
  fromJSON(here("app", "data", fil), simplifyVector = FALSE)
}

# null i JSON blir NA
nz <- function(x) if (is.null(x)) NA_real_ else as.numeric(x)

# Lista av JSON-objekt till tibble med valda fält
som_tibble <- function(lista, falt) {
  map(lista, \(r) {
    as_tibble(map(set_names(falt), \(f) {
      v <- r[[f]]
      if (is.null(v)) NA_real_ else v
    }))
  }) |>
    list_rbind()
}

# Serier i tidsserier-format till lång form, en rad per månad
serier_lang <- function(serier, manader) {
  map(serier, \(s) {
    nycklar <- as_tibble(s[names(s) != "varden"])
    nycklar |>
      slice(rep(1, length(manader))) |>
      mutate(manad = manader, varde = map_dbl(s$varden, nz))
  }) |>
    list_rbind()
}

# --- Hjälpfunktioner för SCB ---

# Månad t.ex. "2026M08" flyttad steg månader
manad_flytta <- function(manad, steg) {
  datum <- as.Date(paste0(str_sub(manad, 1, 4), "-",
                          str_sub(manad, 6, 7), "-01"))
  datum <- datum %m+% months(steg)
  paste0(year(datum), "M", sprintf("%02d", month(datum)))
}

# Hämtar celler från en pxweb-tabell. Mönster från R/01_hamta_data.R:
# en kolumn per ContentsCode, vänds till lång form med koder.
hamta_celler <- function(url, fraga) {
  px <- pxweb_get(url = url, query = fraga)
  Sys.sleep(pausa)
  as.data.frame(px, column.name.type = "code",
                variable.value.type = "code") |>
    as_tibble() |>
    pivot_longer(any_of(fraga$ContentsCode),
                 names_to = "tabellinnehall", values_to = "varde") |>
    rename(any_of(c(region_kod = "Region", manad = "Tid", kon = "Kon",
                    alder = "Alder", fodelseregion = "Fodelseregion",
                    inkomstniva = "FAT12m", bransch = "SNI2007"))) |>
    mutate(varde = as.numeric(varde))
}

# Oavrundade SCB-värden för ett mått, räknade på samma sätt som
# R/10_bearbeta.R: 65–74 år är summa av 65–69 och 70–74 år, och
# förankrade är inkomstnivå 3 av summa över alla inkomstnivåer.
scb_matt <- function(rad, manader) {
  if (rad$matt == "forankrade") {
    d <- hamta_celler(url_fat12, list(
      Region = rad$region,
      FAT12m = c("0", "1", "1-2", "2-3", "3"),
      Kon = rad$kon,
      Alder = rad$alder,
      Fodelseregion = rad$fodelseregion,
      ContentsCode = c("000000QC", "000000QD"),
      Tid = manader
    ))
    return(d |>
      summarise(varde = sum(varde[tabellinnehall == "000000QC" &
                                    inkomstniva == "3"]) /
                  sum(varde[tabellinnehall == "000000QD"]) * 100,
                .by = manad))
  }
  aldrar <- if (rad$alder == "65-74") c("65-69", "70-74") else "20-64"
  koder <- if (rad$matt == "sysselsattningsgrad" && rad$alder == "65-74") {
    c("sysselsatta", "totalt")
  } else {
    rad$matt
  }
  d <- hamta_celler(url_arbstatus, list(
    Region = rad$region,
    Kon = rad$kon,
    Alder = aldrar,
    Fodelseregion = rad$fodelseregion,
    ContentsCode = unname(arbstatus_koder[koder]),
    Tid = manader
  ))
  summa <- d |>
    summarise(varde = sum(varde), .by = c(manad, tabellinnehall))
  if (length(koder) == 1) {
    return(summa |> select(manad, varde))
  }
  summa |>
    pivot_wider(names_from = tabellinnehall, values_from = varde) |>
    transmute(manad,
              varde = .data[["000006HI"]] / .data[["000006I8"]] * 100)
}

# Oavrundade SCB-värden för sysselsatta per bransch (ArbStDoNMNN)
scb_bransch <- function(rad, manader) {
  hamta_celler(url_bransch, list(
    Region = rad$region,
    Kon = rad$kon,
    SNI2007 = rad$bransch,
    Fodelseregion = rad$fodelseregion,
    ContentsCode = unname(belagenhet_koder[rad$belagenhet]),
    Tid = manader
  )) |>
    select(manad, varde)
}

# --- Avrundning och förändring enligt R/99_exportera_json.R ---

avrunda_scb <- function(x, typ) {
  if (is.na(x)) return(NA_real_)
  if (typ == "andel") round(x, 1) else round(x)
}

# Procentenheter för andelar, procent för antal; null om föregående är 0
forandring_scb <- function(nu, tidigare, typ) {
  if (is.na(nu) || is.na(tidigare)) return(NA_real_)
  if (typ == "andel") return(round(nu - tidigare, 1))
  if (tidigare == 0) return(NA_real_)
  round((nu / tidigare - 1) * 100, 1)
}

varde_manad <- function(raw, manad) {
  v <- raw$varde[raw$manad == manad]
  if (length(v) == 0) NA_real_ else v[1]
}

# Jämför en rad i appen mot SCB. Förändringar kontrolleras om de finns.
jamfor <- function(fil, nyckel, typ, manad, raw, app) {
  nu <- varde_manad(raw, manad)
  kontroller <- tibble(
    falt = "varde",
    app = nz(app$varde),
    scb = avrunda_scb(nu, typ)
  )
  if ("forandring_manad" %in% names(app)) {
    fm <- forandring_scb(nu, varde_manad(raw, manad_flytta(manad, -1)), typ)
    fa <- forandring_scb(nu, varde_manad(raw, manad_flytta(manad, -12)), typ)
    kontroller <- bind_rows(kontroller, tibble(
      falt = c("forandring_manad", "forandring_ar"),
      app = c(nz(app$forandring_manad), nz(app$forandring_ar)),
      scb = c(fm, fa)
    ))
  }
  kontroller |>
    mutate(
      fil = fil,
      nyckel = nyckel,
      stammer = (is.na(app) & is.na(scb)) |
        (!is.na(app) & !is.na(scb) & abs(app - scb) < 1e-9),
      fel = NA_character_
    ) |>
    select(fil, nyckel, falt, app, scb, stammer, fel)
}

kontrollera_matt <- function(rad, fil, manader_hamtas, manad) {
  raw <- scb_matt(rad, manader_hamtas)
  typ <- etikett_matt$typ[etikett_matt$kod == rad$matt]
  nyckel <- paste(rad$region, rad$kon, rad$fodelseregion, rad$alder,
                  rad$matt, manad, sep = " | ")
  jamfor(fil, nyckel, typ, manad, raw, as.list(rad))
}

kontrollera_bransch <- function(rad, fil, manader_hamtas, manad) {
  raw <- scb_bransch(rad, manader_hamtas)
  nyckel <- paste(rad$region, rad$kon, rad$fodelseregion, rad$bransch,
                  rad$belagenhet, manad, sep = " | ")
  jamfor(fil, nyckel, "antal", manad, raw, as.list(rad))
}

# Körs per stickprov; ett fel i ett anrop stoppar inte resten
sakert <- function(uttryck, fil, nyckel) {
  tryCatch(uttryck, error = \(e) {
    tibble(fil = fil, nyckel = nyckel, falt = "API-fel", app = NA_real_,
           scb = NA_real_, stammer = FALSE, fel = conditionMessage(e))
  })
}

# --- Urval ---

senaste <- las("meta.json")$meta$senaste_manad

ov <- som_tibble(las("oversikt.json")$data,
                 c("region", "kon", "fodelseregion", "alder", "matt",
                   "varde", "forandring_manad", "forandring_ar")) |>
  filter(!is.na(varde))
ov_urval <- bind_rows(
  ov |> filter(alder == "20-64") |> slice_sample(n = 12),
  ov |> filter(alder == "65-74") |> slice_sample(n = 4)
)

ts_json <- las("tidsserier.json")$data
ts <- serier_lang(ts_json$serier, unlist(ts_json$manader)) |>
  filter(!is.na(varde))
ts_urval <- bind_rows(
  ts |> filter(manad == senaste) |> slice_sample(n = 2),
  ts |> filter(manad != senaste) |> slice_sample(n = 5)
)

br <- som_tibble(las("branscher.json")$data,
                 c("region", "kon", "fodelseregion", "bransch", "belagenhet",
                   "varde", "forandring_manad", "forandring_ar")) |>
  filter(!is.na(varde))
br_urval <- br |> slice_sample(n = 4)

bt_json <- las("bransch_tidsserier.json")$data
bt <- serier_lang(bt_json$serier, unlist(bt_json$manader)) |>
  filter(!is.na(varde))
bt_urval <- bind_rows(
  bt |> filter(manad == senaste) |> slice_sample(n = 1),
  bt |> filter(manad != senaste) |> slice_sample(n = 2)
)

# --- Kontroll ---

manader_ov <- c(manad_flytta(senaste, -12), manad_flytta(senaste, -1),
                senaste)

res_ov <- map(seq_len(nrow(ov_urval)), \(i) {
  rad <- ov_urval[i, ]
  nyckel <- paste(rad$region, rad$kon, rad$fodelseregion, rad$alder,
                  rad$matt, senaste, sep = " | ")
  sakert(kontrollera_matt(rad, "oversikt.json", manader_ov, senaste),
         "oversikt.json", nyckel)
})

res_ts <- map(seq_len(nrow(ts_urval)), \(i) {
  rad <- ts_urval[i, ]
  nyckel <- paste(rad$region, rad$kon, rad$fodelseregion, rad$alder,
                  rad$matt, rad$manad, sep = " | ")
  sakert(kontrollera_matt(rad, "tidsserier.json", rad$manad, rad$manad),
         "tidsserier.json", nyckel)
})

res_br <- map(seq_len(nrow(br_urval)), \(i) {
  rad <- br_urval[i, ]
  nyckel <- paste(rad$region, rad$kon, rad$fodelseregion, rad$bransch,
                  rad$belagenhet, senaste, sep = " | ")
  sakert(kontrollera_bransch(rad, "branscher.json", manader_ov, senaste),
         "branscher.json", nyckel)
})

res_bt <- map(seq_len(nrow(bt_urval)), \(i) {
  rad <- bt_urval[i, ]
  nyckel <- paste(rad$region, rad$kon, rad$fodelseregion, rad$bransch,
                  rad$belagenhet, rad$manad, sep = " | ")
  sakert(kontrollera_bransch(rad, "bransch_tidsserier.json", rad$manad,
                             rad$manad),
         "bransch_tidsserier.json", nyckel)
})

kontroller <- bind_rows(res_ov, res_ts, res_br, res_bt)
stickprov <- kontroller |>
  summarise(stammer_alla = all(stammer), .by = c(fil, nyckel))

# --- Resultat ---

cat("\nSlumpfrö:", fro, "\n")
cat("Stickprov (JSON-värden):", nrow(stickprov), "\n")
cat("  - oversikt:", nrow(ov_urval), " tidsserier:", nrow(ts_urval),
    " branscher:", nrow(br_urval), " bransch_tidsserier:", nrow(bt_urval),
    "\n")
cat("Stickprov som stämmer helt:", sum(stickprov$stammer_alla), "av",
    nrow(stickprov), "\n")
cat("Kontroller (värden och förändringar):", nrow(kontroller),
    " stämmer:", sum(kontroller$stammer), "\n\n")

avvikelser <- kontroller |>
  filter(!stammer) |>
  select(fil, nyckel, falt, app, scb, fel)
if (nrow(avvikelser) == 0) {
  cat("Inga avvikelser.\n")
} else {
  cat("Avvikelser:\n")
  print(avvikelser, n = Inf, width = Inf)
}

write_csv(kontroller, here("output", "stickprov_resultat.csv"))
cat("\nResultat sparat i output/stickprov_resultat.csv\n")

# Avvikelser ger felkod, så att körningen syns som misslyckad
if (nrow(avvikelser) > 0) quit(status = 1)
