/* Kommuneblik – laver Excel-filer (xlsx) med tal og et rigtigt Excel-diagram, der bygger på tallene i arket.
   Ingen eksterne biblioteker: filen skrives som OOXML og pakkes i en zip her i browseren.

   KBExcel.lavXlsx(ark) -> Promise<Blob>
   ark = [{ navn, rows, bredder?, frys?: [rækker, kolonner], filter?: true,
            diagram?: { type, titel, hoved, kat: { r0, r1, c, tal }, serier: [{ navn, c, farve }], total?, dec, min?, max?,
                        omvendt?, skip?, fra: [kol, række], til: [kol, række] },
            billede?: { data: Uint8Array (png), fra: [kol, række], b, h } }]
   rows er en liste af rækker; en celle er null, et tal, en tekst eller { v, s } med en typografi (STIL). */
(function (rod) {
  const STIL = { normal: 0, fed: 1, tal0: 2, tal1: 3, tal2: 4, titel: 5, ombryd: 6, svag: 7, hoved: 8 };
  const X = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const kol = i => { let s = ''; i += 1; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const ref = (r, c) => kol(c) + (r + 1);
  const absRef = (ark, r0, c0, r1, c1) => `'${ark.replace(/'/g, "''")}'!$${kol(c0)}$${r0 + 1}` + (r1 == null ? '' : `:$${kol(c1)}$${r1 + 1}`);
  const vaerdi = x => (x != null && typeof x === 'object') ? x.v : x;

  /* ---------- regneark ---------- */
  function arkXML(a, rid) {
    const rows = a.rows.map((row, r) => {
      const celler = (row || []).map((c0, k) => {
        if (c0 == null || c0 === '') return '';
        const o = typeof c0 === 'object' ? c0 : { v: c0 };
        if (o.v == null || o.v === '') return '';
        const s = o.s ? ` s="${o.s}"` : '';
        if (typeof o.v === 'number') return isFinite(o.v) ? `<c r="${ref(r, k)}"${s}><v>${o.v}</v></c>` : '';
        return `<c r="${ref(r, k)}"${s} t="inlineStr"><is><t xml:space="preserve">${X(o.v)}</t></is></c>`;
      }).join('');
      return `<row r="${r + 1}">${celler}</row>`;
    }).join('');
    let view = '<sheetView workbookViewId="0"/>';
    if (a.frys) {
      const [fr, fk] = a.frys;
      const pane = fr && fk ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight';
      view = `<sheetView workbookViewId="0"><pane${fk ? ` xSplit="${fk}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${ref(fr, fk)}" activePane="${pane}" state="frozen"/><selection pane="${pane}"/></sheetView>`;
    }
    const cols = a.bredder ? `<cols>${a.bredder.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const bred = Math.max(1, ...a.rows.map(r => (r || []).length));
    const filter = a.filter ? `<autoFilter ref="A1:${ref(a.rows.length - 1, bred - 1)}"/>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews>${view}</sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rows}</sheetData>${filter}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>${rid ? `<drawing r:id="${rid}"/>` : ''}</worksheet>`;
  }

  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.0"/><numFmt numFmtId="166" formatCode="#,##0.00"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="14"/><name val="Calibri"/><family val="2"/></font><font><sz val="10"/><color rgb="FF5F5F5F"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="bottom"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  /* ---------- diagram (DrawingML chart) ---------- */
  const fyld = hex => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
  const rich = (t, sz, b) => `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b ? 1 : 0}"/></a:pPr><a:r><a:rPr lang="da-DK" sz="${sz}" b="${b ? 1 : 0}"/><a:t>${X(t)}</a:t></a:r></a:p></c:rich></c:tx>`;
  const txPr = (sz, hex) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}">${fyld(hex)}</a:defRPr></a:pPr><a:endParaRPr lang="da-DK"/></a:p></c:txPr>`;
  function cache(rows, r0, r1, c, tal) {
    let s = '';
    for (let r = r0; r <= r1; r++) {
      const v = vaerdi(rows[r] && rows[r][c]);
      if (tal ? (typeof v === 'number' && isFinite(v)) : (v != null && v !== '')) s += `<c:pt idx="${r - r0}"><c:v>${X(v)}</c:v></c:pt>`;
    }
    return (tal ? '<c:formatCode>General</c:formatCode>' : '') + `<c:ptCount val="${r1 - r0 + 1}"/>${s}`;
  }
  function diagramXML(d, arkNavn, rows) {
    const k = d.kat;
    const kat = k.tal
      ? `<c:cat><c:numRef><c:f>${absRef(arkNavn, k.r0, k.c, k.r1, k.c)}</c:f><c:numCache>${cache(rows, k.r0, k.r1, k.c, true)}</c:numCache></c:numRef></c:cat>`
      : `<c:cat><c:strRef><c:f>${absRef(arkNavn, k.r0, k.c, k.r1, k.c)}</c:f><c:strCache>${cache(rows, k.r0, k.r1, k.c, false)}</c:strCache></c:strRef></c:cat>`;
    const ser = (s, i, slags) => {
      const tx = `<c:tx><c:strRef><c:f>${absRef(arkNavn, d.hoved, s.c)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${X(s.navn)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`;
      const val = `<c:val><c:numRef><c:f>${absRef(arkNavn, k.r0, s.c, k.r1, s.c)}</c:f><c:numCache>${cache(rows, k.r0, k.r1, s.c, true)}</c:numCache></c:numRef></c:val>`;
      const id = `<c:idx val="${i}"/><c:order val="${i}"/>`;
      if (slags === 'linje') return `<c:ser>${id}${tx}<c:spPr><a:ln w="28575" cap="rnd">${fyld(s.farve)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>${kat}${val}<c:smooth val="0"/></c:ser>`;
      if (slags === 'prik') return `<c:ser>${id}${tx}<c:spPr><a:ln w="28575"><a:noFill/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr>${fyld(s.farve)}<a:ln w="12700">${fyld('FFFFFF')}</a:ln></c:spPr></c:marker>${kat}${val}<c:smooth val="0"/></c:ser>`;
      return `<c:ser>${id}${tx}<c:spPr>${fyld(s.farve)}<a:ln><a:noFill/></a:ln></c:spPr><c:invertIfNegative val="0"/>${kat}${val}</c:ser>`;
    };
    const A1 = 50010, A2 = 50020, ids = `<c:axId val="${A1}"/><c:axId val="${A2}"/>`;
    const vandret = d.type.startsWith('vandret'), stablet = /stablet/i.test(d.type);
    let plot;
    if (d.type === 'linje') {
      plot = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${d.serier.map((s, i) => ser(s, i, 'linje')).join('')}<c:marker val="1"/>${ids}</c:lineChart>`;
    } else {
      plot = `<c:barChart><c:barDir val="${vandret ? 'bar' : 'col'}"/><c:grouping val="${stablet ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${d.serier.map((s, i) => ser(s, i, 'soejle')).join('')}<c:gapWidth val="${vandret ? 35 : 55}"/>${stablet ? '<c:overlap val="100"/>' : ''}${ids}</c:barChart>`;
      if (d.total) plot += `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser(d.total, d.serier.length, 'prik')}<c:marker val="1"/>${ids}</c:lineChart>`;
    }
    const fmt = d.dec === 0 ? '#,##0' : d.dec === 1 ? '#,##0.0' : '#,##0.00';
    const akse = `<a:ln w="9525">${fyld('C2C2C2')}</a:ln>`;
    const catAx = `<c:catAx><c:axId val="${A1}"/><c:scaling><c:orientation val="${d.omvendt ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${vandret ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr>${akse}</c:spPr>${txPr(900, '404040')}<c:crossAx val="${A2}"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/>${d.skip ? `<c:tickLblSkip val="${d.skip}"/>` : ''}<c:noMultiLvlLbl val="0"/></c:catAx>`;
    const valAx = `<c:valAx><c:axId val="${A2}"/><c:scaling><c:orientation val="minMax"/>${d.max != null ? `<c:max val="${d.max}"/>` : ''}${d.min != null ? `<c:min val="${d.min}"/>` : ''}</c:scaling><c:delete val="0"/><c:axPos val="${vandret ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="9525">${fyld('E3E3E0')}</a:ln></c:spPr></c:majorGridlines>${d.yTitel ? `<c:title>${rich(d.yTitel, 900, false)}<c:overlay val="0"/></c:title>` : ''}<c:numFmt formatCode="${fmt}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900, '5F5F5F')}<c:crossAx val="${A1}"/><c:crosses val="${d.omvendt ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
    const antal = d.serier.length + (d.total ? 1 : 0);
    const legend = antal > 1 ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${txPr(900, '404040')}</c:legend>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title>${rich(d.titel, 1300, true)}<c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}${catAx}${valAx}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${fyld('FFFFFF')}<a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"/></a:pPr><a:endParaRPr lang="da-DK"/></a:p></c:txPr></c:chartSpace>`;
  }

  const anker = (c, r) => `<xdr:col>${c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>0</xdr:rowOff>`;
  function tegningXML(a, ridDiagram, ridBillede) {
    let s = '';
    if (a.billede) {
      const b = a.billede;
      s += `<xdr:oneCellAnchor><xdr:from>${anker(b.fra[0], b.fra[1])}</xdr:from><xdr:ext cx="${Math.round(b.b * 9525)}" cy="${Math.round(b.h * 9525)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="3" name="Kort" descr="${X(b.beskrivelse || 'Kort')}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${ridBillede}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
    }
    if (a.diagram) {
      const d = a.diagram;
      s += `<xdr:twoCellAnchor editAs="oneCell"><xdr:from>${anker(d.fra[0], d.fra[1])}</xdr:from><xdr:to>${anker(d.til[0], d.til[1])}</xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Figur"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${ridDiagram}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${s}</xdr:wsDr>`;
  }

  /* ---------- zip ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function deflate(b) {
    if (typeof CompressionStream === 'undefined') return null;
    try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return null; }
  }
  async function zip(filer) {
    const enc = new TextEncoder(), lokal = [], central = [];
    const nu = new Date(), tid = (nu.getHours() << 11) | (nu.getMinutes() << 5) | (nu.getSeconds() >> 1);
    const dato = ((nu.getFullYear() - 1980) << 9) | ((nu.getMonth() + 1) << 5) | nu.getDate();
    let off = 0;
    for (const f of filer) {
      const navn = enc.encode(f.navn), raa = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(raa);
      const z = raa.length > 256 ? await deflate(raa) : null;
      const metode = z && z.length < raa.length ? 8 : 0, data = metode ? z : raa;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, metode, true);
      h.setUint16(10, tid, true); h.setUint16(12, dato, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true);
      h.setUint32(22, raa.length, true); h.setUint16(26, navn.length, true); h.setUint16(28, 0, true);
      lokal.push(new Uint8Array(h.buffer), navn, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, metode, true); c.setUint16(12, tid, true); c.setUint16(14, dato, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, raa.length, true); c.setUint16(28, navn.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), navn);
      off += 30 + navn.length + data.length;
    }
    const cd = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, filer.length, true); e.setUint16(10, filer.length, true); e.setUint32(12, cd, true); e.setUint32(16, off, true);
    return new Blob([...lokal, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- samlet fil ---------- */
  async function lavXlsx(ark) {
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const rels = xs => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${xs.map(([id, type, mål]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${mål}"/>`).join('')}</Relationships>`;
    const filer = [], over = [];
    let nTegning = 0, nDiagram = 0, nBillede = 0;
    ark.forEach((a, i) => {
      const n = i + 1;
      let rid = null;
      if (a.diagram || a.billede) {
        nTegning++; rid = 'rId1';
        filer.push({ navn: `xl/worksheets/_rels/sheet${n}.xml.rels`, data: rels([['rId1', 'drawing', `../drawings/drawing${nTegning}.xml`]]) });
        const tr = [];
        let ridD = null, ridB = null;
        if (a.diagram) {
          nDiagram++; ridD = 'rId1'; tr.push([ridD, 'chart', `../charts/chart${nDiagram}.xml`]);
          filer.push({ navn: `xl/charts/chart${nDiagram}.xml`, data: diagramXML(a.diagram, a.navn, a.rows) });
          over.push([`/xl/charts/chart${nDiagram}.xml`, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml']);
        }
        if (a.billede) {
          nBillede++; ridB = 'rId2'; tr.push([ridB, 'image', `../media/image${nBillede}.png`]);
          filer.push({ navn: `xl/media/image${nBillede}.png`, data: a.billede.data });
        }
        filer.push({ navn: `xl/drawings/_rels/drawing${nTegning}.xml.rels`, data: rels(tr) });
        filer.push({ navn: `xl/drawings/drawing${nTegning}.xml`, data: tegningXML(a, ridD, ridB) });
        over.push([`/xl/drawings/drawing${nTegning}.xml`, 'application/vnd.openxmlformats-officedocument.drawing+xml']);
      }
      filer.push({ navn: `xl/worksheets/sheet${n}.xml`, data: arkXML(a, rid) });
      over.push([`/xl/worksheets/sheet${n}.xml`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']);
    });
    const filterNavne = ark.map((a, i) => a.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${absRef(a.navn, 0, 0, a.rows.length - 1, Math.max(1, ...a.rows.map(r => (r || []).length)) - 1)}</definedName>` : '').join('');
    filer.push({ navn: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${ark.map((a, i) => `<sheet name="${X(a.navn)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filterNavne ? `<definedNames>${filterNavne}</definedNames>` : ''}</workbook>` });
    filer.push({ navn: 'xl/_rels/workbook.xml.rels', data: rels([...ark.map((a, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${ark.length + 1}`, 'styles', 'styles.xml']]) });
    filer.push({ navn: 'xl/styles.xml', data: STYLES });
    over.push(['/xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'], ['/xl/styles.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml']);
    const typer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${over.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`;
    const rodRels = rels([['rId1', 'officeDocument', 'xl/workbook.xml']]);
    return zip([{ navn: '[Content_Types].xml', data: typer }, { navn: '_rels/.rels', data: rodRels }, ...filer]);
  }

  rod.KBExcel = { lavXlsx, STIL, zip };
})(typeof window !== 'undefined' ? window : globalThis);
