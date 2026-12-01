// Jämförelse mellan grupper: ett mått månad för månad för en region,
// uppdelat på kön (kvinnor och män) eller födelseregion (inrikes och
// utrikes födda). Totalen visas som en tunnare referenslinje. Den
// variabel som jämförs döljs i det gemensamma urvalet (via
// body[data-jamfor-grupp] i styles.css); den andra filtrerar fortfarande.
// Riket och SKR:s större städer går bara att välja för andelar, som i
// Utveckling över tid (beslut 2026-11-27). Alla värden kommer färdiga
// från tidsserier.json och oversikt.json.

import { linjediagram } from "../components/charts/linjediagram.js";
import {
  skapaDiagramkort, laggTillNyckelrad, ZOOMTEXT,
} from "../components/charts/gemensamt.js";
import {
  formatTal, formatProcent, formatForandring, svenskLocale,
} from "../format.js";

const GOTEBORG = "1480";
const ANTAL_REGIONER = ["1480", "0180", "1280"];

// Vilka grupper som jämförs och koden för totalen
const VARIABLER = {
  kon: { namn: "Kön", meta: "kon", total: "1+2", grupper: ["2", "1"] },
  fodelseregion: {
    namn: "Födelseregion", meta: "fodelseregion", total: "tot",
    grupper: ["in", "ut"],
  },
};

const tillstand = {
  matt: "arbetsloshet", region: GOTEBORG, jamfor: "kon", zoom: false,
};

function el(tagg, klass, text) {
  const e = document.createElement(tagg);
  if (klass) e.className = klass;
  if (text !== undefined) e.textContent = text;
  return e;
}

function namn(lista, kod) {
  return lista.find((x) => x.kod === kod)?.namn ?? kod;
}

function kortManad(text) {
  const [manad, ar] = text.split(" ");
  return `${manad.slice(0, 3)} ${ar}`;
}

export function ritaGrupper(element, {
  meta, tidsserier, index, oversikt, oversiktIndex, urval,
}) {
  const m = tidsserier.meta;
  const { manader } = tidsserier.data;
  const manadsnamn = meta.data.manadsnamn;
  const regioner = meta.data.regioner;
  const regionnamn = (kod) =>
    regioner.find((x) => x.region_kod === kod)?.region ?? kod;

  const mattLista = meta.data.matt
    .filter((x) => x.aldrar.includes(urval.alder));
  if (!mattLista.some((x) => x.kod === tillstand.matt)) {
    tillstand.matt = mattLista[0].kod;
  }
  const matt = mattLista.find((x) => x.kod === tillstand.matt);
  const arAndel = matt.typ === "andel";

  const tillatna = arAndel
    ? regioner.map((x) => x.region_kod) : ANTAL_REGIONER;
  if (!tillatna.includes(tillstand.region)) tillstand.region = GOTEBORG;

  // Den jämförda variabeln döljs i det gemensamma urvalet
  document.body.dataset.jamforGrupp = tillstand.jamfor;
  const variabel = VARIABLER[tillstand.jamfor];
  const annan = tillstand.jamfor === "kon" ? "fodelseregion" : "kon";

  const rita = () => ritaGrupper(element,
    { meta, tidsserier, index, oversikt, oversiktIndex, urval });

  element.replaceChildren();

  // --- Rubrik ---
  const avsnitt = el("section", "avsnitt");
  avsnitt.append(
    el("h2", null, "Jämförelse mellan grupper"),
    el("p", "avsnitt-text",
      `Månad för månad från ${manadsnamn[0]} till ${m.senaste_text}, ` +
      "uppdelat på kön eller födelseregion. Totalen visas som en tunnare " +
      "linje att jämföra med."),
  );

  // --- Val av jämförelse, mått och region ---
  const kort = el("div", "ds-kort urvalskort");
  const form = el("form", "ds-urval");
  form.addEventListener("submit", (h) => h.preventDefault());

  const jamforFalt = el("div", "ds-falt");
  const jamforEtikett = el("span", null, "Jämför");
  jamforEtikett.id = "etikett-jamfor-grupp";
  const segment = el("div", "ds-segment");
  segment.setAttribute("role", "group");
  segment.setAttribute("aria-labelledby", jamforEtikett.id);
  for (const [kod, v] of Object.entries(VARIABLER)) {
    const b = el("button", null, v.namn);
    b.type = "button";
    b.setAttribute("aria-pressed", String(kod === tillstand.jamfor));
    b.addEventListener("click", () => {
      if (tillstand.jamfor === kod) return;
      tillstand.jamfor = kod;
      rita();
      element.querySelector('.ds-segment [aria-pressed="true"]')?.focus();
    });
    segment.append(b);
  }
  jamforFalt.append(jamforEtikett, segment);

  const mattFalt = el("label", "ds-falt");
  const mattVal = el("select");
  for (const [typ, rubrik] of [["andel", "Andelar"], ["antal", "Antal"]]) {
    const grupp = el("optgroup");
    grupp.label = rubrik;
    for (const x of mattLista.filter((x) => x.typ === typ)) {
      const o = el("option", null, x.namn);
      o.value = x.kod;
      o.selected = x.kod === tillstand.matt;
      grupp.append(o);
    }
    if (grupp.children.length > 0) mattVal.append(grupp);
  }
  mattVal.addEventListener("change", () => {
    tillstand.matt = mattVal.value;
    rita();
    element.querySelector(".mattval")?.focus();
  });
  mattVal.className = "mattval";
  mattFalt.append("Mått", mattVal);

  const regionFalt = el("label", "ds-falt");
  const regionVal = el("select");
  regionVal.className = "regionval";
  for (const grupp of ["Riket", "Storstad", "Större stad"]) {
    const og = el("optgroup");
    og.label = grupp === "Storstad" ? "Storstäder"
      : grupp === "Större stad" ? "Större städer (SKR)" : "Riket";
    regioner
      .filter((x) => x.grupp === grupp && tillatna.includes(x.region_kod))
      .sort((a, b) => a.region.localeCompare(b.region, "sv"))
      .forEach((x) => {
        const o = el("option", null, x.region);
        o.value = x.region_kod;
        o.selected = x.region_kod === tillstand.region;
        og.append(o);
      });
    if (og.children.length > 0) regionVal.append(og);
  }
  regionVal.addEventListener("change", () => {
    tillstand.region = regionVal.value;
    rita();
    element.querySelector(".regionval")?.focus();
  });
  regionFalt.append("Region", regionVal);

  form.append(jamforFalt, mattFalt, regionFalt);
  kort.append(form);
  if (!arAndel) {
    kort.append(el("p", "urvalstips",
      "För antal kan Göteborg, Stockholm och Malmö väljas. Välj en andel " +
      "för att se riket och de större städerna."));
  }

  // --- Diagram: grupperna i s1 och s2, totalen som referenslinje ---
  const nyckel = (gruppkod) => {
    const u = { ...urval, [tillstand.jamfor]: gruppkod };
    return [tillstand.region, u.kon, u.fodelseregion, u.alder, matt.kod]
      .join("|");
  };
  const lista = meta.data[variabel.meta];
  const serier = [
    ...variabel.grupper.map((kod, i) => ({
      kod, namn: namn(lista, kod), klass: `s${i + 1}`,
    })),
    { kod: variabel.total, namn: "Totalt", klass: "total" },
  ].map((s) => ({
    ...s,
    varden: index.get(nyckel(s.kod)) ?? manader.map(() => null),
  }));

  const format = arAndel ? formatProcent : formatTal;
  const urvalsdelar = [`Ålder: ${namn(meta.data.alder, urval.alder)}`];
  if (annan === "kon") {
    urvalsdelar.push(urval.kon === "1+2" ? "Kvinnor och män"
      : namn(meta.data.kon, urval.kon));
  } else {
    urvalsdelar.push(urval.fodelseregion === "tot"
      ? "Inrikes och utrikes födda"
      : namn(meta.data.fodelseregion, urval.fodelseregion));
  }
  const period = `${kortManad(manadsnamn[0])}–` +
    `${kortManad(manadsnamn.at(-1))}`;
  const region = regionnamn(tillstand.region);

  const diagramplats = el("div", "diagramplats");
  const delar = skapaDiagramkort(diagramplats, {
    titel: `${matt.namn} efter ${variabel.namn.toLowerCase()}, ` +
      (arAndel ? "procent" : "antal personer"),
    urvalstext: urvalsdelar.join(" · "),
    metatext: `${region} · ${period}` +
      (tillstand.zoom ? ` · ${ZOOMTEXT}` : ""),
    hjalptext: "För muspekaren över diagrammet, eller markera det och " +
      "använd vänster- och högerpil, för att se värdena för en månad.",
    kalla: m.kalla,
    zoom: {
      pa: tillstand.zoom,
      vidByte: (z) => {
        tillstand.zoom = z;
        rita();
        element.querySelector(".zoomknapp")?.focus();
      },
    },
    nedladdning: {
      filnamn: `${matt.kod}_${tillstand.jamfor}_${tillstand.region}_` +
        urval.alder,
      rubriker: ["Månad", ...serier.map((s) => s.namn)],
      rader: manader.map((man, i) =>
        [man, ...serier.map((s) => s.varden[i])]),
    },
  });

  avsnitt.append(kort, diagramplats);
  element.append(avsnitt);

  // Förändringarna per grupp, färdiga från oversikt.json
  const om = oversikt.meta;
  const enhet = arAndel ? "p.e." : "%";
  laggTillNyckelrad(delar, serier.map((s) => {
    const r = oversiktIndex.get(nyckel(s.kod));
    return {
      namn: s.namn,
      klass: s.klass,
      forandringar: [
        { varde: formatForandring(r?.forandring_manad),
          text: `${enhet} mot ${om.jamfor_manad_text}` },
        { varde: formatForandring(r?.forandring_ar),
          text: `${enhet} mot ${om.jamfor_ar_text}` },
      ],
    };
  }), `Senaste månaden, ${om.senaste_text}`);

  // Totalen ritas först så att grupperna ligger ovanpå
  linjediagram(delar, {
    manader,
    manadsnamn,
    serier: [serier.at(-1), ...serier.slice(0, -1)],
    format,
    zoom: tillstand.zoom,
    axelformat: arAndel
      ? (v) => `${svenskLocale.format(",~f")(v)} %`
      : svenskLocale.format(",.0f"),
  });

  // Tabell med värdena, senaste månaden först
  const tabell = el("table", "ds-tabell");
  const huvud = tabell.createTHead().insertRow();
  for (const [text, klass] of [["Månad", null],
    ...serier.map((s) => [s.namn, "tal"])]) {
    const th = el("th", klass, text);
    th.scope = "col";
    huvud.append(th);
  }
  const kropp = tabell.createTBody();
  for (let i = manader.length - 1; i >= 0; i--) {
    const rad = kropp.insertRow();
    const th = el("th", null, manadsnamn[i]);
    th.scope = "row";
    rad.append(th,
      ...serier.map((s) => el("td", "tal", format(s.varden[i]))));
  }
  delar.tabell.append(tabell);
}
