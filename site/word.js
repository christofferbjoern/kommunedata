/* Kommuneblik – One pageren som Word-dokument (.docx), bygget i browseren ud fra notatet på siden.
   Ingen eksterne biblioteker: OOXML skrives her og pakkes med zip-funktionen fra excel.js.
   Layoutet følger notatskabelonen: A4, margener 41/50/25/25 mm, "Notat" i Arial 20 med streg under,
   "Fakta om …" i Arial 13, brødtekst i Garamond 12/14, figurer med Figur-, Anm- og Kildelinje. */
(function (rod) {
  const X = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const MM = 36000;                     // EMU pr. mm
  const TEKSTBREDDE = 135 * MM;         // 210 mm - 25 mm - 50 mm
  const TW = mm => Math.round(mm * 56.6929);  // twips

  const run = (t, o = {}) => {
    const f = o.font || 'Garamond';
    return `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.farve ? `<w:color w:val="${o.farve}"/>` : ''}<w:sz w:val="${o.sz || 24}"/><w:szCs w:val="${o.sz || 24}"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
  };
  const para = (runs, o = {}) => `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}${o.streg ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="000000"/></w:pBdr>' : ''}<w:spacing w:before="${o.foer || 0}" w:after="${o.efter || 0}" w:line="${o.linje || 240}" w:lineRule="${o.linje ? 'exact' : 'auto'}"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${runs}</w:p>`;

  // Brødtekst: tekst og <i>/<b>/<em>/<strong> fra det (evt. rettede) afsnit bliver til Word-tekstbidder.
  function runsFra(el, o = {}) {
    let ud = '';
    const gaa = (n, st) => {
      n.childNodes.forEach(c => {
        if (c.nodeType === 3) { if (c.nodeValue) ud += run(c.nodeValue.replace(/\s+/g, ' '), { ...o, ...st }); return; }
        if (c.nodeType !== 1) return;
        const t = c.tagName;
        if (t === 'BR') { ud += '<w:r><w:br/></w:r>'; return; }
        gaa(c, { ...st, i: st.i || t === 'I' || t === 'EM', b: st.b || t === 'B' || t === 'STRONG' });
      });
    };
    gaa(el, {});
    return ud;
  }

  // Figurens SVG (kort eller linjediagram) og dens forklaring tegnes som PNG. Stilarter fra CSS lægges ind i kopien.
  async function figurPNG(fig) {
    const svg = fig.querySelector('svg'); if (!svg) return null;
    const rect = svg.getBoundingClientRect(), W = Math.max(50, Math.round(rect.width)), H = Math.max(30, Math.round(rect.height));
    const klon = svg.cloneNode(true), a = [svg, ...svg.querySelectorAll('*')], b = [klon, ...klon.querySelectorAll('*')];
    const P = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity',
      'font-size', 'font-family', 'font-weight', 'text-anchor', 'dominant-baseline', 'visibility', 'display'];
    a.forEach((el, i) => {
      const cs = getComputedStyle(el), k = b[i];
      P.forEach(p => { let v = cs.getPropertyValue(p); if (p === 'fill' && /url\(/.test(v)) v = '#e9e9e9'; if (v) k.style.setProperty(p, v); });
      k.removeAttribute('class');
    });
    klon.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); klon.setAttribute('width', W); klon.setAttribute('height', H);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(klon)], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); img.src = url; await img.decode();
      const leg = [...fig.querySelectorAll('.legend span')].map(s => {
        const i = s.querySelector('i'), cs = i ? getComputedStyle(i) : null;
        return [cs ? cs.backgroundColor : null, s.textContent.trim(), i && i.classList.contains('line'), i && i.classList.contains('na')];
      }).filter(x => x[1]);
      const legFoer = (() => { const l = fig.querySelector('.legend'); return l && (l.compareDocumentPosition(svg) & Node.DOCUMENT_POSITION_FOLLOWING); })();
      const maal = document.createElement('canvas').getContext('2d'); maal.font = '12px Arial, sans-serif';
      const pad = 4, lh = 18, rows = []; let x = pad, r = [];
      leg.forEach(l => { const w = 18 + maal.measureText(l[1]).width + 14; if (x + w > W - pad && r.length) { rows.push(r); r = []; x = pad; } r.push([...l, x]); x += w; });
      if (r.length) rows.push(r);
      const lH = rows.length ? rows.length * lh + 6 : 0, HH = H + lH, skala = 3;
      const cv = document.createElement('canvas'); cv.width = W * skala; cv.height = HH * skala;
      const ctx = cv.getContext('2d'); ctx.scale(skala, skala);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, HH);
      const yImg = legFoer ? lH : 0, yLeg = legFoer ? 3 : H + 6;
      ctx.drawImage(img, 0, yImg, W, H);
      ctx.font = '12px Arial, sans-serif';
      rows.forEach((rr, j) => rr.forEach(([farve, t, linje, na, x0]) => {
        const y = yLeg + j * lh;
        ctx.fillStyle = na ? '#e9e9e9' : (farve || '#b5b5ae');
        if (linje) ctx.fillRect(x0, y + 6, 14, 3); else ctx.fillRect(x0, y + 1, 12, 12);
        ctx.fillStyle = '#333333'; ctx.fillText(t, x0 + 18, y + 11);
      }));
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      return blob ? { data: new Uint8Array(await blob.arrayBuffer()), b: W, h: HH } : null;
    } finally { URL.revokeObjectURL(url); }
  }

  async function lavDocx(notat, titel) {
    const billeder = [];
    const figurXML = async (fig, bredde, maxH) => {
      const cap = fig.querySelector('figcaption'), ud = [];
      if (cap) {
        const b = cap.querySelector('b'), resten = cap.textContent.replace(b ? b.textContent : '', '').trim();
        ud.push(para((b ? run(b.textContent + ' ', { font: 'Arial', sz: 18, b: true }) : '') + run(resten, { font: 'Arial', sz: 18 }), { foer: 200, efter: 80, keep: true }));
      }
      const png = await figurPNG(fig);
      if (png) {
        billeder.push(png); const n = billeder.length, br = Math.min(bredde, maxH * png.b / png.h), cx = Math.round(br), cy = Math.round(br * png.h / png.b);
        ud.push(para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Figur ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="figur${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, { efter: 60, keep: true }));
      }
      fig.querySelectorAll('.fkilde').forEach(k => ud.push(para(run(k.textContent.trim(), { font: 'Arial', sz: 16, farve: '404040' }), { efter: 20 })));
      return ud.join('');
    };
    const celle = (indhold, w) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${indhold || '<w:p/>'}</w:tc>`;
    const krop = [];
    for (const el of notat.children) {
      if (el.classList.contains('ndok')) krop.push(para(run(el.textContent.trim(), { font: 'Arial', sz: 40 }), { streg: true, efter: 0 }));
      else if (el.tagName === 'H1') krop.push(para(run(el.textContent.trim(), { font: 'Arial', sz: 26 }), { foer: 280 }));
      else if (el.classList.contains('afs')) { if (el.textContent.trim()) krop.push(para(runsFra(el, { sz: 24 }), { foer: 240, linje: 280 })); }
      else if (el.classList.contains('figpar')) {
        const figs = [...el.querySelectorAll('figure')], cw = Math.floor(TW(135) / 2) - 60;
        const indh = []; for (const f of figs) indh.push(await figurXML(f, (TEKSTBREDDE / 2) - 150000, 50 * MM));
        krop.push(`<w:tbl><w:tblPr><w:tblW w:w="${TW(135)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${cw + 60}"/><w:gridCol w:w="${cw + 60}"/></w:tblGrid><w:tr>${celle(indh[0], cw + 60)}${celle(indh[1], cw + 60)}</w:tr></w:tbl>`);
      } else if (el.tagName === 'FIGURE') {
        krop.push(await figurXML(el, el.classList.contains('kortfig') ? TEKSTBREDDE * 0.7 : TEKSTBREDDE, (el.classList.contains('kortfig') ? 60 : 55) * MM));
      } else if (el.textContent.trim() && !el.classList.contains('muted')) krop.push(para(runsFra(el, { sz: 24 }), { foer: 240, linje: 280 }));
    }
    const sect = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${TW(41)}" w:right="${TW(50)}" w:bottom="${TW(25)}" w:left="${TW(25)}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>`;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${krop.join('')}${sect}</w:body></w:document>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Garamond" w:hAnsi="Garamond" w:cs="Garamond" w:eastAsia="Garamond"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="da-DK"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${billeder.map((_, i) => `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figur${i + 1}.png"/>`).join('')}</Relationships>`;
    const typer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
    const rodRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
    const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(titel)}</dc:title><dc:creator>Kommuneblik</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`;
    const blob = await rod.KBExcel.zip([
      { navn: '[Content_Types].xml', data: typer }, { navn: '_rels/.rels', data: rodRels },
      { navn: 'docProps/core.xml', data: core },
      { navn: 'word/document.xml', data: doc }, { navn: 'word/styles.xml', data: styles },
      { navn: 'word/_rels/document.xml.rels', data: rels },
      ...billeder.map((b, i) => ({ navn: `word/media/figur${i + 1}.png`, data: b.data }))]);
    return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  rod.KBWord = { lavDocx };
})(typeof window !== 'undefined' ? window : globalThis);
