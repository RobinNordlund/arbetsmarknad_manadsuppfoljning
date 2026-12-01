// Nedladdning av diagram och data: PNG, SVG, Excel (xlsx) och CSV.
// Inga beroenden: xlsx-filen byggs som en okomprimerad zip-fil här.
// Bilderna får rubrik, urval, metarad och källrad, och färgerna från
// valt tema bakas in, eftersom de annars kommer från CSS-klasserna.

const SVGNS = "http://www.w3.org/2000/svg";

// Egenskaper som kopieras från CSS till attribut i den sparade bilden
const STILAR = [
  "fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray",
  "stroke-linejoin", "stroke-linecap", "stroke-opacity", "opacity",
  "font-family", "font-size", "font-weight", "text-anchor",
  "dominant-baseline",
];

function sparaBlob(blob, filnamn) {
  const lank = document.createElement("a");
  lank.href = URL.createObjectURL(blob);
  lank.download = filnamn;
  document.body.append(lank);
  lank.click();
  lank.remove();
  setTimeout(() => URL.revokeObjectURL(lank.href), 1000);
}

// ---------- Data: CSV och Excel ----------

// Rader med en tom rad och källraden sist, som i tabellerna
function medKalla(rader, kalla) {
  return kalla ? [...rader, [], [kalla]] : rader;
}

// CSV med semikolon och decimalkomma, som svenska Excel vill ha
export function laddaNerCsv(filnamn, rubriker, rader, kalla) {
  const cell = (v) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "number" ? String(v).replace(".", ",") : String(v);
    return /[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const text = medKalla([rubriker, ...rader], kalla)
    .map((rad) => rad.map(cell).join(";")).join("\r\n");
  sparaBlob(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }),
    filnamn);
}

const xml = (s) => String(s).replace(/[<>&"]/g, (t) =>
  ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[t]);

// Kolumnnamn i Excel: 0 -> A, 26 -> AA
function kolumn(i) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
}

function arbetsblad(rubriker, rader, kalla) {
  const alla = medKalla([rubriker, ...rader], kalla);
  const xmlRader = alla.map((rad, r) => {
    const celler = rad.map((v, k) => {
      const ref = `${kolumn(k)}${r + 1}`;
      // Rubrikraden fet (stil 1), övrigt standard
      const stil = r === 0 ? ' s="1"' : "";
      if (v === null || v === undefined || v === "") return "";
      if (typeof v === "number" && Number.isFinite(v)) {
        return `<c r="${ref}"${stil}><v>${v}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"${stil}><is><t>${xml(v)}</t>` +
        "</is></c>";
    }).join("");
    return `<row r="${r + 1}">${celler}</row>`;
  }).join("");
  // Första kolumnen bredare (namn och månader)
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/' +
    '2006/main"><sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" ' +
    'state="frozen"/></sheetView></sheetViews>' +
    '<cols><col min="1" max="1" width="32" customWidth="1"/>' +
    `<col min="2" max="${Math.max(2, rubriker.length)}" width="18" ` +
    'customWidth="1"/></cols>' +
    `<sheetData>${xmlRader}</sheetData></worksheet>`;
}

const XLSX_FILER = {
  "[Content_Types].xml":
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/' +
    'content-types"><Default Extension="rels" ContentType="application/' +
    'vnd.openxmlformats-package.relationships+xml"/><Default Extension=' +
    '"xml" ContentType="application/xml"/><Override PartName="/xl/' +
    'workbook.xml" ContentType="application/vnd.openxmlformats-' +
    'officedocument.spreadsheetml.sheet.main+xml"/><Override PartName=' +
    '"/xl/worksheets/sheet1.xml" ContentType="application/vnd.' +
    'openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.' +
    'openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
  "_rels/.rels":
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/' +
    '2006/relationships"><Relationship Id="rId1" Type="http://schemas.' +
    'openxmlformats.org/officeDocument/2006/relationships/' +
    'officeDocument" Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/' +
    '2006/main" xmlns:r="http://schemas.openxmlformats.org/' +
    'officeDocument/2006/relationships"><sheets><sheet name="Data" ' +
    'sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/' +
    '2006/relationships"><Relationship Id="rId1" Type="http://schemas.' +
    'openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
    'Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type=' +
    '"http://schemas.openxmlformats.org/officeDocument/2006/' +
    'relationships/styles" Target="styles.xml"/></Relationships>',
  "xl/styles.xml":
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/' +
    '2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"' +
    '/></font><font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '</fonts><fills count="2"><fill><patternFill patternType="none"/>' +
    '</fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/>' +
    '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId=' +
    '"0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs ' +
    'count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" ' +
    'xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" ' +
    'xfId="0" applyFont="1"/></cellXfs></styleSheet>',
};

// CRC-32 för zip-filen
const CRC_TABELL = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = CRC_TABELL[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// Okomprimerad zip-fil (metod 0) av { namn: text }
function zip(filer) {
  const kod = new TextEncoder();
  const delar = [];
  const katalog = [];
  let position = 0;
  const DATUM = 0x0021; // 1980-01-01

  for (const [namn, text] of Object.entries(filer)) {
    const namnBytes = kod.encode(namn);
    const data = kod.encode(text);
    const crc = crc32(data);

    const lokal = new DataView(new ArrayBuffer(30));
    lokal.setUint32(0, 0x04034B50, true);
    lokal.setUint16(4, 20, true);
    lokal.setUint16(6, 0x0800, true); // namn i UTF-8
    lokal.setUint16(8, 0, true);
    lokal.setUint16(10, 0, true);
    lokal.setUint16(12, DATUM, true);
    lokal.setUint32(14, crc, true);
    lokal.setUint32(18, data.length, true);
    lokal.setUint32(22, data.length, true);
    lokal.setUint16(26, namnBytes.length, true);
    lokal.setUint16(28, 0, true);
    delar.push(new Uint8Array(lokal.buffer), namnBytes, data);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014B50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, 0, true);
    central.setUint16(14, DATUM, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, namnBytes.length, true);
    central.setUint32(42, position, true);
    katalog.push(new Uint8Array(central.buffer), namnBytes);

    position += 30 + namnBytes.length + data.length;
  }

  const katalogStorlek = katalog.reduce((s, d) => s + d.length, 0);
  const slut = new DataView(new ArrayBuffer(22));
  const antal = Object.keys(filer).length;
  slut.setUint32(0, 0x06054B50, true);
  slut.setUint16(8, antal, true);
  slut.setUint16(10, antal, true);
  slut.setUint32(12, katalogStorlek, true);
  slut.setUint32(16, position, true);
  return new Blob([...delar, ...katalog, new Uint8Array(slut.buffer)],
    { type: "application/vnd.openxmlformats-officedocument." +
      "spreadsheetml.sheet" });
}

export function laddaNerXlsx(filnamn, rubriker, rader, kalla) {
  sparaBlob(zip({
    ...XLSX_FILER,
    "xl/worksheets/sheet1.xml": arbetsblad(rubriker, rader, kalla),
  }), filnamn);
}

// ---------- Bild: SVG och PNG ----------

// Bryter en text i rader på ungefär maxTecken tecken
function brytRader(text, maxTecken) {
  const rader = [];
  let rad = "";
  for (const ord of text.split(" ")) {
    if (rad && (rad + " " + ord).length > maxTecken) {
      rader.push(rad);
      rad = ord;
    } else {
      rad = rad ? `${rad} ${ord}` : ord;
    }
  }
  if (rad) rader.push(rad);
  return rader;
}

// Kopierar diagrammet med beräknade stilar som attribut, så att bilden
// ser likadan ut utanför sidan
function kopieraMedStilar(original) {
  const kopia = original.cloneNode(true);
  const fran = [original, ...original.querySelectorAll("*")];
  const till = [kopia, ...kopia.querySelectorAll("*")];
  const borttagna = [];
  fran.forEach((o, i) => {
    const stil = getComputedStyle(o);
    const k = till[i];
    if (stil.display === "none" || stil.visibility === "hidden") {
      borttagna.push(k);
      return;
    }
    for (const egenskap of STILAR) {
      const v = stil.getPropertyValue(egenskap);
      if (v) k.setAttribute(egenskap, v);
    }
    k.removeAttribute("class");
    k.removeAttribute("tabindex");
    k.removeAttribute("style");
  });
  borttagna.forEach((k) => k.remove());
  return kopia;
}

// Bygger en fristående svg med rubrik, urval, meta, diagram och källrad
function byggBild({ figur, svg }, { titel, urvalstext, metatext, kalla }) {
  const fig = getComputedStyle(figur);
  const farg = (variabel) => fig.getPropertyValue(variabel).trim();
  const bakgrund = fig.backgroundColor;
  const ink = farg("--ink");
  const muted = farg("--ink-muted");
  const typsnitt = "'Open Sans', Arial, Helvetica, sans-serif";

  const vy = svg.viewBox.baseVal;
  const PAD = 24;
  const bredd = vy.width + 2 * PAD;

  const ut = document.createElementNS(SVGNS, "svg");
  ut.setAttribute("xmlns", SVGNS);
  ut.setAttribute("font-family", typsnitt);

  const rader = [];
  let y = PAD;
  const text = (innehall, storlek, vikt, fyll) => {
    y += storlek * 1.3;
    rader.push({ innehall, storlek, vikt, fyll, y });
  };
  for (const r of brytRader(titel, 60)) text(r, 20, 800, ink);
  if (urvalstext) {
    y += 4;
    for (const r of brytRader(urvalstext, 100)) text(r, 13, 700, ink);
  }
  if (metatext) {
    y += 4;
    for (const r of brytRader(metatext, 100)) text(r, 13, 400, muted);
  }
  y += 12;
  const diagramY = y;
  y += vy.height + 8;
  const kallrader = kalla ? brytRader(kalla, 100) : [];
  for (const r of kallrader) text(r, 13, 400, muted);
  const hojd = y + PAD;

  ut.setAttribute("width", bredd);
  ut.setAttribute("height", hojd);
  ut.setAttribute("viewBox", `0 0 ${bredd} ${hojd}`);

  const yta = document.createElementNS(SVGNS, "rect");
  yta.setAttribute("width", bredd);
  yta.setAttribute("height", hojd);
  yta.setAttribute("fill", bakgrund);
  ut.append(yta);

  for (const r of rader) {
    const t = document.createElementNS(SVGNS, "text");
    t.setAttribute("x", PAD);
    t.setAttribute("y", r.y);
    t.setAttribute("font-size", r.storlek);
    t.setAttribute("font-weight", r.vikt);
    t.setAttribute("fill", r.fyll);
    t.textContent = r.innehall;
    ut.append(t);
  }

  const diagram = kopieraMedStilar(svg);
  diagram.setAttribute("x", PAD);
  diagram.setAttribute("y", diagramY);
  diagram.setAttribute("width", vy.width);
  diagram.setAttribute("height", vy.height);
  diagram.removeAttribute("role");
  diagram.removeAttribute("aria-label");
  ut.append(diagram);

  return { text: new XMLSerializer().serializeToString(ut), bredd, hojd };
}

export function laddaNerSvg(filnamn, delar, texter) {
  const { text } = byggBild(delar, texter);
  sparaBlob(new Blob([text], { type: "image/svg+xml;charset=utf-8" }),
    filnamn);
}

// PNG i dubbel upplösning, för skarpa bilder i rapporter och bildspel
export function laddaNerPng(filnamn, delar, texter) {
  const { text, bredd, hojd } = byggBild(delar, texter);
  const SKALA = 2;
  const bild = new Image();
  const url = URL.createObjectURL(
    new Blob([text], { type: "image/svg+xml;charset=utf-8" }));
  bild.onload = () => {
    const duk = document.createElement("canvas");
    duk.width = bredd * SKALA;
    duk.height = hojd * SKALA;
    const ctx = duk.getContext("2d");
    ctx.scale(SKALA, SKALA);
    ctx.drawImage(bild, 0, 0, bredd, hojd);
    URL.revokeObjectURL(url);
    duk.toBlob((blob) => sparaBlob(blob, filnamn), "image/png");
  };
  bild.onerror = () => {
    URL.revokeObjectURL(url);
    console.error("Bilden kunde inte skapas");
  };
  bild.src = url;
}
