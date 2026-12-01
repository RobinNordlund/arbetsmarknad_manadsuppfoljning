// Gemensamma delar för alla diagram enligt Robins designsystem:
// diagramkort (figure.ds-diagram) med rubrik, urval, verktyg, meta,
// svg.ds-plot, hjälptext, källrad och utfällbar tabell.
// Inga färger sätts här; de kommer från klasserna i komponenter.css.

import { skapaKallrad } from "../kallrad.js";
import {
  laddaNerCsv, laddaNerXlsx, laddaNerSvg, laddaNerPng,
} from "./export.js";

// Diagrammen ritas i ett fast koordinatsystem och skalas med CSS
export const BREDD = 760;
export const HOJD = 320;

function el(tagg, klass, text) {
  const e = document.createElement(tagg);
  if (klass) e.className = klass;
  if (text !== undefined) e.textContent = text;
  return e;
}

let menyNummer = 0;

// Ikon för nedladdning (pil ner mot en linje), ritad med currentColor
function nedladdningsikon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M12 4v11M7 10l5 5 5-5M5 20h14");
  svg.append(path);
  return svg;
}

// Knapp med en meny: PNG, SVG, Excel och CSV. Menyn stängs med Escape,
// klick utanför eller när ett val görs.
function nedladdningsmeny(delar, texter, data) {
  const { filnamn, rubriker, rader } = data;
  const bas = filnamn.replace(/\.[a-z]+$/i, "");
  const omslag = el("div", "nedladdning");
  const knapp = el("button", "ds-knapp ikonknapp");
  knapp.type = "button";
  knapp.title = "Ladda ner";
  knapp.setAttribute("aria-label", "Ladda ner diagram eller data");
  knapp.setAttribute("aria-expanded", "false");
  const menyId = `nedladdning-${++menyNummer}`;
  knapp.setAttribute("aria-controls", menyId);
  knapp.append(nedladdningsikon());

  const meny = el("div", "nedladdning-meny");
  meny.id = menyId;
  meny.hidden = true;
  const val = [
    ["Diagram", [
      ["Bild (PNG)", () => laddaNerPng(`${bas}.png`, delar, texter)],
      ["Vektorbild (SVG)", () => laddaNerSvg(`${bas}.svg`, delar, texter)],
    ]],
    ["Data", [
      ["Excel (xlsx)", () => laddaNerXlsx(`${bas}.xlsx`, rubriker, rader,
        texter.kalla)],
      ["CSV", () => laddaNerCsv(`${bas}.csv`, rubriker, rader,
        texter.kalla)],
    ]],
  ];
  for (const [rubrik, alternativ] of val) {
    meny.append(el("p", "nedladdning-rubrik", rubrik));
    for (const [text, gor] of alternativ) {
      const b = el("button", null, text);
      b.type = "button";
      b.addEventListener("click", () => {
        stang(true);
        gor();
      });
      meny.append(b);
    }
  }

  function stang(fokus = false) {
    if (meny.hidden) return;
    meny.hidden = true;
    knapp.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", utanfor);
    if (fokus) knapp.focus();
  }
  function utanfor(h) {
    if (!omslag.contains(h.target)) stang();
  }
  knapp.addEventListener("click", () => {
    if (!meny.hidden) return stang();
    meny.hidden = false;
    knapp.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", utanfor);
    meny.querySelector("button").focus();
  });
  omslag.addEventListener("keydown", (h) => {
    if (h.key === "Escape") {
      h.preventDefault();
      stang(true);
      return;
    }
    if (meny.hidden || !["ArrowDown", "ArrowUp"].includes(h.key)) return;
    const knappar = [...meny.querySelectorAll("button")];
    const i = knappar.indexOf(document.activeElement);
    const steg = h.key === "ArrowDown" ? 1 : -1;
    h.preventDefault();
    knappar[(i + steg + knappar.length) % knappar.length].focus();
  });
  omslag.addEventListener("focusout", (h) => {
    if (!omslag.contains(h.relatedTarget)) stang();
  });

  omslag.append(knapp, meny);
  return omslag;
}

// Skapar diagramkortet. Returnerar delarna som diagrammet och vyn fyller.
// nedladdning = { filnamn, rubriker, rader } ger en ikonknapp med
// PNG, SVG, Excel och CSV. zoom = { pa, vidByte } ger en liten knapp
// ovanför y-axeln: axeln börjar på noll som standard och kan zoomas in
// till värdenas spann; vidByte(nyZoom) ritar om diagrammet.
export function skapaDiagramkort(element, {
  titel, urvalstext, metatext, kalla, hjalptext, nedladdning, zoom,
  tabelltitel = "Visa värden i tabell",
}) {
  const figur = el("figure", "ds-diagram");
  figur.style.position = "relative";

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const delar = { figur, svg };

  const huvud = el("div", "ds-diagram-huvud");
  const rubrik = el("div");
  rubrik.append(el("h3", null, titel));
  if (urvalstext) rubrik.append(el("p", "ds-diagram-urval", urvalstext));
  huvud.append(rubrik);
  if (nedladdning) {
    huvud.append(nedladdningsmeny(delar,
      { titel, urvalstext, metatext, kalla }, nedladdning));
  }
  figur.append(huvud);
  if (metatext) figur.append(el("p", "ds-diagram-meta", metatext));

  // Zoomknappen ligger direkt ovanför y-axeln
  let ovanPlot = svg;
  if (zoom) {
    ovanPlot = el("div", "zoomrad");
    const knapp = el("button", "zoomknapp",
      zoom.pa ? "Visa från noll" : "Zooma in");
    knapp.type = "button";
    knapp.setAttribute("aria-pressed", String(zoom.pa));
    knapp.title = zoom.pa ? "Låt y-axeln börja på noll"
      : "Anpassa y-axeln efter värdena";
    knapp.addEventListener("click", () => zoom.vidByte(!zoom.pa));
    ovanPlot.append(knapp);
    figur.append(ovanPlot);
  }
  delar.ovanPlot = ovanPlot;

  svg.setAttribute("class", "ds-plot");
  svg.setAttribute("viewBox", `0 0 ${BREDD} ${HOJD}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", titel);
  figur.append(svg);

  if (hjalptext) figur.append(el("p", "ds-diagram-meta hjalptext", hjalptext));
  figur.append(skapaKallrad(kalla));

  const utfallbar = el("details", "ds-utfallbar");
  const tabell = el("div", "tabellrulle");
  utfallbar.append(el("summary", null, tabelltitel), tabell);
  figur.append(utfallbar);

  element.append(figur);
  delar.tabell = tabell;
  return delar;
}

// Diskret rad med förändringarna för varje serie (mot föregående månad
// och samma månad föregående år),
// mellan metaraden och diagrammet. Allt kommer färdigformaterat.
// serier = [{ namn, klass: "s1",
//             forandringar: [{ varde: "+0,2", text: "p.e. mot juli 2026" }] }]
export function laggTillNyckelrad({ figur, svg, ovanPlot }, serier, rubrik) {
  const rad = el("div", "nyckelrad");
  rad.setAttribute("role", "group");
  rad.setAttribute("aria-label", rubrik);
  for (const s of serier) {
    const del = el("div", "nyckelrad-serie");
    const namn = el("p", "nyckelrad-namn");
    namn.append(el("span", `nyckelrad-markor ${s.klass}`), s.namn);
    namn.firstChild.setAttribute("aria-hidden", "true");
    del.append(namn);
    for (const f of s.forandringar) {
      const p = el("p", "nyckelrad-forandring");
      p.append(el("b", null, f.varde), ` ${f.text}`);
      del.append(p);
    }
    rad.append(del);
  }
  figur.insertBefore(rad, ovanPlot ?? svg);
}

// Text till metaraden när axeln inte börjar på noll
export const ZOOMTEXT = "y-axeln börjar inte på noll";

// Verktygstips inuti diagramkortet (div.ds-tips)
export function skapaTips(figur) {
  const tips = el("div", "ds-tips");
  tips.setAttribute("role", "tooltip");
  tips.hidden = true;
  figur.append(tips);
  return {
    visa(innehall, x, y) {
      tips.replaceChildren(...innehall);
      tips.hidden = false;
      // Placera till höger om punkten, eller till vänster nära kanten
      const bredd = tips.offsetWidth;
      const vanster = x + 16 + bredd > figur.clientWidth
        ? x - 16 - bredd : x + 16;
      tips.style.left = `${Math.max(0, vanster)}px`;
      tips.style.top = `${y}px`;
    },
    dolj() {
      tips.hidden = true;
    },
  };
}
