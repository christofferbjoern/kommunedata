/* Kommuneblik – statisk side, der læser data/data.json og data/kort.json */
{
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('kb-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('kb-' + k, JSON.stringify(v)); } catch (e) { /* ingen lagring */ } }
  };

  let D = null, KORT = null, KODER = [], K = {}, REGK = [];
  const state = {
    view: 'overblik', kode: store.get('kode', '101'), kortMaal: store.get('kortMaal', 'vaekst'), kortAar: null,
    sml: store.get('sml', null), rangMaal: store.get('rangMaal', 'erhvervsindk'), rangAar: null,
    budgetQ: '', budgetF: 'alle', medF: 'alle', medS: 'relevans', medKode: null, sort: { col: 'bef', dir: -1 }, zoom: false,
    region: store.get('region', '084'), regMaal: store.get('regMaal', 'vaekst'), regAar: null,
    rangNiveau: store.get('rangNiveau', 'kommuner'), opdVis: store.get('opdVis', {})
  };
  const erRegion = k => !!(K[k] && K[k].erRegion);
  const omrUrl = k => (erRegion(k) ? '#region-' : '#kommune-') + k;

  const DIV = new Set(['vaekst', 'foedselsoverskud', 'nettotilflytning', 'udligpr', 'frem_vaekst']);
  const SUM = new Set(['bef', 'areal', 'frem_bef']);
  const UDENKURVE = new Set(['areal']);  // ændres kun ved små opmålingsjusteringer
  const ORDEN = ['bef', 'vaekst', 'andel0_17', 'andel65', 'galder', 'foedselsoverskud', 'nettotilflytning', 'andel_indv',
    'frem_bef', 'frem_vaekst', 'frem_80',
    'areal', 'taethed', 'andel_landbrugsjord', 'andel_skov', 'andel_natur', 'andel_bebygget',
    'beskfrek', 'erhvfrek', 'ledighed', 'offforsorg', 'foertidspension', 'pendling',
    'jobs', 'nye_firmaer', 'andel_landbrug', 'andel_industri', 'andel_offentlig',
    'erhvervsindk', 'dispindk', 'lavindkomst', 'gini',
    'videregaaende', 'lvu', 'erhvervsfaglig', 'grundskole', 'klassekvotient',
    'driftpr', 'budgetdriftpr', 'anlaegpr', 'skatpr', 'udligpr', 'skattepct', 'grundskyld',
    'ng_service', 'ng_gaeld', 'ng_aeldre', 'ng_folkeskole', 'ng_dagtilbud', 'ng_sundhed', 'ng_kultur', 'ng_transport', 'ng_arbejdsmarked',
    'anbragte', 'hjemmehjaelp', 'plejehjem', 'traening', 'ventetid_pleje',
    'anmeldte', 'vold', 'indbrud',
    'boligareal', 'nybyggeri', 'biler', 'elbiler',
    'valgdeltagelse', 'folkekirke', 'idraet'];
  const KATEGORIER = ['Befolkning', 'Geografi', 'Beskæftigelse', 'Erhverv', 'Indkomst', 'Uddannelse', 'Økonomi', 'Kommunale nøgletal',
    'Børn og ældre', 'Tryghed', 'Bolig og transport', 'Fritid og samfund'];
  const NOEGLE = ['bef', 'vaekst', 'taethed', 'beskfrek', 'ledighed', 'erhvervsindk', 'videregaaende', 'skattepct', 'driftpr'];
  // figurfarverne a-J: en figur med n farver bruger de første n
  const SERIE = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)', 'var(--s9)', 'var(--s10)'];
  const LYSFARVE = new Set([1, 2, 4, 6, 8, 9]); // b, c, e, g, I og J er lyse: mørk tekst ovenpå

  const NF = {};
  const nf = d => NF[d] || (NF[d] = new Intl.NumberFormat('da-DK', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ENHED = { 'kr.': ' kr.', 'pct.': ' pct.', 'personer': '', 'km²': ' km²', 'indb. pr. km²': ' pr. km²', 'pr. 1.000': ' pr. 1.000',
    'promille': ' ‰', 'pr. 100': ' pr. 100', 'pct. af arbejdsstyrken': ' pct.', 'indeks': '', 'm²': ' m²' };
  const fmt = (v, m, enhed = true) => (v == null || isNaN(v)) ? '–' : nf(m.decimaler).format(v) + (enhed ? (ENHED[m.enhed] ?? ' ' + m.enhed) : '');
  const fmtTick = (v, dec) => Math.abs(v) >= 1e6 ? nf(Math.abs(v) >= 1e7 ? 0 : 1).format(v / 1e6) + ' mio.' : nf(dec).format(v);
  const pctEnhed = m => /pct|promille|pr\. 1\.000|pr\. 100/.test(m.enhed);

  /* ---------- dataadgang ---------- */
  const maalListe = () => ORDEN.filter(k => D.maal[k]).concat(Object.keys(D.maal).filter(k => !ORDEN.includes(k)));
  const val = (m, kode, aar) => { const i = m.aar.indexOf(aar); const a = m.v[kode]; return i < 0 || !a ? null : a[i]; };
  const seneste = (m, kode) => { const a = m.v[kode]; if (a) for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return [m.aar[i], a[i]]; return [null, null]; };
  const vaerdier = (m, aar, koder = KODER) => koder.map(k => [k, val(m, k, aar)]).filter(x => x[1] != null);
  const median = xs => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  function sidsteAar(m, koder = KODER) {
    const min = koder.length > 10 ? 80 : koder.length;
    for (let i = m.aar.length - 1; i >= 0; i--) { let n = 0; for (const k of koder) if (m.v[k] && m.v[k][i] != null) n++; if (n >= min) return m.aar[i]; }
    return m.aar[m.aar.length - 1];
  }
  function ref(m, koder = KODER) {
    if (m.v['000']) return { navn: 'Hele landet', vals: m.v['000'] };
    return { navn: koder === REGK ? 'Medianregion' : 'Mediankommune', vals: m.aar.map(a => median(vaerdier(m, a, koder).map(x => x[1]))) };
  }
  const refVal = (m, aar, koder = KODER) => { const r = ref(m, koder); const i = m.aar.indexOf(aar); return i < 0 ? null : r.vals[i]; };
  function rang(m, kode, aar) {
    const vs = vaerdier(m, aar, erRegion(kode) ? REGK : KODER).sort((a, b) => b[1] - a[1]); const i = vs.findIndex(x => x[0] === kode);
    return i < 0 ? null : [i + 1, vs.length];
  }
  function aendring(m, kode, aar) {
    const i = m.aar.indexOf(aar); const a = m.v[kode]; if (!a || i < 1) return null;
    let j = i - 1; while (j >= 0 && a[j] == null) j--; if (j < 0 || a[i] == null) return null;
    return { fra: m.aar[j], d: pctEnhed(m) || DIV.has(m.key) ? a[i] - a[j] : (a[i] / a[j] - 1) * 100, pp: pctEnhed(m) || DIV.has(m.key) };
  }
  function deltaHTML(m, kode, aar) {
    const c = aendring(m, kode, aar); if (!c || !isFinite(c.d)) return '';
    const sign = c.d > 0 ? '+' : c.d < 0 ? '−' : '±';
    const tekst = c.pp ? `${sign}${nf(m.decimaler || 1).format(Math.abs(c.d))} ${pctEnhed(m) ? 'point' : ''}` : `${sign}${nf(1).format(Math.abs(c.d))} %`;
    const god = m.retning * c.d; const cls = !m.retning || Math.abs(c.d) < 1e-9 ? '' : god > 0 ? 'up' : 'down';
    return `<span class="${cls}">${esc(tekst.trim())}</span> siden ${c.fra}`;
  }
  const regionKort = r => (r || '').replace('Region ', '');

  /* ---------- infotegn: forklaring af hvert mål (data/forklaringer.json) ---------- */
  let INFO = {};
  const INFO_TITEL = { _erhverv: 'Hvor arbejder borgerne?', _udgifter: 'Hvad går driftsudgifterne til?', _valg: 'Kommunalvalget', _budget: 'Budgetaftaler 2027', _regioner: 'Om regionstallene', _medier: 'Mediedækning' };
  const REGTXT = { dst: 'Regionstal: fra Danmarks Statistik.', sum: 'Regionstal: tabellen har kun kommunetal, så kommunernes tal er lagt sammen.',
    vaegt: 'Regionstal: tabellen har kun kommunetal, så regionstallet er et gennemsnit af kommunerne, vægtet med antal indbyggere i den relevante aldersgruppe.' };
  const infoObj = k => D.maal[k] || (D.opdelinger || {})[k];
  const infoNavn = k => (infoObj(k) && infoObj(k).navn) || INFO_TITEL[k] || '';
  const infoTekst = k => String(INFO[k] || (infoObj(k) && infoObj(k).beskrivelse) || '').trim();
  const ib = k => infoTekst(k) ? `<button type="button" class="ib" data-info="${k}" aria-label="Hvad betyder ${esc(infoNavn(k).toLowerCase())}?" aria-haspopup="dialog" aria-expanded="false" title="Hvad betyder det?">i</button>` : '';
  const ibTxt = (k, tekst = 'Hvad betyder målet?') => infoTekst(k) ? `<button type="button" class="ib-txt" data-info="${k}" aria-haspopup="dialog" aria-expanded="false"><span class="ib" aria-hidden="true">i</span>${esc(tekst)}</button>` : '';
  const infoBox = mkInfo();
  let infoKnap = null;
  function mkInfo() {
    const e = document.createElement('div');
    e.id = 'info'; e.hidden = true; e.tabIndex = -1;
    e.setAttribute('role', 'dialog'); e.setAttribute('aria-labelledby', 'info-t');
    document.body.append(e); return e;
  }
  function placerInfo() {
    if (!infoKnap || infoBox.hidden) return;
    infoBox.style.left = infoBox.style.top = '';
    if (innerWidth <= 600) return;  // bundark på mobil (CSS)
    const r = infoKnap.getBoundingClientRect(), w = infoBox.offsetWidth, h = infoBox.offsetHeight;
    const x = Math.max(8, Math.min(r.left - 12, innerWidth - w - 8));
    let y = r.bottom + 8;
    if (y + h > innerHeight - 8 && r.top - h - 8 >= 8) y = r.top - h - 8;
    infoBox.style.left = (x + scrollX) + 'px'; infoBox.style.top = (y + scrollY) + 'px';
  }
  function lukInfo(fokus = true) {
    if (infoBox.hidden) return;
    infoBox.hidden = true;
    if (infoKnap) { infoKnap.setAttribute('aria-expanded', 'false'); if (fokus && infoKnap.isConnected) infoKnap.focus(); }
    infoKnap = null;
  }
  function visInfo(knap) {
    if (infoKnap === knap && !infoBox.hidden) return lukInfo();
    lukInfo(false); skjulTip();
    const k = knap.dataset.info, m = infoObj(k);
    const hoved = mk('div', 'ih'), luk = mk('button', 'x', '×');
    luk.type = 'button'; luk.setAttribute('aria-label', 'Luk forklaringen'); luk.addEventListener('click', () => lukInfo());
    const t = mk('h3', null, infoNavn(k)); t.id = 'info-t';
    hoved.append(t, luk); infoBox.replaceChildren(hoved);
    infoTekst(k).split(/\n\s*\n/).forEach(a => infoBox.append(mk('p', null, a.trim())));
    if (m) {
      const meta = mk('p', 'meta', `Kilde: ${m.kilde.replace(/^DST /, 'Danmarks Statistik, tabel ')} · tal for ${m.aar[0]}${m.aar.length > 1 ? '–' + m.aar[m.aar.length - 1] : ''}${m.enhed && m.enhed !== 'personer' ? ' · enhed: ' + m.enhed : ''}`);
      infoBox.append(meta);
      if (D.maal[k]) infoBox.append(mk('p', 'meta2', m.region ? REGTXT[m.region] : 'Findes kun for kommuner, ikke for regioner.'));
      if (D.maal[k] && !(state.view === 'rangliste' && state.rangMaal === k)) {
        const a = mk('a', 'til-rang', 'Se alle kommuner på ranglisten'); a.href = '#rangliste'; a.dataset.rang = k;
        infoBox.append(a);
      }
    }
    infoBox.hidden = false; infoKnap = knap; knap.setAttribute('aria-expanded', 'true');
    placerInfo(); infoBox.focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const knap = e.target.closest('[data-info]');
    if (knap) { e.preventDefault(); visInfo(knap); return; }
    const r = e.target.closest('[data-rang]');
    if (r) {
      e.preventDefault(); state.rangMaal = r.dataset.rang; state.rangAar = null; store.set('rangMaal', state.rangMaal); lukInfo(false);
      if (location.hash === '#rangliste') rangliste(); else location.hash = 'rangliste';
      return;
    }
    if (!infoBox.hidden && !infoBox.contains(e.target)) lukInfo(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !infoBox.hidden) { e.preventDefault(); lukInfo(); } });
  infoBox.addEventListener('focusout', e => { const n = e.relatedTarget; if (n && !infoBox.contains(n) && n !== infoKnap) lukInfo(false); });
  addEventListener('resize', placerInfo);

  /* ---------- tooltip ---------- */
  const tip = $('#tip');
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function visTip(x0, y0, build) {
    tip.replaceChildren(); build(tip); tip.style.display = 'block';
    const r = tip.getBoundingClientRect();
    let x = x0 + 14, y = y0 + 14;
    if (x + r.width > innerWidth - 8) x = x0 - r.width - 14;
    if (y + r.height > innerHeight - 8) y = y0 - r.height - 14;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  }
  const skjulTip = () => { tip.style.display = 'none'; };

  /* ---------- kort ---------- */
  let hovedBox = null;
  function bbox(koder) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const k of koder) {
      const d = KORT.stier[k]; if (!d) continue;
      for (const mm of d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) { const x = +mm[1], y = +mm[2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const p = 12; return [x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p];
  }
  function kortSVG(klasse, opts = {}) {
    const vb = opts.zoom ? hovedBox : KORT.viewBox;
    const b = KORT.bornholmBoks;
    const paths = KODER.filter(k => KORT.stier[k]).map(k =>
      `<path d="${KORT.stier[k]}" class="${klasse(k)}${k === opts.sel ? ' sel' : ''}" data-k="${k}" tabindex="${opts.fokus ? 0 : -1}" aria-label="${esc(K[k].navn)}"></path>`).join('');
    const inset = !opts.zoom && b ? `<rect class="inset" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" rx="6"></rect>` : '';
    return `<svg viewBox="${vb.join(' ')}" role="img" aria-label="${esc(opts.label || 'Kort over kommunerne')}" preserveAspectRatio="xMidYMid meet">${inset}${paths}</svg>`;
  }
  // Kortfarver: har målet en god retning (retning 1 = højt er godt, -1 = lavt er godt), går farverne fra mørkerød (mindst
  // positive gruppe) over en lys midte til mørkegrøn (mest positive). Mål uden en god eller dårlig retning bruger den blå skala.
  const GROENROED = ['rd2', 'rd1', 'mid', 'gr1', 'gr2'];
  const kortFarve = (m, i) => m.retning > 0 ? GROENROED[i] : m.retning < 0 ? GROENROED[4 - i] : null;
  const retningTekst = () => '';  // farveretningen vises ikke som tekst på figurerne
  // Den valgte kommune beholder sin farve fra kortet; i stedet står navnet ved siden af den.
  function maerkValgt(svg) {
    if (!svg) return;
    const p = svg.querySelector('path.sel'); if (!p) return;
    const vb = svg.viewBox.baseVal, rr = svg.getBoundingClientRect(); if (!rr.width || !vb) return;
    const s = Math.max(vb.width / rr.width, vb.height / rr.height), bb = p.getBBox(), fs = 13 * s;
    const hoejre = bb.x + bb.width < vb.x + vb.width * 0.7;
    const x = hoejre ? bb.x + bb.width + 3 * s : bb.x - 3 * s, y = bb.y + bb.height / 2 + fs * 0.35;
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('class', 'sellab'); t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('font-size', fs);
    t.setAttribute('stroke-width', 3.5 * s); t.setAttribute('text-anchor', hoejre ? 'start' : 'end'); t.setAttribute('aria-hidden', 'true');
    t.textContent = K[p.dataset.k] ? K[p.dataset.k].navn : '';
    svg.append(t);
  }
  function klasser(m, aar, koder = KODER) {
    const vs = vaerdier(m, aar, koder).map(x => x[1]);
    if (!vs.length) return { klasse: () => 'cna', legend: [] };
    if (koder === REGK) {  // fem regioner: én farve pr. region efter rang, forklaringen viser navn og værdi
      const sorteret = vaerdier(m, aar, koder).sort((a, b) => a[1] - b[1]);
      const trin = new Map(sorteret.map(([, v], i) => { const t = Math.round(i * 4 / Math.max(1, sorteret.length - 1)); return [v, kortFarve(m, t) || 'c' + t]; }));
      return { klasse: v => v == null ? 'cna' : trin.get(v) || 'cna', legend: sorteret.slice().reverse().map(([k, v]) => [trin.get(v), `${K[k].navn.replace('Region ', '')}: ${fmt(v, m)}`]) };
    }
    if (DIV.has(m.key) && vs.some(v => v < 0) && vs.some(v => v > 0)) {
      const neg = vs.filter(v => v < 0).map(Math.abs), pos = vs.filter(v => v > 0);
      const nb = 0.15 * (median(vs.map(Math.abs)) || 0);
      const mn = median(neg.filter(v => v > nb)) ?? nb, mp = median(pos.filter(v => v > nb)) ?? nb;
      const DIVK = ['dn2', 'dn1', 'd0', 'dp1', 'dp2'], fk = i => kortFarve(m, i) || DIVK[i];
      const kl = v => v == null ? 'cna' : fk(Math.abs(v) <= nb ? 2 : v < 0 ? (-v > mn ? 0 : 1) : (v > mp ? 4 : 3));
      const f = v => fmt(v, m);
      return {
        klasse: kl, legend: [[fk(0), `under −${f(mn)}`], [fk(1), `−${f(mn)} til −${f(nb)}`], [fk(2), `omkring 0 (±${f(nb)})`],
          [fk(3), `${f(nb)} til ${f(mp)}`], [fk(4), `over ${f(mp)}`]]
      };
    }
    const s = [...vs].sort((a, b) => a - b); const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    const br = [q(.2), q(.4), q(.6), q(.8)];
    const fk = i => kortFarve(m, i) || 'c' + i;
    const kl = v => v == null ? 'cna' : fk(br.filter(b => v >= b).length);
    const f = v => fmt(v, m);
    return { klasse: kl, legend: [[fk(0), `under ${f(br[0])}`], [fk(1), `${f(br[0])}–${f(br[1])}`], [fk(2), `${f(br[1])}–${f(br[2])}`], [fk(3), `${f(br[2])}–${f(br[3])}`], [fk(4), `${f(br[3])} og derover`]] };
  }
  function bindKort(box, m, aar, onClick, region = false) {
    const svg = box.querySelector('svg');
    const vis = (e, k0, x, y) => {
      const k = region ? K[k0].regkode : k0;
      visTip(x, y, t => {
        t.append(mk('div', null, K[k].navn));
        if (m) {
          const v = val(m, k, aar); t.append(mk('div', 'tv', fmt(v, m)));
          const r = rang(m, k, aar); if (r) t.append(mk('div', 'muted small', `Nr. ${r[0]} af ${r[1]} · ${aar}`));
        }
      });
    };
    svg.addEventListener('pointermove', e => { const k = e.target.dataset && e.target.dataset.k; if (k) vis(e, k, e.clientX, e.clientY); else skjulTip(); });
    svg.addEventListener('pointerleave', skjulTip);
    svg.addEventListener('focusin', e => { const k = e.target.dataset.k; if (k) { const r = e.target.getBoundingClientRect(); vis(e, k, r.right, r.top); } });
    svg.addEventListener('focusout', skjulTip);
    svg.addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.k; if (k && onClick) onClick(k); });
    svg.addEventListener('keydown', e => { const k = e.target.dataset && e.target.dataset.k; if (k && e.key === 'Enter' && onClick) onClick(k); });
  }

  /* ---------- linjediagram ---------- */
  let observers = [];
  function ticks(lo, hi, n) {
    if (lo === hi) { const d = Math.abs(lo) * 0.05 || 1; lo -= d; hi += d; }
    const step0 = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(step0)), f = step0 / mag;
    const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
    const t = []; for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 2; v += step) t.push(+v.toFixed(10));
    return { t, step };
  }
  function linje(fig, cfg) {
    const { aar, serier, m } = cfg;
    let cur = null;
    const draw = () => {
      const W = fig.clientWidth, H = fig.clientHeight; if (!W || !H) return;
      let i0 = aar.length, i1 = -1;
      serier.forEach(s => s.vals.forEach((v, i) => { if (v != null) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); } }));
      if (i1 < 0) { fig.innerHTML = '<p class="empty">Ingen tal for denne kommune.</p>'; return; }
      const alle = serier.flatMap(s => s.vals.slice(i0, i1 + 1).filter(v => v != null));
      let lo = Math.min(...alle), hi = Math.max(...alle);
      const nul = DIV.has(m.key) || cfg.nul;
      if (nul) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
      const { t, step } = ticks(lo, hi, H < 210 ? 3 : 4);
      const dec = Math.max(0, Math.min(2, -Math.floor(Math.log10(step) + 1e-9)));
      const lab = t.map(v => fmtTick(v, dec));
      const smal = W < 520;
      const s0 = serier[0]; let eI = -1; s0.vals.forEach((v, i) => { if (v != null && i <= i1) eI = i; });
      const endTxt = eI >= 0 && !smal ? fmt(s0.vals[eI], m, false) : '';
      const padL = Math.max(...lab.map(s => s.length)) * 7.2 + 12, padR = endTxt ? endTxt.length * 7.6 + 16 : 14, padT = 12, padB = 26;
      const pw = W - padL - padR, ph = H - padT - padB, t0 = t[0], tN = t[t.length - 1];
      const x = i => padL + (i1 === i0 ? pw / 2 : (i - i0) / (i1 - i0) * pw);
      const y = v => padT + (1 - (v - t0) / (tN - t0)) * ph;
      let g = '';
      t.forEach((v, j) => { g += `<line class="${v === 0 && nul ? 'base' : 'grid'}" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"></line><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${esc(lab[j])}</text>`; });
      g += `<line class="base" x1="${padL}" x2="${W - padR}" y1="${padT + ph}" y2="${padT + ph}"></line>`;
      const stride = Math.max(1, Math.ceil(46 / (pw / Math.max(1, i1 - i0))));
      for (let i = i0; i <= i1; i++) if ((i1 - i) % stride === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${aar[i]}</text>`;
      serier.slice().reverse().forEach(s => {
        let d = '', pen = false;
        for (let i = i0; i <= i1; i++) { const v = s.vals[i]; if (v == null) { pen = false; continue; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); pen = true; }
        g += `<path class="ln" d="${d}" style="stroke:${s.farve}"></path>`;
        const enkelt = s.vals.slice(i0, i1 + 1).filter(v => v != null).length === 1;
        if (enkelt) s.vals.forEach((v, i) => { if (v != null) g += `<circle class="dot" r="4.5" cx="${x(i)}" cy="${y(v)}" style="fill:${s.farve}"></circle>`; });
      });
      if (eI >= 0) {
        g += `<circle class="dot" r="4.5" cx="${x(eI)}" cy="${y(s0.vals[eI])}" style="fill:${s0.farve}"></circle>`;
        if (endTxt) g += `<text class="end" x="${x(eI) + 9}" y="${y(s0.vals[eI]) + 4}">${esc(endTxt)}</text>`;
      }
      g += `<g class="hov"></g><rect x="${padL - 6}" y="${padT}" width="${pw + 12}" height="${ph}" fill="transparent" class="hit"></rect>`;
      // skaler: tegningen skalerer med figuren (bruges i notatet, så den også passer ved udskrift)
      fig.innerHTML = `<svg tabindex="0" role="img" aria-label="${esc(cfg.label || m.navn)}"${cfg.skaler ? ` viewBox="0 0 ${W} ${H}"` : ''}>${g}</svg>`;
      const svg = fig.firstChild, hov = svg.querySelector('.hov');
      const vis = (i, cx, cy) => {
        cur = i;
        let h = `<line class="cross" x1="${x(i)}" x2="${x(i)}" y1="${padT}" y2="${padT + ph}"></line>`;
        serier.forEach(s => { const v = s.vals[i]; if (v != null) h += `<circle class="dot" r="4.5" cx="${x(i)}" cy="${y(v)}" style="fill:${s.farve}"></circle>`; });
        hov.innerHTML = h;
        visTip(cx, cy, tt => {
          tt.append(mk('div', 'muted small', String(aar[i])));
          serier.forEach(s => {
            const r = mk('div', 'tr'); const k = mk('i'); k.style.background = s.farve;
            r.append(k, mk('span', 'tv', fmt(s.vals[i], m)), mk('span', 'muted', s.navn)); tt.append(r);
          });
        });
      };
      const fra = e => { const r = svg.getBoundingClientRect(); const px = e.clientX - r.left; return Math.max(i0, Math.min(i1, Math.round(i0 + (px - padL) / (pw || 1) * (i1 - i0)))); };
      svg.addEventListener('pointermove', e => vis(fra(e), e.clientX, e.clientY));
      svg.addEventListener('pointerleave', () => { hov.innerHTML = ''; skjulTip(); });
      svg.addEventListener('blur', () => { hov.innerHTML = ''; skjulTip(); });
      svg.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault(); const i = Math.max(i0, Math.min(i1, (cur ?? i1) + (e.key === 'ArrowLeft' ? -1 : 1)));
        const r = svg.getBoundingClientRect(); vis(i, r.left + x(i), r.top + padT);
      });
    };
    const ro = new ResizeObserver(draw); ro.observe(fig); observers.push(ro); fig._ro = ro;
  }
  function tabelHTML(aar, serier, m) {
    const rows = aar.map((a, i) => serier.some(s => s.vals[i] != null) ? `<tr><td>${a}</td>${serier.map(s => `<td class="num">${esc(fmt(s.vals[i], m))}</td>`).join('')}</tr>` : '').join('');
    return `<details class="tbl"><summary>Vis tallene</summary><div class="scroll"><table><thead><tr><th>År</th>${serier.map(s => `<th class="num">${esc(s.navn)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }
  const legendHTML = serier => serier.length < 2 ? '' : `<div class="legend">${serier.map(s => `<span><i class="line" style="background:${s.farve}"></i>${esc(s.navn)}</span>`).join('')}</div>`;
  function chartCard(id, m, titel, sub, serier, dl) {
    return `<div class="chart"><h3>${esc(titel)}${ib(m.key)}${dl ? dlKnap(dl, titel) : ''}</h3><p class="sub">${sub}</p>${legendHTML(serier)}<div class="fig" id="${id}"></div>${tabelHTML(m.aar, serier, m)}</div>`;
  }

  /* ---------- fliser ---------- */
  function tile(m, kode, visRang) {
    const aar = kode === '000' && !m.v['000'] ? sidsteAar(m) : (seneste(m, kode)[0] ?? sidsteAar(m));
    const v = kode === '000' ? refVal(m, aar) : val(m, kode, aar);
    const r = visRang ? rang(m, kode, aar) : null;
    const lbl = kode === '000' && !m.v['000'] ? `${m.navn} (median)` : m.navn;
    const d = kode === '000' && !m.v['000'] ? '' : deltaHTML(m, kode, aar);
    return `<div class="tile"><div class="l">${esc(lbl)}, ${aar}${ib(m.key)}</div><div class="fig-num">${esc(fmt(v, m))}</div><div class="d">${d}${r ? `${d ? ' · ' : ''}nr. ${r[0]} af ${r[1]}` : ''}</div></div>`;
  }

  /* ---------- budget ---------- */
  function skatType(b) {
    const t = (b.skat || '').toLowerCase();
    if (/ingen skattestigning|uændr|fasthold|holdes i ro|i ro/.test(t)) return 'uændret';
    if (/hæv|stig|forhøj|øges/.test(t)) return 'hæves';
    if (/sænk|nedsæt/.test(t)) return 'sænkes';
    return 'ikke nævnt';
  }
  const listeHTML = (xs, n) => xs && xs.length ? `<ol>${xs.slice(0, n).map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '<p class="muted small">Ikke angivet.</p>';
  function budgetHTML(kode) {
    const b = D.budget2027[kode];
    if (!b) return '<p class="muted">Vi har endnu ingen analyse af kommunens budgetaftale for 2027.</p>';
    const links = (b.links || []).filter(u => /^https?:\/\//.test(u)).map((u, i) => `<a href="${esc(u)}" rel="noopener">Kilde ${i + 1}</a>`).join('');
    return `<div class="budget">
      <p>${esc(b.resume)}</p>
      <p><span class="tag red">Skat: ${esc(skatType(b))}</span>${(b.partier || []).slice(0, 9).map(p => `<span class="tag">${esc(p)}</span>`).join('')}</p>
      <div class="cols">
        <div><h4>Største prioriteter</h4>${listeHTML(b.prioriteter, 5)}</div>
        <div><h4>Besparelser</h4>${listeHTML(b.besparelser, 5)}</div>
        <div><h4>Finansiering</h4>${listeHTML(b.finansiering, 4)}<h4>Skat og klima</h4><p class="small">${esc(b.skat || 'Ikke nævnt')}. ${esc(b.klima || '')}</p></div>
      </div>
      <p class="small muted">${esc(b.kvalitet || '')} · Budgetperiode ${esc(b.budgetaar || '2027')}</p>
      <p class="links">${links}</p></div>`;
  }

  /* ---------- udgiftsfordeling ---------- */
  function fordeling(kode) {
    const f = D.udgiftsfordeling[kode]; if (!f) return null;
    const aar = Object.keys(f).sort().pop(); const v = f[aar];
    const navne = ['Byudvikling, miljø og forsyning', ...D.hovedkonti.slice(2)];
    const vals = [v[0] + v[1], ...v.slice(2)];
    return { aar, navne, vals };
  }
  function segHTML(titel, fd) {
    const tot = fd.vals.reduce((a, b) => a + Math.max(0, b), 0);
    const blocks = fd.vals.map((v, i) => {
      const p = Math.max(0, v) / tot * 100; if (p <= 0) return '';
      return `<div class="${LYSFARVE.has(i) ? 'dk' : ''}" style="flex:${p} 1 0;background:${SERIE[i]}" title="${esc(fd.navne[i])}: ${esc(nf(0).format(v))} kr.">${p >= 9 ? nf(0).format(p) + '%' : ''}</div>`;
    }).join('');
    return `<div class="seglab">${esc(titel)} · ${esc(nf(0).format(tot))} kr. pr. indbygger</div><div class="seg" role="img" aria-label="${esc(titel)}">${blocks}</div>`;
  }

  /* ---------- hop til emne ---------- */
  const hopHTML = (medBudget, budgetNavn = 'Budget 2027') => `<nav class="hop" aria-label="Hop til emne"><div class="wrap scroll">${medBudget ? `<button type="button" data-hop="kat-budget">${esc(budgetNavn)}</button>` : ''}${KATEGORIER.map((c, i) => `<button type="button" data-hop="kat-${i}">${esc(c)}</button>`).join('')}</div></nav>`;
  $('#main').addEventListener('click', e => {
    const b = e.target.closest('[data-hop]'); if (!b) return;
    const t = document.getElementById(b.dataset.hop); if (t) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });

  /* ---------- erhvervsstruktur (RAS301) ---------- */
  function erhvervHTML(kode) {
    const E = D.erhverv; if (!E || !E.v || !E.v[kode]) return '';
    const li = sidsteIdx(E.v[kode]); if (li < 0) return '';
    const a = E.v[kode][li], l = (E.v['000'] || [])[li] || [], navn = K[kode].navn, aar = E.aar[li];
    const hi = Math.max(...a, ...l) || 1;
    const p = x => nf(1).format(x) + ' pct.';
    const rk = E.grupper.map((g, i) => `<div class="row br"><span>${esc(g)}</span><span class="track"><b style="left:0;width:${Math.max(a[i] / hi * 100, .4)}%"></b>${l[i] != null ? `<span class="med" style="left:${l[i] / hi * 100}%"></span>` : ''}</span><span class="v">${esc(p(a[i]))}</span></div>`).join('');
    return `<div class="chart" style="grid-column:1/-1"><h3>Hvor arbejder borgerne? ${esc(aar)}${ib('_erhverv')}${dlKnap(`erhverv:${kode}`, 'branchefordelingen')}</h3><p class="sub">Beskæftigede med bopæl i ${esc(navn)} fordelt på brancher, i procent. Stregen viser hele landet.</p>
      <div class="rows">${rk}</div>
      <div class="legend"><span><i style="background:var(--s1)"></i>${esc(navn)}</span><span><i class="mk"></i>Hele landet</span></div>
      <details class="tbl"><summary>Vis tallene</summary><div class="scroll"><table><thead><tr><th>Branche</th><th class="num">${esc(navn)}</th><th class="num">Hele landet</th></tr></thead><tbody>${E.grupper.map((g, i) => `<tr><td>${esc(g)}</td><td class="num">${esc(p(a[i]))}</td><td class="num">${l[i] != null ? esc(p(l[i])) : '–'}</td></tr>`).join('')}</tbody></table></div></details></div>`;
  }

  /* ---------- kommunalvalg (KVRES) ---------- */
  function valgHTML(kode) {
    const V = D.valg; if (!V || !V.v || !V.v[kode]) return '';
    const li = sidsteIdx(V.v[kode]); if (li < 0) return '';
    const a = V.v[kode][li], l = (V.v['000'] || [])[li] || [], navn = K[kode].navn, aar = V.aar[li];
    const idx = V.partier.map((_, i) => i).filter(i => a[i] > 0 || (l[i] || 0) >= 1).sort((x, y) => a[y] - a[x]);
    const hi = Math.max(...idx.map(i => Math.max(a[i], l[i] || 0))) || 1;
    const p = x => nf(1).format(x) + ' pct.';
    const rk = idx.map(i => `<div class="row br"><span>${esc(V.partier[i])}</span><span class="track"><b style="left:0;width:${Math.max(a[i] / hi * 100, .4)}%"></b>${l[i] != null ? `<span class="med" style="left:${l[i] / hi * 100}%"></span>` : ''}</span><span class="v">${esc(p(a[i]))}</span></div>`).join('');
    return `<div class="chart" style="grid-column:1/-1"><h3>Kommunalvalget ${esc(aar)}${ib('_valg')}${dlKnap(`valg:${kode}`, 'valgresultatet')}</h3><p class="sub">Partiernes andel af de gyldige stemmer i ${esc(navn)}. Stregen viser hele landet.</p>
      <div class="rows">${rk}</div>
      <div class="legend"><span><i style="background:var(--s1)"></i>${esc(navn)}</span><span><i class="mk"></i>Hele landet</span></div>
      <details class="tbl"><summary>Vis tallene</summary><div class="scroll"><table><thead><tr><th>Parti</th><th class="num">${esc(navn)}</th><th class="num">Hele landet</th></tr></thead><tbody>${idx.map(i => `<tr><td>${esc(V.partier[i])}</td><td class="num">${esc(p(a[i]))}</td><td class="num">${l[i] != null ? esc(p(l[i])) : '–'}</td></tr>`).join('')}</tbody></table></div></details></div>`;
  }

  /* ---------- hent som Excel (tal + et rigtigt Excel-diagram, se excel.js) ---------- */
  const HEX = ['3B5463', 'ED5E66', '3DAFD8', '008569', '85909A', 'B43877', 'B3E8CA', 'C00000', 'B09400', 'FAE549'], HEX_INK = '191919';
  const DL_IKON = '<svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14"><path d="M8 2.5v8m0 0L4.8 7.3M8 10.5l3.2-3.2M3 13.5h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const dlKnap = (spec, navn) => `<button type="button" class="ib dlb" data-dl="${esc(spec)}" aria-label="Hent ${esc(navn)} som Excel-ark" title="Hent tallene og figuren som Excel-ark">${DL_IKON}</button>`;
  const dlTxt = (spec, navn) => `<button type="button" class="ib-txt" data-dl="${esc(spec)}" aria-label="Hent ${esc(navn)} som Excel-ark"><span class="ib dlb" aria-hidden="true">${DL_IKON}</span><span class="t">Hent som Excel</span></button>`;
  const aftaleLink = (b, navn) => b.aftaleFil
    ? `<a class="ib-txt bdl" href="${esc(b.aftaleFil)}" target="_blank" rel="noopener" download aria-label="Hent budgetaftalen for ${esc(navn)} som PDF"><span class="ib dlb" aria-hidden="true">${DL_IKON}</span><span class="t">Hent aftalen</span></a>`
    : b.aftaleSide ? `<a class="ib-txt bdl" href="${esc(b.aftaleSide)}" target="_blank" rel="noopener" aria-label="Se budgetaftalen for ${esc(navn)} på kommunens side"><span class="t">Se aftalen ↗</span></a>` : '';
  const talStil = dec => dec === 0 ? 2 : dec === 1 ? 3 : 4;
  const hovedRk = xs => xs.map(v => ({ v, s: 8 }));  // fed og ombrudt
  const celle = (v, dec) => v == null || !isFinite(v) ? null : { v, s: talStil(dec) };
  const sidsteIdx = a => { let li = -1; (a || []).forEach((x, i) => { if (x != null) li = i; }); return li; };
  const OPD_REGION = { befudv: 'sum', udgifter: 'sum' };
  function omraader() {
    return [{ kode: '000', navn: 'Hele landet', type: 'Hele landet', region: '' },
      ...REGK.map(r => ({ kode: r, navn: K[r].navn, type: 'Region', region: '' })),
      ...KODER.slice().sort((a, b) => K[a].navn.localeCompare(K[b].navn, 'da')).map(k => ({ kode: k, navn: K[k].navn, type: 'Kommune', region: K[k].region }))];
  }
  const OMR_HOVED = ['Kode', 'Område', 'Type', 'Region'];
  const omrCeller = o => [o.kode, o.navn, o.type, o.region];
  function alleArkMaal(m) {
    const rows = [hovedRk([...OMR_HOVED, ...m.aar])];
    omraader().forEach(o => { const a = m.v[o.kode]; rows.push([...omrCeller(o), ...m.aar.map((_, i) => celle(a ? a[i] : null, m.decimaler))]); });
    return { navn: 'Alle områder', rows, bredder: [7, 24, 12, 22, ...m.aar.map(() => 11)], frys: [1, 2], filter: true };
  }
  function alleArkLang(aar, dele, hent, dec, medTotal) {
    const rows = [hovedRk([...OMR_HOVED, 'År', ...dele, ...(medTotal ? ['I alt'] : [])])];
    omraader().forEach(o => {
      const a = hent(o.kode); if (!a) return;
      aar.forEach((y, i) => { const x = a[i]; if (x) rows.push([...omrCeller(o), y, ...x.map(v => celle(v, dec)), ...(medTotal ? [celle(sumAf(x), dec)] : [])]); });
    });
    return { navn: 'Alle områder', rows, bredder: [7, 24, 12, 22, 7, ...dele.map(() => 16), ...(medTotal ? [12] : [])], frys: [1, 2], filter: true };
  }
  function omArk(titel, felter) {
    const rows = [[{ v: titel, s: 5 }], []];
    felter.forEach(([l, t]) => {
      if (t == null || t === '') return;
      String(t).split(/\n\s*\n/).forEach((afsnit, i) => rows.push([i ? null : { v: l, s: 1 }, { v: afsnit.trim(), s: 6 }]));
    });
    rows.push([], [{ v: 'Bemærk', s: 1 }, { v: 'Figuren på arket Figur er et almindeligt Excel-diagram, der bygger på tallene i arket. Du kan ændre farver, skrift og diagramtype direkte i Excel. Arket Alle områder har tallene for hele landet, de fem regioner og alle 98 kommuner i alle år.', s: 6 }],
      [{ v: 'Hentet', s: 1 }, `${new Date().toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' })} fra Kommuneblik (datasnapshot ${D.genereret})`],
      [{ v: 'Data og kode', s: 1 }, 'github.com/christofferbjoern/kommunedata']);
    return { navn: 'Om tallene', rows, bredder: [16, 110] };
  }
  const aarTxt = aar => `${aar[0]}–${aar[aar.length - 1]}`;
  const maalFelter = m => [['Mål', m.navn], ['Enhed', m.enhed], ['Kilde', m.kilde], ['År', aarTxt(m.aar)], ['Forklaring', infoTekst(m.key)],
    ['Regionstal', m.region ? REGTXT[m.region] : 'Findes kun for kommuner, ikke for regioner.']];
  // Figur-arket: titel, undertitel, tom række, overskrifter (række 4) og tal fra række 5; diagrammet står til højre for tallene
  function figurArk(titel, under, hoved, data, diagram, ekstra = {}) {
    const rows = [[{ v: titel, s: 5 }], [{ v: under, s: 7 }], [], hovedRk(hoved), ...data];
    let d = null;
    if (diagram) {
      d = { titel, hoved: 3, ...diagram, kat: { r0: 4, r1: 3 + data.length, ...diagram.kat } };
      if (!d.fra) { d.fra = [hoved.length + 1, 3]; d.til = [hoved.length + 1 + (d.bred || 10), 3 + (d.hoej || 22)]; }
    }
    return { navn: 'Figur', rows, bredder: ekstra.bredder || [10, ...hoved.slice(1).map(() => 15)], diagram: d, billede: ekstra.billede };
  }

  function wbLinje(key, koder, refType) {
    const m = D.maal[key]; m.key = key;
    const serier = koder.map((k, i) => K[k] ? { navn: K[k].navn, vals: m.v[k] || [], farve: HEX[i] } : null).filter(Boolean);
    if (!SUM.has(key)) { const rf = ref(m, refType === 'r' ? REGK : KODER); serier.push({ navn: rf.navn, vals: rf.vals, farve: HEX[koder.length] }); }
    const idx = m.aar.map((_, i) => i).filter(i => serier.some(s => s.vals[i] != null));
    const data = idx.map(i => [m.aar[i], ...serier.map(s => celle(s.vals[i], m.decimaler))]);
    const eneste = koder.filter(k => K[k]);
    const titel = m.navn + (eneste.length === 1 ? `, ${K[eneste[0]].navn}` : '');
    return { navn: titel, ark: [
      figurArk(titel, `${m.enhed} · Kilde: ${m.kilde}`, ['År', ...serier.map(s => s.navn)], data,
        { type: 'linje', kat: { c: 0, tal: true }, serier: serier.map((s, i) => ({ navn: s.navn, c: i + 1, farve: s.farve })), dec: m.decimaler }),
      alleArkMaal(m), omArk(m.navn, maalFelter(m))] };
  }
  function wbOpd(key, kode) {
    const o = D.opdelinger[key], rk = o.v[kode] || [], tot = o.stak !== 'andel';
    const idx = o.aar.map((_, i) => i).filter(i => rk[i]);
    const hoved = ['År', ...o.dele, ...(tot ? [o.total] : [])];
    const data = idx.map(i => [o.aar[i], ...rk[i].map(v => celle(v, o.decimaler)), ...(tot ? [celle(sumAf(rk[i]), o.decimaler)] : [])]);
    const serier = o.dele.map((d, i) => ({ navn: d, c: i + 1, farve: HEX[i] }));
    const diag = opdVis(key) === 'linjer' ? { type: 'linje', kat: { c: 0, tal: true }, serier, dec: o.decimaler }
      : { type: 'stablet', kat: { c: 0, tal: true }, serier, dec: o.decimaler, ...(o.stak === 'netto' ? { total: { navn: o.total, c: o.dele.length + 1, farve: HEX_INK } } : {}), ...(o.stak === 'andel' ? { min: 0, max: 100 } : {}) };
    const titel = `${o.navn}, ${K[kode] ? K[kode].navn : 'Hele landet'}`;
    return { navn: titel, ark: [
      figurArk(titel, `${o.enhed} · Kilde: ${o.kilde}`, hoved, data, { ...diag, bred: 12 }, { bredder: [8, ...hoved.slice(1).map(() => 17)] }),
      alleArkLang(o.aar, o.dele, k => o.v[k], o.decimaler, tot),
      omArk(o.navn, [['Figur', o.navn], ['Enhed', o.enhed], ['Kilde', o.kilde], ['År', aarTxt(o.aar)], ['Dele', o.dele.join(', ')], ['Forklaring', infoTekst(key)],
        ['Regionstal', OPD_REGION[key] === 'sum' ? REGTXT.sum : REGTXT.dst]])] };
  }
  function wbFordelt(titelFig, kode, S, enhed, kilde, info, hovedNavn, filtrer) {
    // S: { aar, grupper, v } med v[kode] = [[...] pr. år]; figuren viser seneste år for området og hele landet
    const li = sidsteIdx(S.v[kode]), a = S.v[kode][li], l = (S.v['000'] || [])[li], aar = S.aar[li], navn = K[kode].navn;
    let idx = S.grupper.map((_, i) => i);
    if (filtrer) idx = filtrer(idx, a, l || []);
    const data = idx.map(i => [S.grupper[i], celle(a[i], 1), l ? celle(l[i], 1) : null]);
    const titel = `${titelFig} ${aar}, ${navn}`;
    return { navn: titel, ark: [
      figurArk(titel, `${enhed} · Kilde: ${kilde}`, [hovedNavn, navn, 'Hele landet'], data,
        { type: 'vandret', kat: { c: 0, tal: false }, serier: [{ navn, c: 1, farve: HEX[0] }, { navn: 'Hele landet', c: 2, farve: HEX[1] }], dec: 1, omvendt: true, skip: 1, hoej: Math.max(16, idx.length * 2 + 4) },
        { bredder: [44, 16, 16] }),
      alleArkLang(S.aar, S.grupper, k => S.v[k], 1, false),
      omArk(titelFig, [['Figur', titelFig], ['Enhed', enhed], ['Kilde', kilde], ['År', S.aar.join(', ')], ['Forklaring', infoTekst(info)]])] };
  }
  const wbErhverv = kode => wbFordelt('Hvor arbejder borgerne?', kode, D.erhverv, 'pct. af de beskæftigede med bopæl i området', 'DST RAS301', '_erhverv', 'Branche');
  const wbValg = kode => wbFordelt('Kommunalvalget', kode, { aar: D.valg.aar, grupper: D.valg.partier, v: D.valg.v }, 'pct. af de gyldige stemmer', 'DST KVRES', '_valg', 'Parti',
    (idx, a, l) => idx.filter(i => a[i] > 0 || (l[i] || 0) >= 1).sort((x, y) => a[y] - a[x]));
  function wbUdg(kode) {
    const U = D.udgiftsfordeling, navne = ['Byudvikling, miljø og forsyning', ...D.hovedkonti.slice(2)];
    const flet = v => v ? [v[0] + v[1], ...v.slice(2)] : null;
    const aar = [...new Set(Object.values(U).flatMap(d => Object.keys(d)))].sort();
    const fd = fordeling(kode), fl = fordeling('000');
    const data = [[K[kode].navn, ...fd.vals.map(v => celle(v, 0)), celle(sumAf(fd.vals), 0)], ...(fl ? [['Hele landet', ...fl.vals.map(v => celle(v, 0)), celle(sumAf(fl.vals), 0)]] : [])];
    const titel = `Hvad går driftsudgifterne til? ${fd.aar}, ${K[kode].navn}`;
    return { navn: titel, ark: [
      figurArk(titel, 'kr. pr. indbygger · Kilde: DST REGK31 (regnskab)', ['Område', ...navne, 'I alt'], data,
        { type: 'vandretStablet', kat: { c: 0, tal: false }, serier: navne.map((n, i) => ({ navn: n, c: i + 1, farve: HEX[i] })), dec: 0, omvendt: true, bred: 12, hoej: 14 },
        { bredder: [22, ...navne.map(() => 18), 12] }),
      alleArkLang(aar.map(Number), navne, k => U[k] ? aar.map(a => flet(U[k][a])) : null, 0, true),
      omArk('Hvad går driftsudgifterne til?', [['Figur', 'Nettodriftsudgifter pr. indbygger efter hovedområde'], ['Enhed', 'kr. pr. indbygger, løbende priser'], ['Kilde', 'DST REGK31 (regnskab)'], ['År', aarTxt(aar)], ['Forklaring', infoTekst('_udgifter')], ['Regionstal', REGTXT.sum]])] };
  }
  const LYS = { gr2: '#007059', gr1: '#32b699', mid: '#b5b5ae', rd1: '#ee8582', rd2: '#c00000', c0: '#daf3fe', c1: '#9cd8f1', c2: '#3dafd8', c3: '#2176a8', c4: '#0f3b78', dn2: '#c00000', dn1: '#f6c2c1', d0: '#b5b5ae', dp1: '#9cd8f1', dp2: '#2176a8', cna: '#e9e9e9' };
  async function kortPNG(svg, titel, legend, kilde) {
    try {
      const vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
      const W = 760, kh = Math.round(W * vb[3] / vb[2]), sw = (0.6 * vb[2] / W).toFixed(3);
      const klon = svg.cloneNode(true);
      klon.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); klon.setAttribute('width', W); klon.setAttribute('height', kh);
      klon.querySelectorAll('path').forEach(p => {
        const c = [...p.classList].find(x => LYS[x]);
        p.setAttribute('fill', LYS[c] || LYS.cna); p.setAttribute('stroke', '#ffffff'); p.setAttribute('stroke-width', sw);
        ['class', 'tabindex', 'aria-label', 'data-k', 'vector-effect'].forEach(x => p.removeAttribute(x));
      });
      klon.querySelectorAll('text').forEach(t => t.remove());
      klon.querySelectorAll('rect').forEach(r => { r.setAttribute('fill', 'none'); r.setAttribute('stroke', '#c2c2c2'); r.setAttribute('stroke-width', sw); r.removeAttribute('class'); });
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(klon)], { type: 'image/svg+xml' }));
      const img = new Image(); img.src = url; await img.decode();
      const pad = 16, lh = 22, maal = document.createElement('canvas').getContext('2d');
      maal.font = '14px Inter, Arial, sans-serif';
      const raekker = []; let x = pad, r = [];
      legend.forEach(([c, t]) => { const w = 20 + maal.measureText(t).width + 18; if (x + w > W - pad && r.length) { raekker.push(r); r = []; x = pad; } r.push([c, t, x]); x += w; });
      if (r.length) raekker.push(r);
      const H = 44 + kh + 12 + raekker.length * lh + 26, skala = 2;
      const cv = document.createElement('canvas'); cv.width = W * skala; cv.height = H * skala;
      const ctx = cv.getContext('2d'); ctx.scale(skala, skala);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#191919'; ctx.font = 'bold 18px Archivo, Inter, Arial, sans-serif'; ctx.fillText(titel, pad, 28);
      ctx.drawImage(img, 0, 44, W, kh);
      ctx.font = '14px Inter, Arial, sans-serif';
      raekker.forEach((rr, j) => rr.forEach(([c, t, x0]) => { const y = 44 + kh + 12 + j * lh; ctx.fillStyle = LYS[c] || LYS.cna; ctx.fillRect(x0, y, 14, 14); ctx.fillStyle = '#404040'; ctx.fillText(t, x0 + 20, y + 12); }));
      ctx.fillStyle = '#5f5f5f'; ctx.font = '12px Inter, Arial, sans-serif'; ctx.fillText(kilde, pad, H - 9);
      URL.revokeObjectURL(url);
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      return blob ? { data: new Uint8Array(await blob.arrayBuffer()), b: W, h: H, beskrivelse: titel } : null;
    } catch (e) { console.warn('Kortet kunne ikke gemmes som billede', e); return null; }
  }
  async function wbRang(m, aar, reg, medKort) {
    const koder = reg ? REGK : KODER;
    const vs = vaerdier(m, aar, koder).sort((a, b) => b[1] - a[1]);
    const land = refVal(m, aar, koder), landNavn = m.v['000'] ? 'Hele landet' : reg ? 'Medianregion' : 'Mediankommune';
    const data = vs.map(([k, v], i) => [i + 1, K[k].navn, k, celle(v, m.decimaler)]);
    const titel = `${m.navn}, ${reg ? 'regioner' : 'kommuner'}, ${aar}`;
    const under = `${m.enhed} · ${landNavn}: ${fmt(land, m)} · Kilde: ${m.kilde}`;
    let billede = null;
    if (medKort) {
      const svg = $(reg ? '#rgkort svg' : '#kort svg');
      if (svg) {
        const kl = klasser(m, aar, koder);
        billede = await kortPNG(svg, titel, kl.legend, `Kilde: ${m.kilde} · Kommuneblik`);
        if (billede) billede.fra = [5, 3];
      }
    }
    const hoej = reg ? 16 : Math.round(vs.length * 0.85) + 4;
    const kol0 = billede ? 5 + Math.ceil(billede.b / 64) + 1 : 5;
    return { navn: titel, ark: [
      figurArk(titel, under, ['Nr.', reg ? 'Region' : 'Kommune', 'Kode', String(aar)], data,
        { type: 'vandret', kat: { c: 1, tal: false }, serier: [{ navn: String(aar), c: 3, farve: HEX[0] }], dec: m.decimaler, omvendt: true, skip: 1, fra: [kol0, 3], til: [kol0 + 9, 3 + hoej] },
        { bredder: [6, 22, 7, 13], billede }),
      alleArkMaal(m), omArk(m.navn, maalFelter(m))] };
  }
  async function bygWb(spec) {
    const [type, a, b, c] = spec.split(':');
    if (type === 'linje') return wbLinje(a, b.split('.'), c);
    if (type === 'opd') return wbOpd(a, b);
    if (type === 'erhverv') return wbErhverv(a);
    if (type === 'valg') return wbValg(a);
    if (type === 'udg') return wbUdg(a);
    if (type === 'kort') {
      const reg = a === 'regioner', key = reg ? state.regMaal : state.kortMaal, m = D.maal[key]; m.key = key;
      return wbRang(m, +$(reg ? '#rgaar' : '#kaar').value || sidsteAar(m, reg ? REGK : KODER), reg, true);
    }
    if (type === 'rang') {
      const reg = state.rangNiveau === 'regioner', m = D.maal[state.rangMaal]; m.key = state.rangMaal;
      return wbRang(m, +$('#raar').value || sidsteAar(m, reg ? REGK : KODER), reg, false);
    }
    throw new Error('Ukendt figur: ' + spec);
  }
  // æ, ø og å skrives om, fordi nogle browsere ellers ignorerer filnavnet og gemmer filen som "download"
  const OMSKRIV = { æ: 'ae', ø: 'oe', å: 'aa', Æ: 'Ae', Ø: 'Oe', Å: 'Aa', '–': '-', '—': '-' };
  const filnavn = s => `Kommuneblik - ${s}`.replace(/[æøåÆØÅ–—]/g, c => OMSKRIV[c]).normalize('NFKD').replace(/[^\x20-\x7e]/g, '')
    .replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.xlsx';
  document.addEventListener('click', async e => {
    const knap = e.target.closest('[data-dl]'); if (!knap) return;
    e.preventDefault();
    if (knap.getAttribute('aria-busy') === 'true') return;
    const tekst = knap.querySelector('.t'), gl = tekst ? tekst.textContent : '', titel = knap.title;
    knap.setAttribute('aria-busy', 'true'); knap.classList.remove('fejl'); if (tekst) tekst.textContent = 'Henter …';
    try {
      const wb = await bygWb(knap.dataset.dl);
      const blob = await window.KBExcel.lavXlsx(wb.ark);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filnavn(wb.navn);
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      if (tekst) tekst.textContent = gl;
    } catch (err) {
      console.error(err);
      knap.classList.add('fejl'); knap.title = 'Filen kunne ikke laves. Prøv igen.';
      if (tekst) tekst.textContent = 'Fejl – prøv igen';
      setTimeout(() => { knap.classList.remove('fejl'); knap.title = titel; if (tekst) tekst.textContent = gl; }, 5000);
    } finally { knap.removeAttribute('aria-busy'); }
  });

  /* ---------- visninger ---------- */
  const main = $('#main');
  function setView(v) {
    observers.forEach(o => o.disconnect()); observers = []; skjulTip(); lukInfo(false);
    state.view = v;
    document.querySelectorAll('nav.tabs a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  function overblik() {
    setView('overblik');
    const mb = D.maal.bef, mv = D.maal.vaekst;
    const ba = sidsteAar(mb), land = val(mb, '000', ba);
    const va = mv ? sidsteAar(mv) : null;
    const vs = mv ? vaerdier(mv, va).sort((a, b) => b[1] - a[1]) : [];
    const voks = vs.filter(x => x[1] > 0).length;
    const titel = `${nf(0).format(land)} indbyggere i 98 kommuner – ${voks} af dem voksede sidste år`;
    const sub = mv ? `Befolkningen ændrede sig ${fmt(val(mv, '000', va), mv)} fra 1. januar ${va - 1} til 1. januar ${va}. Størst vækst: ${esc(K[vs[0][0]].navn)} (${fmt(vs[0][1], mv)}). Størst fald: ${esc(K[vs[vs.length - 1][0]].navn)} (${fmt(vs[vs.length - 1][1], mv)}).` : '';
    const liste = maalListe();
    if (!D.maal[state.kortMaal]) state.kortMaal = liste[0];
    main.innerHTML = `
      <section class="band"><div class="wrap">
        <h2>${esc(titel)}</h2><p class="muted">${sub}</p>
        <div class="tiles">${NOEGLE.filter(k => D.maal[k]).map(k => tile(D.maal[k], '000', false)).join('')}</div>
        <p class="small muted">Landstal, eller mediankommunen hvor DST ikke giver et landstal. Ændringer i procent eller procentpoint siden året før.</p>
      </div></section>
      <section class="band"><div class="wrap split">
        <div>
          <div class="filters">
            <label for="kmaal">Vis på kortet<select id="kmaal">${KATEGORIER.map(c => `<optgroup label="${c}">${liste.filter(k => D.maal[k].kategori === c).map(k => `<option value="${k}">${esc(D.maal[k].navn)}</option>`).join('')}</optgroup>`).join('')}</select></label>
            <label for="kaar">År<select id="kaar"></select></label>
            <span id="kinfo"></span>
            ${dlTxt('kort:kommuner', 'kortet')}
          </div>
          <div class="mapbox" id="kort"></div>
          <div class="legend" id="klegend"></div>
        </div>
        <div class="panel"><h3 id="toptitel"></h3><p class="small muted" id="topsub"></p><div class="rows" id="top"></div><h3 style="margin-top:18px">Laveste</h3><div class="rows" id="bund"></div></div>
      </div></section>
      <section class="band"><div class="wrap"><h3>Alle 98 kommuner</h3><p class="small muted">Seneste år for hvert mål. Klik på en overskrift for at sortere og på et navn for at se kommunen.</p><div class="scroll"><table id="alle"></table></div></div></section>`;
    $('#kmaal').value = state.kortMaal;
    $('#kmaal').addEventListener('change', e => { state.kortMaal = e.target.value; state.kortAar = null; store.set('kortMaal', state.kortMaal); tegnKort(); });
    $('#kaar').addEventListener('change', e => { state.kortAar = +e.target.value; tegnKort(); });
    tegnKort(); tegnAlle();
  }
  function rowHTML(m, k, v, n, lo, hi, med, me) {
    const span = hi - lo || 1, z = (0 - lo) / span * 100, w = Math.abs(v) / span * 100;
    const left = v >= 0 ? z : z - w;
    return `<a class="row${me ? ' me' : ''}" href="${omrUrl(k)}"><span class="n">${n}</span><span>${esc(K[k].navn)}</span><span class="track">${lo < 0 ? `<span class="zero" style="left:${z}%"></span>` : ''}<b class="${v < 0 ? 'neg' : ''}" style="left:${left}%;width:${Math.max(w, .4)}%"></b>${med != null ? `<span class="med" style="left:${(med - lo) / span * 100}%"></span>` : ''}</span><span class="v">${esc(fmt(v, m))}</span></a>`;
  }
  function tegnKort() {
    const m = D.maal[state.kortMaal]; m.key = state.kortMaal;
    const aarListe = m.aar.filter(a => vaerdier(m, a).length >= 80);
    const aar = state.kortAar && aarListe.includes(state.kortAar) ? state.kortAar : sidsteAar(m);
    $('#kaar').innerHTML = aarListe.slice().reverse().map(a => `<option ${a === aar ? 'selected' : ''}>${a}</option>`).join('');
    const kl = klasser(m, aar);
    const box = $('#kort');
    box.innerHTML = kortSVG(k => kl.klasse(val(m, k, aar)), { zoom: state.zoom, sel: state.kode, fokus: true, label: `${m.navn} ${aar} pr. kommune` }) +
      `<button class="zoom" id="zoom" aria-pressed="${state.zoom}">${state.zoom ? 'Hele landet' : 'Zoom ind på hovedstaden'}</button>`;
    bindKort(box, m, aar, k => { location.hash = 'kommune-' + k; });
    $('#zoom').addEventListener('click', () => { state.zoom = !state.zoom; tegnKort(); });
    $('#klegend').innerHTML = kl.legend.map(([c, t]) => `<span><i class="${c}" style="background:var(--${c.replace(/^c/, 'q')})"></i>${esc(t)}</span>`).join('') + `<span><i class="na"></i>Ingen tal</span>` + (retningTekst(m) ? `<span class="rt">${retningTekst(m)}</span>` : '');
    const vs = vaerdier(m, aar).sort((a, b) => b[1] - a[1]);
    const lo = Math.min(0, ...vs.map(x => x[1])), hi = Math.max(0, ...vs.map(x => x[1])), med = median(vs.map(x => x[1]));
    $('#kinfo').innerHTML = ibTxt(state.kortMaal);
    $('#toptitel').textContent = `${m.navn}: højeste, ${aar}`;
    $('#topsub').textContent = `${m.beskrivelse || ''} Medianen (stregen) er ${fmt(med, m).replace(/\.$/, '')}.`.trim();
    $('#top').innerHTML = vs.slice(0, 10).map((x, i) => rowHTML(m, x[0], x[1], i + 1, lo, hi, med, x[0] === state.kode)).join('');
    $('#bund').innerHTML = vs.slice(-5).map((x, i) => rowHTML(m, x[0], x[1], vs.length - 4 + i, lo, hi, med, x[0] === state.kode)).join('');
  }
  function tegnAlle() {
    const cols = NOEGLE.filter(k => D.maal[k]);
    const data = KODER.map(k => ({ k, navn: K[k].navn, region: regionKort(K[k].region), ...Object.fromEntries(cols.map(c => [c, seneste(D.maal[c], k)[1]])) }));
    const { col, dir } = state.sort;
    data.sort((a, b) => {
      const x = a[col], y = b[col];
      if (typeof x === 'string' || typeof y === 'string') return dir * String(x).localeCompare(String(y), 'da');
      return dir * ((x ?? -Infinity) - (y ?? -Infinity));
    });
    const th = (c, t, num) => `<th class="${num ? 'num' : ''}" aria-sort="${col === c ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-c="${c}">${esc(t)}${col === c ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button>${num ? ib(c) : ''}</th>`;
    $('#alle').innerHTML = `<thead><tr>${th('navn', 'Kommune')}${th('region', 'Region')}${cols.map(c => th(c, D.maal[c].navn, true)).join('')}</tr></thead><tbody>${data.map(r => `<tr><td><a href="#kommune-${r.k}">${esc(r.navn)}</a></td><td>${esc(r.region)}</td>${cols.map(c => `<td class="num">${esc(fmt(r[c], D.maal[c], false))}</td>`).join('')}</tr>`).join('')}</tbody>`;
    $('#alle').querySelectorAll('th button[data-c]').forEach(b => b.addEventListener('click', () => {
      const c = b.dataset.c; state.sort = { col: c, dir: state.sort.col === c ? -state.sort.dir : (c === 'navn' || c === 'region' ? 1 : -1) }; tegnAlle();
    }));
  }

  /* ---------- opdelinger: stablede søjler eller linjer ---------- */
  const opdListe = c => Object.keys(D.opdelinger || {}).filter(o => D.opdelinger[o].kategori === c);
  const opdM = (key, o) => ({ key: 'opd_' + key, navn: o.navn, enhed: o.enhed, decimaler: o.decimaler, retning: 0, aar: o.aar });
  const opdVis = key => state.opdVis[key] === 'linjer' ? 'linjer' : 'soejler';
  const sumAf = xs => xs.reduce((a, b) => a + (b || 0), 0);
  function opdelingCard(key, kode) {
    const o = D.opdelinger[key], m = opdM(key, o), rk = o.v[kode] || [], land = o.v['000'] || [];
    const vis = opdVis(key), tot = o.stak !== 'andel';
    let li = -1; rk.forEach((x, i) => { if (x) li = i; });
    let sub = 'Ingen tal for området.';
    if (li >= 0) {
      const a = o.aar[li], x = rk[li], l = kode !== '000' ? land[li] : null;
      if (o.stak === 'andel') {
        const i = x.indexOf(Math.max(...x));
        sub = `Største gruppe i ${a}: ${esc(o.dele[i].toLowerCase())} med <b>${esc(fmt(x[i], m))}</b>${l ? ` · hele landet: ${esc(fmt(l[i], m))}` : ''}`;
      } else sub = `${esc(o.total)} i ${a}: <b>${esc(fmt(sumAf(x), m))}</b>${l ? ` · hele landet: ${esc(fmt(sumAf(l), m))}` : ''}`;
    }
    const legend = `<div class="legend">${o.dele.map((d, i) => `<span><i class="${vis === 'linjer' ? 'line' : ''}" style="background:${SERIE[i]}"></i>${esc(d)}</span>`).join('')}${o.stak === 'netto' && vis === 'soejler' ? `<span><i class="tot"></i>${esc(o.total)}</span>` : ''}</div>`;
    const knap = (v, t) => `<button type="button" data-opdvis="${v}" aria-pressed="${vis === v}">${t}</button>`;
    const rows = o.aar.map((a, i) => rk[i] ? `<tr><td>${a}</td>${rk[i].map(x => `<td class="num">${esc(fmt(x, m))}</td>`).join('')}${tot ? `<td class="num"><b>${esc(fmt(sumAf(rk[i]), m))}</b></td>` : ''}</tr>` : '').join('');
    return `<div class="chart opd" data-opd="${key}" data-kode="${kode}">
      <div class="chead"><h3>${esc(o.navn)}${ib(key)}${dlKnap(`opd:${key}:${kode}`, o.navn)}</h3><div class="segknap" role="group" aria-label="Vis figuren som">${knap('soejler', 'Stablede søjler')}${knap('linjer', 'Linjer')}</div></div>
      <p class="sub">${sub}</p>${legend}<div class="fig" id="o-${key}"></div>
      <details class="tbl"><summary>Vis tallene</summary><div class="scroll"><table><thead><tr><th>År</th>${o.dele.map(d => `<th class="num">${esc(d)}</th>`).join('')}${tot ? `<th class="num">${esc(o.total)}</th>` : ''}</tr></thead><tbody>${rows}</tbody></table></div></details></div>`;
  }
  function tegnOpdeling(key, kode) {
    const fig = $('#o-' + key); if (!fig) return;
    const o = D.opdelinger[key], m = opdM(key, o), rk = o.v[kode] || o.aar.map(() => null);
    if (fig._ro) fig._ro.disconnect();
    const label = `${o.navn}, ${K[kode] ? K[kode].navn : 'hele landet'}`;
    if (opdVis(key) === 'linjer') linje(fig, { aar: o.aar, m, nul: o.stak === 'netto', label, serier: o.dele.map((d, i) => ({ navn: d, farve: SERIE[i], vals: rk.map(x => x ? x[i] : null) })) });
    else soejler(fig, { aar: o.aar, rk, o, m, label });
  }
  $('#main').addEventListener('click', e => {
    const b = e.target.closest('[data-opdvis]'); if (!b) return;
    const card = b.closest('[data-opd]'); const key = card.dataset.opd, kode = card.dataset.kode, v = b.dataset.opdvis;
    if (opdVis(key) === v) return;
    state.opdVis[key] = v; store.set('opdVis', state.opdVis); skjulTip();
    const gl = $('#o-' + key); if (gl && gl._ro) gl._ro.disconnect();
    card.outerHTML = opdelingCard(key, kode); tegnOpdeling(key, kode);
    const ny = document.querySelector(`[data-opd="${key}"] [data-opdvis="${v}"]`); if (ny) ny.focus();
  });
  function barPath(x, y, w, h, rt, rb) {
    return `M${x},${y + rt}` + (rt ? `Q${x},${y} ${x + rt},${y}L${x + w - rt},${y}Q${x + w},${y} ${x + w},${y + rt}` : `L${x + w},${y}`) +
      `L${x + w},${y + h - rb}` + (rb ? `Q${x + w},${y + h} ${x + w - rb},${y + h}L${x + rb},${y + h}Q${x},${y + h} ${x},${y + h - rb}` : `L${x},${y + h}`) + 'Z';
  }
  function soejler(fig, cfg) {
    const { aar, rk, o, m } = cfg;
    let cur = null;
    const draw = () => {
      const W = fig.clientWidth, H = fig.clientHeight; if (!W || !H) return;
      const idx = aar.map((_, i) => i).filter(i => rk[i]);
      if (!idx.length) { fig.innerHTML = '<p class="empty">Ingen tal for området.</p>'; return; }
      let lo = 0, hi = 0;
      idx.forEach(i => { let p = 0, n = 0; rk[i].forEach(x => { if (x > 0) p += x; else n += x || 0; }); lo = Math.min(lo, n); hi = Math.max(hi, p); });
      if (o.stak === 'andel') { lo = 0; hi = 100; }  // afrunding kan give 100,1
      const { t, step } = ticks(lo, hi, H < 230 ? 3 : 4);
      const dec = Math.max(0, Math.min(2, -Math.floor(Math.log10(step) + 1e-9)));
      const lab = t.map(v => fmtTick(v, dec));
      const padL = Math.max(...lab.map(s => s.length)) * 7.2 + 12, padR = 8, padT = 10, padB = 26;
      const pw = W - padL - padR, ph = H - padT - padB, t0 = t[0], tN = t[t.length - 1];
      const i0 = idx[0], i1 = idx[idx.length - 1], band = pw / (i1 - i0 + 1), bw = Math.max(3, Math.min(36, band * 0.72));
      const cx = i => padL + band * (i - i0 + 0.5);
      const y = v => padT + (1 - (v - t0) / (tN - t0)) * ph;
      let g = '<g class="hov"></g>';
      t.forEach((v, j) => { g += `<line class="${v === 0 ? 'base' : 'grid'}" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"></line><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${esc(lab[j])}</text>`; });
      const stride = Math.max(1, Math.ceil(46 / band));
      for (let i = i0; i <= i1; i++) if ((i1 - i) % stride === 0) g += `<text x="${cx(i)}" y="${H - 6}" text-anchor="middle">${aar[i]}</text>`;
      idx.forEach(i => {
        const parts = rk[i], x = cx(i) - bw / 2;
        const sidstePos = parts.reduce((a, v, j) => v > 0 ? j : a, -1), sidsteNeg = parts.reduce((a, v, j) => v < 0 ? j : a, -1);
        let p = 0, n = 0;
        parts.forEach((v, j) => {
          if (!v) return;
          const a = v > 0 ? p : n, b = a + v; if (v > 0) p = b; else n = b;
          let yt = y(Math.max(a, b)), yb = y(Math.min(a, b));
          if (yb - yt > 3) { yt += 1; yb -= 1; }  // 2 px luft mellem segmenterne
          const r = Math.max(0, Math.min(4, bw / 2, yb - yt));
          g += `<path d="${barPath(x, yt, bw, yb - yt, v > 0 && j === sidstePos ? r : 0, v < 0 && j === sidsteNeg ? r : 0)}" style="fill:${SERIE[j]}"></path>`;
        });
        if (o.stak === 'netto') g += `<circle class="dot tot" r="4" cx="${cx(i)}" cy="${y(p + n)}"></circle>`;
      });
      g += `<rect class="hit" x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="transparent"></rect>`;
      fig.innerHTML = `<svg tabindex="0" role="img" aria-label="${esc(cfg.label)}">${g}</svg>`;
      const svg = fig.firstChild, hov = svg.querySelector('.hov');
      const vis = (i, X, Y) => {
        cur = i;
        hov.innerHTML = `<rect class="bandhov" x="${cx(i) - band / 2}" y="${padT}" width="${band}" height="${ph}"></rect>`;
        visTip(X, Y, tt => {
          tt.append(mk('div', 'muted small', String(aar[i])));
          rk[i].forEach((v, j) => { const r = mk('div', 'tr'); const sw = mk('i', 'sq'); sw.style.background = SERIE[j]; r.append(sw, mk('span', 'tv', fmt(v, m)), mk('span', 'muted', o.dele[j])); tt.append(r); });
          if (o.stak !== 'andel') { const r = mk('div', 'tr'); r.append(mk('i', 'sq tot'), mk('span', 'tv', fmt(sumAf(rk[i]), m)), mk('span', 'muted', o.total)); tt.append(r); }
        });
      };
      const skjul = () => { hov.innerHTML = ''; skjulTip(); };
      const fra = e => { const r = svg.getBoundingClientRect(); return Math.max(i0, Math.min(i1, i0 + Math.floor((e.clientX - r.left - padL) / band))); };
      svg.addEventListener('pointermove', e => { const i = fra(e); if (rk[i]) vis(i, e.clientX, e.clientY); else skjul(); });
      svg.addEventListener('pointerleave', skjul);
      svg.addEventListener('blur', skjul);
      svg.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault(); const d = e.key === 'ArrowLeft' ? -1 : 1;
        let i = cur ?? (d < 0 ? i1 + 1 : i0 - 1);
        do { i += d; } while (i >= i0 && i <= i1 && !rk[i]);
        if (i < i0 || i > i1) return;
        const r = svg.getBoundingClientRect(); vis(i, r.left + cx(i), r.top + padT);
      });
    };
    const ro = new ResizeObserver(draw); ro.observe(fig); observers.push(ro); fig._ro = ro;
  }

  /* ---------- profil for en kommune eller en region ---------- */
  function kommunerHTML(reg) {
    const mb = D.maal.bef, mv = D.maal.vaekst, ms = D.maal.skattepct;
    const ks = K[reg].kommuner.slice().sort((a, b) => (seneste(mb, b)[1] || 0) - (seneste(mb, a)[1] || 0));
    return `<div class="scroll"><table><thead><tr><th>Kommune</th><th class="num">${esc(mb.navn)}</th>${mv ? `<th class="num">${esc(mv.navn)}${ib('vaekst')}</th>` : ''}${ms ? `<th class="num">Skatteprocent${ib('skattepct')}</th>` : ''}<th>Budget 2027: skat${ib('_budget')}</th></tr></thead><tbody>${ks.map(x => `<tr><td><a href="#kommune-${x}">${esc(K[x].navn)}</a></td><td class="num">${esc(fmt(seneste(mb, x)[1], mb, false))}</td>${mv ? `<td class="num">${esc(fmt(seneste(mv, x)[1], mv))}</td>` : ''}${ms ? `<td class="num">${esc(fmt(seneste(ms, x)[1], ms, false))}</td>` : ''}<td>${D.budget2027[x] ? esc(skatType(D.budget2027[x])) : '<span class="muted">ingen analyse</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function profil(kode) {
    if (!K[kode]) kode = K[state.kode] ? state.kode : KODER[0];
    const reg = erRegion(kode), koder = reg ? REGK : KODER;
    if (reg) { state.region = kode; store.set('region', kode); } else { state.kode = kode; store.set('kode', kode); }
    $('#vaelg').value = kode;
    setView(reg ? 'regioner' : 'kommune');
    const k = K[kode], mb = D.maal.bef;
    const [ba, bv] = seneste(mb, kode); const r = rang(mb, kode, ba);
    const mv = D.maal.vaekst; const vv = mv ? seneste(mv, kode)[1] : null;
    const vTxt = vv != null ? `, ${vv >= 0 ? '+' : '−'}${nf(2).format(Math.abs(vv))} pct. på et år` : '';
    const sub = reg
      ? `${k.kommuner.length} kommuner · ${nf(0).format(bv)} indbyggere 1. januar ${ba}${vTxt} · nr. ${r[0]} af ${r[1]} regioner efter størrelse.`
      : `<a href="#region-${k.regkode}">${esc(k.region)}</a> · ${nf(0).format(bv)} indbyggere 1. januar ${ba}${vTxt} · nr. ${r[0]} af ${r[1]} efter størrelse.`;
    const iHoved = !reg && k.region === 'Region Hovedstaden' && kode !== '400';
    const fd = fordeling(kode), fl = fordeling('000');
    const kurver = c => maalListe().filter(x => D.maal[x].kategori === c && D.maal[x].aar.length > 1 && !UDENKURVE.has(x) && (!reg || D.maal[x].v[kode]));
    const serierFor = (m, x) => {
      const s = [{ navn: k.navn, farve: SERIE[0], vals: m.v[kode] || m.aar.map(() => null) }];
      if (!SUM.has(x)) { const rf = ref(m, koder); s.push({ navn: rf.navn, farve: SERIE[s.length], vals: rf.vals }); }
      return s;
    };
    const kat = KATEGORIER.map(c => {
      const ks = kurver(c), opd = opdListe(c).filter(o => D.opdelinger[o].v[kode]);
      if (!ks.length && !opd.length) return '';
      const kort = ks.map(x => {
        const m = D.maal[x]; m.key = x;
        const serier = serierFor(m, x);
        const [a, v] = seneste(m, kode); const rv = a ? refVal(m, a, koder) : null;
        const s = a ? `${esc(k.navn)}: <b>${esc(fmt(v, m))}</b> i ${a}${!SUM.has(x) && rv != null ? ` · ${esc(serier[1].navn.toLowerCase())}: ${esc(fmt(rv, m))}` : ''}` : 'Ingen tal for området.';
        return chartCard('f-' + x, m, m.navn, s, serier, `linje:${x}:${kode}:${reg ? 'r' : 'k'}`);
      }).join('');
      const seg = c === 'Økonomi' && fd ? `<div class="chart" style="grid-column:1/-1"><h3>Hvad går driftsudgifterne til? ${esc(fd.aar)}${ib('_udgifter')}${dlKnap(`udg:${kode}`, 'udgiftsfordelingen')}</h3><p class="sub">Nettodriftsudgifter pr. indbygger fordelt på hovedområder, ${esc(k.navn)}${reg ? ' (kommunerne i regionen)' : ''} og hele landet.</p>${segHTML(k.navn, fd)}${fl ? segHTML('Hele landet', fl) : ''}<div class="legend">${fd.navne.map((n, i) => `<span><i style="background:${SERIE[i]}"></i>${esc(n)}</span>`).join('')}</div><details class="tbl"><summary>Vis tallene</summary><div class="scroll"><table><thead><tr><th>Område</th><th class="num">${esc(k.navn)}</th><th class="num">Hele landet</th></tr></thead><tbody>${fd.navne.map((n, i) => `<tr><td>${esc(n)}</td><td class="num">${esc(nf(0).format(fd.vals[i]))} kr.</td><td class="num">${fl ? esc(nf(0).format(fl.vals[i])) + ' kr.' : '–'}</td></tr>`).join('')}</tbody></table></div></details></div>` : (c === 'Erhverv' ? erhvervHTML(kode) : c === 'Fritid og samfund' ? valgHTML(kode) : '');
      const note = reg && c === 'Økonomi' ? '<p class="small muted">Tallene gælder kommunerne i regionen lagt sammen. Regionsrådets egen økonomi er ikke med.</p>' : '';
      return `<section class="band" id="kat-${KATEGORIER.indexOf(c)}"><div class="wrap"><h2 style="font-size:28px">${c}</h2>${note}<div class="grid2">${opd.map(o => opdelingCard(o, kode)).join('')}${kort}${seg}</div></div></section>`;
    }).join('');
    const kunKommuner = reg ? maalListe().filter(x => !D.maal[x].v[kode]).map(x => D.maal[x].navn.toLowerCase()) : [];
    main.innerHTML = `
      <section class="band"><div class="wrap split prof">
        <div><h2>${esc(k.navn)}${reg ? '' : ' Kommune'}</h2><p class="muted">${sub}</p>
          <div class="tiles">${NOEGLE.filter(x => D.maal[x] && x !== 'bef').map(x => { D.maal[x].key = x; return tile(D.maal[x], kode, true); }).join('')}${D.maal.areal ? tile(D.maal.areal, kode, true) : ''}</div>
          <p class="small muted">Rang: nr. 1 er den ${reg ? 'region' : 'kommune'} med den højeste værdi. Pilene viser ændringen siden året før.${kunKommuner.length ? ` Disse mål findes kun for kommuner: ${esc(kunKommuner.join(', '))}.` : ''}</p></div>
        <div><div class="mapbox" id="lokal"></div><p class="small muted">${reg ? 'Regionens kommuner er fremhævet. Klik på en kommune for at se den.' : `${iHoved ? 'Udsnit: hovedstadsområdet.' : 'Bornholm er vist i boksen øverst til højre.'} Klik på en anden kommune for at skifte.`}</p></div>
      </div></section>
      ${hopHTML(true, reg ? 'Kommunerne' : 'Budget 2027')}
      <section class="band" id="kat-budget"><div class="wrap">${reg
        ? `<h2 style="font-size:28px">Kommunerne i ${esc(k.navn)}${ib('_regioner')}</h2>${kommunerHTML(kode)}`
        : `<h2 style="font-size:28px">Budgetaftale 2027${ib('_budget')}</h2>${budgetHTML(kode)}`}</div></section>
      ${kat}`;
    const lb = $('#lokal');
    lb.innerHTML = kortSVG(x => 'loc' + ((reg ? K[x].regkode === kode : x === kode) ? ' me' : ''), { zoom: iHoved, label: `${k.navn} på kortet` });
    bindKort(lb, null, null, x => { location.hash = 'kommune-' + x; });
    KATEGORIER.forEach(c => {
      opdListe(c).forEach(o => tegnOpdeling(o, kode));
      kurver(c).forEach(x => {
        const m = D.maal[x]; const fig = $('#f-' + x); if (!fig) return;
        linje(fig, { aar: m.aar, serier: serierFor(m, x), m, label: `${m.navn}, ${k.navn}` });
      });
    });
    scrollTo(0, 0);
  }

  /* ---------- de fem regioner ---------- */
  function regionOversigt() {
    setView('regioner');
    const mv = D.maal.vaekst, liste = maalListe().filter(x => REGK.some(r => D.maal[x].v[r]));
    if (!liste.includes(state.regMaal)) state.regMaal = liste.includes('vaekst') ? 'vaekst' : liste[0];
    const va = sidsteAar(mv, REGK), vs = vaerdier(mv, va, REGK).sort((a, b) => b[1] - a[1]);
    const titel = `${K[vs[0][0]].navn} voksede mest i ${va}, ${K[vs[vs.length - 1][0]].navn} mindst`;
    const sub = `Befolkningen ændrede sig mellem ${fmt(vs[vs.length - 1][1], mv)} og ${fmt(vs[0][1], mv)} fra 1. januar ${va - 1} til 1. januar ${va}. Hele landet: ${fmt(val(mv, '000', va), mv).replace(/\.$/, '')}.`;
    const cols = NOEGLE.filter(x => D.maal[x] && REGK.some(r => D.maal[x].v[r]));
    main.innerHTML = `
      <section class="band"><div class="wrap">
        <h2>${esc(titel)}</h2><p class="muted">${esc(sub)}</p>
        <div class="scroll"><table><thead><tr><th>Region</th>${cols.map(c => `<th class="num">${esc(D.maal[c].navn)}${ib(c)}</th>`).join('')}</tr></thead><tbody>${REGK.map(r => `<tr><td class="nw"><a href="#region-${r}">${esc(K[r].navn)}</a><br><span class="muted small">${K[r].kommuner.length} kommuner</span></td>${cols.map(c => `<td class="num">${esc(fmt(seneste(D.maal[c], r)[1], D.maal[c], false))}</td>`).join('')}</tr>`).join('')}<tr class="land"><td>Hele landet</td>${cols.map(c => `<td class="num">${D.maal[c].v['000'] ? esc(fmt(seneste(D.maal[c], '000')[1], D.maal[c], false)) : '–'}</td>`).join('')}</tr></tbody></table></div>
        <p class="small muted">Seneste år for hvert mål. Klik på en region for at se alle dens tal og figurer. ${ibTxt('_regioner', 'Sådan er regionstallene lavet')}</p>
      </div></section>
      <section class="band"><div class="wrap split">
        <div>
          <div class="filters">
            <label for="rgmaal">Vis på kortet<select id="rgmaal">${KATEGORIER.map(c => { const ks = liste.filter(k => D.maal[k].kategori === c); return ks.length ? `<optgroup label="${c}">${ks.map(k => `<option value="${k}">${esc(D.maal[k].navn)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
            <label for="rgaar">År<select id="rgaar"></select></label>
            <span id="rginfo"></span>
            ${dlTxt('kort:regioner', 'kortet')}
          </div>
          <div class="mapbox regmode" id="rgkort"></div>
          <div class="legend" id="rglegend"></div>
        </div>
        <div class="panel"><h3 id="rgtitel"></h3><p class="small muted" id="rgsub"></p><div class="rows" id="rgrows"></div></div>
      </div></section>`;
    $('#rgmaal').value = state.regMaal;
    $('#rgmaal').addEventListener('change', e => { state.regMaal = e.target.value; state.regAar = null; store.set('regMaal', state.regMaal); tegnRegKort(); });
    $('#rgaar').addEventListener('change', e => { state.regAar = +e.target.value; tegnRegKort(); });
    tegnRegKort();
  }
  function tegnRegKort() {
    const m = D.maal[state.regMaal]; m.key = state.regMaal;
    const aarListe = m.aar.filter(a => vaerdier(m, a, REGK).length === REGK.length);
    const aar = state.regAar && aarListe.includes(state.regAar) ? state.regAar : sidsteAar(m, REGK);
    $('#rgaar').innerHTML = aarListe.slice().reverse().map(a => `<option ${a === aar ? 'selected' : ''}>${a}</option>`).join('');
    const kl = klasser(m, aar, REGK);
    const box = $('#rgkort');
    box.innerHTML = kortSVG(k => kl.klasse(val(m, K[k].regkode, aar)), { fokus: true, label: `${m.navn} ${aar} pr. region` });
    bindKort(box, m, aar, k => { location.hash = 'region-' + K[k].regkode; }, true);
    $('#rglegend').innerHTML = kl.legend.map(([c, t]) => `<span><i class="${c}" style="background:var(--${c.replace(/^c/, 'q')})"></i>${esc(t)}</span>`).join('') + (retningTekst(m) ? `<span class="rt">${retningTekst(m)}</span>` : '');
    const vs = vaerdier(m, aar, REGK).sort((a, b) => b[1] - a[1]);
    const lo = Math.min(0, ...vs.map(x => x[1])), hi = Math.max(0, ...vs.map(x => x[1]));
    const land = refVal(m, aar, REGK), landNavn = m.v['000'] ? 'hele landet' : 'medianregionen';
    $('#rginfo').innerHTML = ibTxt(state.regMaal);
    $('#rgtitel').textContent = `${m.navn}, ${aar}`;
    $('#rgsub').textContent = `${m.beskrivelse || ''} Stregen viser ${landNavn}${land != null ? ` (${fmt(land, m)})` : ''}.`.trim();
    $('#rgrows').innerHTML = vs.map((x, i) => rowHTML(m, x[0], x[1], i + 1, lo, hi, land, x[0] === state.region)).join('');
  }

  function sammenlign() {
    setView('sammenlign');
    if (!state.sml) state.sml = [state.kode, '751', '851', '101'].filter((x, i, a) => K[x] && a.indexOf(x) === i).slice(0, 3);
    const o1 = (x, sel) => `<option value="${x}" ${x === sel ? 'selected' : ''}>${esc(K[x].navn)}</option>`;
    const opt = sel => `<option value="">– ingen –</option><optgroup label="Regioner">${REGK.map(x => o1(x, sel)).join('')}</optgroup><optgroup label="Kommuner">${KODER.slice().sort((a, b) => K[a].navn.localeCompare(K[b].navn, 'da')).map(x => o1(x, sel)).join('')}</optgroup>`;
    // farven følger pladsen (kommune 1, 2, 3), så en tom plads ikke omfarver de andre
    const plads = state.sml.map((x, i) => [x, i]).filter(([x]) => K[x]);
    const valgt = plads.map(([x]) => x);
    const serierFor = m => plads.map(([x, i]) => ({ navn: K[x].navn, farve: SERIE[i], vals: m.v[x] || m.aar.map(() => null) }));
    const tabel = `<div class="scroll"><table><thead><tr><th>Mål (seneste år)</th>${valgt.map(x => `<th class="num">${esc(K[x].navn)}</th>`).join('')}<th class="num">Land/median</th></tr></thead><tbody>${maalListe().map(x => {
      const m = D.maal[x]; m.key = x; const a = sidsteAar(m);
      return `<tr><td>${esc(m.navn)}${ib(x)} <span class="muted small">${a}</span></td>${valgt.map(k => `<td class="num">${esc(fmt(val(m, k, a), m))}</td>`).join('')}<td class="num">${SUM.has(x) ? '–' : esc(fmt(refVal(m, a), m))}</td></tr>`;
    }).join('')}</tbody></table></div>`;
    main.innerHTML = `
      <section class="band"><div class="wrap">
        <h2>Sammenlign op til tre kommuner eller regioner</h2>
        <p class="muted">Hele landet, eller mediankommunen hvor der ikke er et landstal, vises som fjerde kurve. Kurverne viser alle år, vi har tal for.</p>
        <div class="filters">${[0, 1, 2].map(i => `<label for="sml${i}"><span><i style="display:inline-block;width:18px;height:3px;border-radius:2px;vertical-align:4px;margin-right:6px;background:${SERIE[i]}"></i>Kommune ${i + 1}</span><select id="sml${i}">${opt(state.sml[i])}</select></label>`).join('')}</div>
        ${tabel}
      </div></section>
      ${hopHTML(false)}
      ${KATEGORIER.map(c => {
        const ks = maalListe().filter(x => D.maal[x].kategori === c && D.maal[x].aar.length > 1 && !UDENKURVE.has(x)); if (!ks.length) return '';
        return `<section class="band" id="kat-${KATEGORIER.indexOf(c)}"><div class="wrap"><h2 style="font-size:28px">${c}</h2><div class="grid2">${ks.map(x => {
          const m = D.maal[x]; const s = serierFor(m); if (!SUM.has(x)) { const rf = ref(m); s.push({ navn: rf.navn, farve: SERIE[3], vals: rf.vals }); }
          return chartCard('s-' + x, m, m.navn, esc(m.beskrivelse || m.kilde), s, `linje:${x}:${[0, 1, 2].map(i => K[state.sml[i]] ? state.sml[i] : '').join('.')}:k`);
        }).join('')}</div></div></section>`;
      }).join('')}`;
    [0, 1, 2].forEach(i => $('#sml' + i).addEventListener('change', e => { state.sml[i] = e.target.value; state.sml = state.sml.slice(0, 3); store.set('sml', state.sml); sammenlign(); }));
    maalListe().forEach(x => {
      const fig = $('#s-' + x); if (!fig) return; const m = D.maal[x]; m.key = x;
      const s = serierFor(m); if (!SUM.has(x)) { const rf = ref(m); s.push({ navn: rf.navn, farve: SERIE[3], vals: rf.vals }); }
      linje(fig, { aar: m.aar, serier: s, m });
    });
  }

  function rangliste() {
    setView('rangliste');
    const regNiv = state.rangNiveau === 'regioner', koder = regNiv ? REGK : KODER, egenKode = regNiv ? state.region : state.kode;
    const liste = maalListe().filter(x => !regNiv || REGK.some(r => D.maal[x].v[r]));
    if (!liste.includes(state.rangMaal)) state.rangMaal = liste.includes('bef') ? 'bef' : liste[0];
    const m = D.maal[state.rangMaal]; m.key = state.rangMaal;
    const aarListe = m.aar.filter(a => vaerdier(m, a, koder).length >= (regNiv ? REGK.length : 80));
    const aar = state.rangAar && aarListe.includes(state.rangAar) ? state.rangAar : sidsteAar(m, koder);
    const vs = vaerdier(m, aar, koder).sort((a, b) => b[1] - a[1]);
    const lo = Math.min(0, ...vs.map(x => x[1])), hi = Math.max(0, ...vs.map(x => x[1]));
    const med = regNiv ? refVal(m, aar, REGK) : median(vs.map(x => x[1]));
    const top = vs[0], bund = vs[vs.length - 1];
    const forhold = top[1] > 0 && bund[1] > 0 && !pctEnhed(m) ? ` – ${nf(1).format(top[1] / bund[1])} gange så meget som ${esc(K[bund[0]].navn)}` : `, ${esc(K[bund[0]].navn)} lavest med ${esc(fmt(bund[1], m))}`;
    const egen = rang(m, egenKode, aar);
    main.innerHTML = `<section class="band"><div class="wrap">
      <h2>${esc(K[top[0]].navn)} ligger øverst på ${esc(m.navn.toLowerCase())} med ${esc(fmt(top[1], m))}${forhold}</h2>
      <div class="filters">
        <div class="chips" role="group" aria-label="Vis">${[['kommuner', 'Kommuner'], ['regioner', 'Regioner']].map(([v, t]) => `<button type="button" data-niv="${v}" aria-pressed="${state.rangNiveau === v || (v === 'kommuner' && !regNiv)}">${t}</button>`).join('')}</div>
        <label for="rmaal">Mål<select id="rmaal">${KATEGORIER.map(c => `<optgroup label="${c}">${liste.filter(k => D.maal[k].kategori === c).map(k => `<option value="${k}" ${k === state.rangMaal ? 'selected' : ''}>${esc(D.maal[k].navn)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label for="raar">År<select id="raar">${aarListe.slice().reverse().map(a => `<option ${a === aar ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        ${ibTxt(state.rangMaal)}
        ${dlTxt('rang', 'ranglisten')}
      </div>
      <p class="muted small">${esc(m.beskrivelse || '')} Kilde: ${esc(m.kilde)}. ${regNiv ? `Stregen viser ${m.v['000'] ? 'hele landet' : 'medianregionen'} (${esc(fmt(med, m))}).` : `Medianen er ${esc(fmt(med, m))} (den mørke streg).`}${egen ? ` ${esc(K[egenKode].navn)} er nr. ${egen[0]} af ${egen[1]} og er fremhævet.` : ''}</p>
      <div class="rows">${vs.map((x, i) => rowHTML(m, x[0], x[1], i + 1, lo, hi, med, x[0] === egenKode)).join('')}</div>
    </div></section>`;
    $('#rmaal').addEventListener('change', e => { state.rangMaal = e.target.value; state.rangAar = null; store.set('rangMaal', state.rangMaal); rangliste(); });
    $('#raar').addEventListener('change', e => { state.rangAar = +e.target.value; rangliste(); });
    document.querySelectorAll('[data-niv]').forEach(b => b.addEventListener('click', () => {
      state.rangNiveau = b.dataset.niv; state.rangAar = null; store.set('rangNiveau', state.rangNiveau); rangliste();
    }));
  }

  function budget() {
    setView('budget');
    const alle = KODER.filter(k => D.budget2027[k]).map(k => ({ k, b: D.budget2027[k], t: skatType(D.budget2027[k]) }));
    const n = t => alle.filter(x => x.t === t).length;
    const klima = alle.filter(x => x.b.klima && !/^ikke nævnt/i.test(x.b.klima)).length;
    main.innerHTML = `<section class="band"><div class="wrap">
      <h2>${n('hæves')} kommuner hæver skatten i 2027, ${n('uændret')} holder den i ro</h2>
      <p class="muted">Vi har analyseret budgetaftalerne for ${alle.length} af 98 kommuner. ${n('ikke nævnt')} aftaler nævner ikke skatten, og ${klima} omtaler klima. Analyserne bygger på aftaleteksterne, og hvor de manglede, på kommunens egen nyhed; kvaliteten står på hvert kort.</p>
      <div class="filters">
        <label for="bq">Søg<input type="search" id="bq" placeholder="Kommune, parti eller emne" value="${esc(state.budgetQ)}"></label>
        <div class="chips" role="group" aria-label="Filter">${[['alle', 'Alle'], ['hæves', 'Skatten hæves'], ['uændret', 'Skatten uændret'], ['klima', 'Nævner klima']].map(([v, t]) => `<button data-f="${v}" aria-pressed="${state.budgetF === v}">${t}</button>`).join('')}</div>
        ${ibTxt('_budget', 'Sådan er aftalerne læst')}
      </div>
      <div class="cards" id="bcards"></div></div></section>`;
    const tegn = () => {
      const q = state.budgetQ.trim().toLowerCase();
      const vis = alle.filter(x => (state.budgetF === 'alle' || x.t === state.budgetF || (state.budgetF === 'klima' && x.b.klima && !/^ikke nævnt/i.test(x.b.klima))) &&
        (!q || (K[x.k].navn + ' ' + JSON.stringify({ ...x.b, links: 0, aftaleFil: 0, aftaleSide: 0 })).toLowerCase().includes(q))).sort((a, b) => K[a.k].navn.localeCompare(K[b.k].navn, 'da'));
      $('#bcards').innerHTML = vis.length ? vis.map(({ k, b, t }) => `<div class="card"><div class="bhoved"><h3><a href="#kommune-${k}">${esc(K[k].navn)}</a></h3>${aftaleLink(b, K[k].navn)}</div>
        <p><span class="tag red">Skat: ${esc(t)}</span>${(b.partier || []).slice(0, 4).map(p => `<span class="tag">${esc(p)}</span>`).join('')}</p>
        <p class="small">${esc(b.resume)}</p><h4 class="small" style="margin:6px 0 0">Prioriteter</h4>${listeHTML(b.prioriteter, 3)}
        <h4 class="small" style="margin:6px 0 0">Besparelser</h4>${listeHTML(b.besparelser, 2)}<p class="small muted">${esc(b.kvalitet || '')}</p></div>`).join('')
        : '<p class="empty">Ingen aftaler matcher søgningen.</p>';
    };
    $('#bq').addEventListener('input', e => { state.budgetQ = e.target.value; tegn(); });
    document.querySelectorAll('.chips button').forEach(b => b.addEventListener('click', () => {
      state.budgetF = b.dataset.f; document.querySelectorAll('.chips button').forEach(x => x.setAttribute('aria-pressed', x === b)); tegn();
    }));
    tegn();
  }

  /* ---------- one pager: et notat om én kommune, bygget af afkrydsede punkter ---------- */
  const OP_STD = [
    { id: 'drift', afsnit: 'finans', navn: 'Nettodriftsudgifter', maal: ['driftpr'] },
    { id: 'gaeld', afsnit: 'finans', navn: 'Langfristet gæld', maal: ['ng_gaeld'] },
    { id: 'service', afsnit: 'finans', navn: 'Serviceudgifter', maal: ['ng_service'] },
    { id: 'anlaeg', afsnit: 'finans', navn: 'Anlægsudgifter', maal: ['anlaegpr'] },
    { id: 'indtaegt', afsnit: 'finans', navn: 'Skattegrundlag og udligning', maal: ['skatpr', 'udligpr'] },
    { id: 'skat', afsnit: 'finans', navn: 'Skatteprocent og grundskyld', maal: ['skattepct', 'grundskyld'] },
    { id: 'befolkning', afsnit: 'baggrund', navn: 'Befolkning og befolkningsudvikling', maal: ['bef', 'vaekst'] },
    { id: 'fremskrivning', afsnit: 'baggrund', navn: 'Forventet befolkningsudvikling', maal: ['frem_vaekst'] },
    { id: 'alder', afsnit: 'baggrund', navn: 'Alderssammensætning', maal: ['andel65', 'galder'] },
    { id: 'indkomst', afsnit: 'baggrund', navn: 'Erhvervsindkomst', maal: ['erhvervsindk'] },
    { id: 'dispindk', afsnit: 'baggrund', navn: 'Disponibel indkomst', maal: ['dispindk'] },
    { id: 'beskaeftigelse', afsnit: 'baggrund', navn: 'Beskæftigelse og ledighed', maal: ['beskfrek', 'ledighed'] },
    { id: 'forsorg', afsnit: 'baggrund', navn: 'Offentlig forsørgelse', maal: ['offforsorg', 'foertidspension'] },
    { id: 'uddannelse', afsnit: 'baggrund', navn: 'Uddannelse', maal: ['videregaaende'] }
  ];
  const OP_STD_START = ['drift', 'befolkning', 'indkomst', 'beskaeftigelse', 'uddannelse'];
  // tekstbyggere til notatet
  // Danmarks Statistiks kommunegrupper (dst.dk/da/Statistik/dokumentation/nomenklaturer/kommunegrupper)
  const OP_KOMMUNEGRUPPE = { '101': 'hovedstadskommune', '147': 'hovedstadskommune', '151': 'hovedstadskommune', '153': 'hovedstadskommune', '155': 'hovedstadskommune', '157': 'hovedstadskommune', '159': 'hovedstadskommune', '161': 'hovedstadskommune', '163': 'hovedstadskommune', '165': 'hovedstadskommune', '167': 'hovedstadskommune', '169': 'hovedstadskommune', '173': 'hovedstadskommune', '175': 'hovedstadskommune', '183': 'hovedstadskommune', '185': 'hovedstadskommune', '187': 'hovedstadskommune', '190': 'hovedstadskommune', '201': 'hovedstadskommune', '223': 'hovedstadskommune', '230': 'hovedstadskommune', '240': 'hovedstadskommune', '253': 'hovedstadskommune', '269': 'hovedstadskommune', '461': 'storbykommune', '751': 'storbykommune', '851': 'storbykommune', '217': 'provinsbykommune', '219': 'provinsbykommune', '259': 'provinsbykommune', '265': 'provinsbykommune', '330': 'provinsbykommune', '370': 'provinsbykommune', '561': 'provinsbykommune', '607': 'provinsbykommune', '615': 'provinsbykommune', '621': 'provinsbykommune', '630': 'provinsbykommune', '657': 'provinsbykommune', '661': 'provinsbykommune', '730': 'provinsbykommune', '740': 'provinsbykommune', '791': 'provinsbykommune', '210': 'oplandskommune', '250': 'oplandskommune', '260': 'oplandskommune', '270': 'oplandskommune', '316': 'oplandskommune', '320': 'oplandskommune', '329': 'oplandskommune', '336': 'oplandskommune', '340': 'oplandskommune', '350': 'oplandskommune', '410': 'oplandskommune', '420': 'oplandskommune', '430': 'oplandskommune', '440': 'oplandskommune', '450': 'oplandskommune', '480': 'oplandskommune', '575': 'oplandskommune', '706': 'oplandskommune', '710': 'oplandskommune', '727': 'oplandskommune', '746': 'oplandskommune', '756': 'oplandskommune', '766': 'oplandskommune', '840': 'oplandskommune', '306': 'landkommune', '326': 'landkommune', '360': 'landkommune', '376': 'landkommune', '390': 'landkommune', '400': 'landkommune', '479': 'landkommune', '482': 'landkommune', '492': 'landkommune', '510': 'landkommune', '530': 'landkommune', '540': 'landkommune', '550': 'landkommune', '563': 'landkommune', '573': 'landkommune', '580': 'landkommune', '665': 'landkommune', '671': 'landkommune', '707': 'landkommune', '741': 'landkommune', '760': 'landkommune', '773': 'landkommune', '779': 'landkommune', '787': 'landkommune', '810': 'landkommune', '813': 'landkommune', '820': 'landkommune', '825': 'landkommune', '846': 'landkommune', '849': 'landkommune', '860': 'landkommune' };
  const OP_SAERNAVN = { '101': 'Københavns Kommune', '400': 'Bornholms Regionskommune' };
  const opFuldtNavn = k => erRegion(k) ? K[k].navn : OP_SAERNAVN[k] || K[k].navn + ' Kommune';
  const opStort = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  const opListe = xs => xs.length < 2 ? (xs[0] || '') : xs.slice(0, -1).join(', ') + ' og ' + xs[xs.length - 1];
  const opPunktTekst = t => { t = t.trim().replace(/\.$/, ''); if (/^[A-ZÆØÅ][a-zæøå]/.test(t)) t = t[0].toLowerCase() + t.slice(1); const i = t.indexOf(': '); if (i < 0) return t; const a = t.slice(0, i), r = t.slice(i + 2); return /^\d/.test(r) ? `${a} på ${r}` : r.includes('(') ? `${a}, ${r}` : `${a} (${r})`; };
  const opNavn = m => { let n = m.navn.replace(/, (\d+-\d+ år)/, ' ($1)'); if (/^[A-ZÆØÅ][a-zæøå]/.test(n)) n = n[0].toLowerCase() + n.slice(1); return n.replace(/^andel /, 'andelen '); };
  function opUdvikling(m, kode, aar) {
    const c = aendring(m, kode, aar); if (!c || !isFinite(c.d)) return '';
    if (Math.abs(c.d) < 0.05) return `, uændret siden ${c.fra}`;
    const tal = c.pp ? `${nf(m.decimaler || 1).format(Math.abs(c.d))}${pctEnhed(m) ? ' procentpoint' : ''}` : `${nf(1).format(Math.abs(c.d))} pct.`;
    return `, ${c.d > 0 ? 'en stigning' : 'et fald'} på ${tal} siden ${c.fra}`;
  }
  // Bindeord, så sætningerne i et afsnit hænger sammen: første sætning står alene, de midterste skifter mellem
  // "Derudover"/"Desuden"/"Samtidig", og den sidste i et afsnit med mindst tre sætninger indledes med "Endelig".
  function opBind(i, n) {
    if (i === 0) return '';
    if (n >= 3 && i === n - 1) return 'Endelig';
    return ['Derudover', 'Desuden', 'Samtidig'][(i - 1) % 3];
  }
  function opSaetning(m, x, kode, basis, ctx = { i: 0, n: 1, forrigeAar: null }) {
    const [aar, v] = seneste(m, kode); if (aar == null) return '';
    const bind = opBind(ctx.i, ctx.n);
    if (x === 'bef' && ctx.i > 0) return `${erRegion(kode) ? 'Regionen' : 'Kommunen'} havde ${esc(fmt(v, m))} indbyggere 1. januar ${aar}${esc(opUdvikling(m, kode, aar))}.`;
    const rt = '';  // placeringen blandt alle kommuner står ikke i notatet
    if (x === 'bef') return `${esc(opFuldtNavn(kode))} havde ${esc(fmt(v, m))} indbyggere 1. januar ${aar}${rt}${esc(opUdvikling(m, kode, aar))}.`;
    const bs = SUM.has(x) ? null : opBasis(m, kode, aar, basis), mod = bs && bs.v != null ? ` mod ${esc(fmt(bs.v, m))} ${esc(bs.tekst)}` : '';
    if (x === 'frem_vaekst') return `${bind ? bind + ' forventer' : 'Danmarks Statistik forventer'}${bind ? ' Danmarks Statistik' : ''}, at befolkningen ændrer sig med ${esc(fmt(v, m))} frem mod ${aar}${mod}${rt}.`;
    const tid = ctx.forrigeAar === aar ? 'samme år' : `i ${aar}`;
    if (!bind) return `${opStort(tid)} var ${esc(opNavn(m))} ${esc(fmt(v, m))}${mod}${rt}${esc(opUdvikling(m, kode, aar))}.`;
    return `${bind} var ${esc(opNavn(m))} ${tid} ${esc(fmt(v, m))}${mod}${rt}${esc(opUdvikling(m, kode, aar))}.`;
  }

  const OP_UDEN = new Set([...SUM, 'budgetdriftpr']);  // størrelser og dubletter giver ikke mening som "skiller sig ud"
  const OP_BASIS = { median: 'mediankommunen', land: 'hele landet', region: 'regionen' };
  const OP_ANTAL = 10;  // antal opmærksomhedspunkter, man kan vælge imellem
  const OP_PRINTFAKTOR = 0.74;  // skærm til udskrift, justeret efter test af udskrift

  function deltaTekst(m, kode, aar) {
    const c = aendring(m, kode, aar); if (!c || !isFinite(c.d)) return '';
    const sign = c.d > 0 ? '+' : c.d < 0 ? '−' : '±';
    const t = c.pp ? `${sign}${nf(m.decimaler || 1).format(Math.abs(c.d))}${pctEnhed(m) ? ' point' : ''}` : `${sign}${nf(1).format(Math.abs(c.d))} %`;
    return `${t} siden ${c.fra}`;
  }
  function opBasis(m, kode, aar, basis) {
    const reg = erRegion(kode);
    if (basis === 'region' && !reg && K[kode].regkode) {
      const v = val(m, K[kode].regkode, aar);
      if (v != null) return { v, tekst: `i ${K[K[kode].regkode].navn}` };
    }
    if (basis !== 'median') { const v = val(m, '000', aar); if (v != null) return { v, tekst: 'i hele landet' }; }
    return { v: median(vaerdier(m, aar, reg ? REGK : KODER).map(x => x[1])), tekst: reg ? 'i medianregionen' : 'i mediankommunen' };
  }
  function opRang(m, kode, aar) {
    const r = rang(m, kode, aar); if (!r) return '';
    const [n, N] = r;
    if (n === 1) return `højest af alle ${N}`;
    if (n === N) return `lavest af alle ${N}`;
    return n <= N / 2 ? `nr. ${n} af ${N} fra toppen` : `nr. ${N - n + 1} af ${N} fra bunden`;
  }
  // de mål, hvor området ligger længst fra sammenligningsgrundlaget. Afstanden måles i placering blandt de 98 kommuner
  // (hvor stor en andel af kommunerne ligger mellem området og grundlaget), så skæve fordelinger som befolkningstæthed
  // ikke fylder for meget. Ved lige afstand vinder det mål, hvor forskellen er størst i forhold til spredningen.
  function opPunkter(kode, basis) {
    const ud = [];
    for (const x of maalListe()) {
      if (OP_UDEN.has(x)) continue;
      const m = D.maal[x]; const [aar, v] = seneste(m, kode); if (aar == null) continue;
      const vs = vaerdier(m, aar).map(y => y[1]); if (vs.length < 50) continue;
      const med = median(vs), spred = median(vs.map(y => Math.abs(y - med))) * 1.4826; if (!spred) continue;
      const b = opBasis(m, kode, aar, basis); if (b.v == null) continue;
      const F = t => (vs.filter(y => y < t).length + vs.filter(y => y === t).length / 2) / vs.length;
      ud.push({ key: x, m, aar, v, b, z: (v - b.v) / spred, afst: Math.abs(F(v) - F(b.v)) });
    }
    return ud.filter(p => p.z).sort((a, b) => b.afst - a.afst || Math.abs(b.z) - Math.abs(a.z));
  }
  function opBudgetPunkter(b) {
    if (!b) return [];
    const p = [];
    if (b.resume) p.push({ id: 'resume', gruppe: 'Overblik', tekst: b.resume, start: false });
    if ((b.partier || []).length) p.push({ id: 'partier', gruppe: 'Overblik', tekst: `Aftalen er indgået af ${b.partier.join(', ').replace(/, ([^,]*)$/, ' og $1')}.`, start: false });
    (b.prioriteter || []).forEach((t, i) => p.push({ id: 'p' + i, gruppe: 'Prioriteter', tekst: t, start: i < 2 }));
    (b.besparelser || []).forEach((t, i) => p.push({ id: 's' + i, gruppe: 'Besparelser', tekst: t, start: i < 1 }));
    (b.finansiering || []).forEach((t, i) => p.push({ id: 'f' + i, gruppe: 'Finansiering', tekst: t, start: false }));
    if (b.skat) p.push({ id: 'skat', gruppe: 'Skat og klima', tekst: 'Skat: ' + b.skat, start: !/^ikke nævnt/i.test(b.skat) });
    if (b.klima && !/^ikke nævnt/i.test(b.klima)) p.push({ id: 'klima', gruppe: 'Skat og klima', tekst: 'Klima: ' + b.klima, start: false });
    return p;
  }

  function opState(kode) {
    const op = state.op || (state.op = { kode: null, std: new Set(store.get('opStd4', OP_STD_START)), basis: store.get('opBasis', 'land'), kat: 'alle' });
    if (erRegion(kode) && op.basis === 'region') op.basis = 'land';
    if (op.kode !== kode) {
      op.kode = kode; op.punkter = opPunkter(kode, op.basis); op.budget = erRegion(kode) ? [] : opBudgetPunkter(D.budget2027[kode]);
      op.opm = new Set(op.punkter.slice(0, 2).map(p => p.key)); op.bud = new Set(op.budget.filter(p => p.start).map(p => p.id)); op.figs = [null, 'ingen']; op.fig0Ingen = false; op.figs1Auto = false;
    }
    return op;
  }

  function onepager() {
    setView('onepager');
    const kode = state.opKode && K[state.opKode] ? state.opKode : state.kode;
    const op = opState(kode), reg = erRegion(kode), navn = K[kode].navn;
    if (op.kat !== 'alle' && !op.punkter.some(p => p.m.kategori === op.kat)) op.kat = 'alle';
    const opVis = op.punkter.filter(p => op.kat === 'alle' || p.m.kategori === op.kat).slice(0, OP_ANTAL);
    const opSkjult = [...op.opm].filter(x => !opVis.some(p => p.key === x)).length;
    if ($('#vaelg')) $('#vaelg').value = kode;
    const ck = (navnAttr, v, on, label, small) => `<label class="ck"><input type="checkbox" name="${navnAttr}" value="${esc(v)}" ${on ? 'checked' : ''}><span>${label}</span>${small ? `<small>${small}</small>` : ''}</label>`;
    const grupper = [...new Set(op.budget.map(p => p.gruppe))];
    main.innerHTML = `<section class="band"><div class="wrap">
      <h2 class="op-titel">One pager: ${esc(navn)}</h2>
      <p class="muted op-intro">Vælg, hvad notatet skal indeholde. Notatet til højre bygges med det samme ud fra dine valg. Skift kommune i feltet "Vælg område" øverst.</p>
      <div class="op">
        <form class="opvalg" id="opvalg" aria-label="Indhold i notatet" onsubmit="return false">
          <fieldset><legend>1. Budgetaftale 2027</legend>
            ${op.budget.length ? `<p class="hj">Punkter fra kommunens budgetaftale for ${esc(D.budget2027[kode].budgetaar || '2027')}.</p>${grupper.map(gr => `<h4>${esc(gr)}</h4>${op.budget.filter(p => p.gruppe === gr).map(p => ck('bud', p.id, op.bud.has(p.id), esc(p.tekst))).join('')}`).join('')}`
              : `<p class="hj">${reg ? 'Regionerne har ikke budgetaftaler i Kommuneblik. Vælg en kommune for at få budgetaftalen med.' : 'Vi har endnu ingen analyse af kommunens budgetaftale for 2027.'}</p>`}
          </fieldset>
          <fieldset><legend>2. Finansiel situation</legend>
            <p class="hj">Nøgletal om økonomien. Der sammenlignes med det grundlag, der er valgt under opmærksomhedspunkter.</p>
            ${OP_STD.filter(g => g.afsnit === 'finans' && g.maal.some(x => D.maal[x])).map(g => ck('std', g.id, op.std.has(g.id), esc(g.navn), esc(g.maal.filter(x => D.maal[x]).map(x => D.maal[x].navn).join(' · ')))).join('')}
          </fieldset>
          <fieldset><legend>3. Baggrundsinformation</legend>
            <p class="hj">Faste nøgletal om ${reg ? 'regionen' : 'kommunen'}.</p>
            ${OP_STD.filter(g => g.afsnit === 'baggrund' && g.maal.some(x => D.maal[x])).map(g => ck('std', g.id, op.std.has(g.id), esc(g.navn), esc(g.maal.filter(x => D.maal[x]).map(x => D.maal[x].navn).join(' · ')))).join('')}
          </fieldset>
          <fieldset><legend>4. Opmærksomhedspunkter</legend>
            <p class="hj">De ${opVis.length} mål${op.kat === 'alle' ? '' : ' inden for ' + esc(op.kat.toLowerCase())}, hvor ${esc(navn)} ligger længst fra sammenligningsgrundlaget, set i forhold til hvor meget kommunerne normalt spreder sig.</p>
            <label class="opbasis" for="opkat">Kategori<select id="opkat">${['alle', ...KATEGORIER.filter(c => op.punkter.some(p => p.m.kategori === c))].map(c => `<option value="${c}" ${op.kat === c ? 'selected' : ''}>${c === 'alle' ? 'Alle' : esc(c)}</option>`).join('')}</select></label>
            <label class="opbasis" for="opbasis">Sammenlign med<select id="opbasis">${Object.entries(OP_BASIS).filter(([k]) => !(reg && k === 'region')).map(([k, t]) => `<option value="${k}" ${op.basis === k ? 'selected' : ''}>${reg && k === 'median' ? 'medianregionen' : t}</option>`).join('')}</select></label>
            ${opVis.map(p => ck('opm', p.key, op.opm.has(p.key), `${esc(p.m.navn)} <span class="tag ${p.z > 0 ? 'hoej' : 'lav'}">${p.z > 0 ? 'højt' : 'lavt'}</span>`, `${esc(fmt(p.v, p.m))} mod ${esc(fmt(p.b.v, p.m))} ${esc(p.b.tekst)} · ${p.aar}`)).join('') || '<p class="muted small">Ingen mål at vælge imellem.</p>'}
            ${opSkjult ? `<p class="muted small">${opSkjult} valgt${opSkjult > 1 ? 'e' : ''} punkt${opSkjult > 1 ? 'er' : ''} fra andre kategorier er stadig med i notatet.</p>` : ''}
          </fieldset>
          <fieldset><legend>Figurer</legend>
            <p class="hj">Vælg op til to figurer blandt de valgte punkter i afsnit 2, 3 og 4. Teksten henviser automatisk til figuren efter pointen ("jf. figur 1"). To figurer står ved siden af hinanden.</p>
            <label class="opbasis" for="opfig0">Figur 1<select id="opfig0" data-i="0"></select></label>
            <label class="opbasis" for="opfig1">Figur 2<select id="opfig1" data-i="1"></select></label>
          </fieldset>
          <div class="opknap"><button type="button" id="opprint">Udskriv eller gem som PDF</button><button type="button" id="opword">Hent som Word</button><button type="button" id="opkopi">Kopiér teksten</button></div>
          <p class="small muted">Klik i notatet for at rette teksten. Rettelserne gemmes i din browser.</p>
          <div id="opred" class="opred" hidden><p class="small" id="opredtxt"></p><button type="button" id="opgendan">Gendan automatisk tekst</button></div>
        </form>
        <div class="opside"><p class="small muted" id="opstatus" aria-live="polite"></p><article class="notat" id="notat" aria-label="Notat om ${esc(navn)}"></article></div>
      </div></div></section>`;
    const form = $('#opvalg');
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'std') { t.checked ? op.std.add(t.value) : op.std.delete(t.value); store.set('opStd4', [...op.std]); }
      else if (t.name === 'opm') t.checked ? op.opm.add(t.value) : op.opm.delete(t.value);
      else if (t.name === 'bud') t.checked ? op.bud.add(t.value) : op.bud.delete(t.value);
      else if (t.id === 'opkat') { op.kat = t.value; onepager(); return; }
      else if (t.id === 'opbasis') { op.basis = t.value; store.set('opBasis', op.basis); op.kode = null; opState(kode); onepager(); return; }
      else if (t.dataset.i) { op.figs[+t.dataset.i] = t.value; if (t.dataset.i === '1') op.figs1Auto = t.value !== 'ingen'; else op.fig0Ingen = t.value === 'ingen'; }
      tegnNotat(kode);
    });
    $('#opprint').addEventListener('click', () => window.print());
    $('#opword').addEventListener('click', async e => {
      const b = e.currentTarget, t = b.textContent; b.disabled = true; b.textContent = 'Laver Word-fil …';
      try {
        const blob = await window.KBWord.lavDocx($('#notat'), `Fakta om ${opFuldtNavn(kode)}`);
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `Notat - Fakta om ${opFuldtNavn(kode)}`.replace(/[æøåÆØÅ–—]/g, c => OMSKRIV[c]).normalize('NFKD').replace(/[^\x20-\x7e]/g, '') + '.docx'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000); b.textContent = t;
      } catch (err) { console.error(err); b.textContent = 'Kunne ikke lave Word-filen'; setTimeout(() => { b.textContent = t; }, 3000); }
      b.disabled = false;
    });
    const notat = $('#notat');
    notat.addEventListener('input', e => {
      const el = e.target.closest('[data-afs]'); if (!el) return;
      const r = opRed(kode);
      if (el.innerText.trim()) r[el.dataset.afs] = el.innerHTML; else r[el.dataset.afs] = '';
      store.set('opRed-' + kode, r); el.classList.add('rettet'); opRedStatus(kode);
    });
    notat.addEventListener('paste', e => {  // indsæt som ren tekst, så notatets skrift bevares
      if (!e.target.closest('[data-afs]')) return;
      e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
    });
    $('#opgendan').addEventListener('click', () => { store.set('opRed-' + kode, {}); tegnNotat(kode); });
    $('#opkopi').addEventListener('click', async e => {
      const b = e.currentTarget, kopi = $('#notat').cloneNode(true);
      kopi.querySelectorAll('figure').forEach(f => f.remove());
      const html = kopi.innerHTML, tekst = kopi.innerText;
      try {
        if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([tekst], { type: 'text/plain' }) })]);
        else await navigator.clipboard.writeText(tekst);
        b.textContent = 'Kopieret';
      } catch (err) { b.textContent = 'Kunne ikke kopiere'; }
      setTimeout(() => { b.textContent = 'Kopiér teksten'; }, 2000);
    });
    tegnNotat(kode);
  }

  const OP_MDR = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
  const opDatoLang = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${OP_MDR[m - 1]} ${y}`; };
  function opFigurValg(op, kode) {
    // Kun pointer, der står i notatet (afsnit 2, 3 og 4), kan blive til figurer, så hver figur altid hører til en pointe i teksten.
    // Et mål hører til det første afsnit, det står i; dér kommer "jf. figur".
    const opm = op.punkter.filter(p => op.opm.has(p.key)).map(p => p.key).filter(x => !UDENKURVE.has(x));
    const std = a => OP_STD.filter(g => g.afsnit === a && op.std.has(g.id)).flatMap(g => g.maal).filter(x => D.maal[x] && !UDENKURVE.has(x));
    const set = new Set(), afs = [['2. Finansiel situation', std('finans')], ['3. Baggrundsinformation', std('baggrund')], ['4. Opmærksomhedspunkter', opm]]
      .map(([t, ks]) => [t, ks.filter(x => !set.has(x) && set.add(x))]);
    const alle = [...set];
    const valg = [['ingen', alle.length ? 'Ingen figur' : 'Vælg et punkt i afsnit 2, 3 eller 4 først', '']];
    afs.forEach(([t, ks]) => ks.forEach(x => {
      valg.push(['kort:' + x, `Kort: ${D.maal[x].navn}`, t]);
      if (D.maal[x].aar.length > 1) valg.push(['lin:' + x, `Udvikling: ${D.maal[x].navn}, ${K[kode].navn} og ${D.maal[x].v['000'] ? 'hele landet' : 'medianen'}`, t]);
    }));
    const gyldig = new Set(valg.map(v => v[0]));
    if (!op.figs) op.figs = [null, 'ingen'];
    // En figur, hvis pointe er fravalgt, skifter til næste valgte pointe uden figur (eller ingen figur).
    const fri = () => [...opm, ...alle].find(x => !op.figs.some(f => f && f.split(':')[1] === x));
    if (!op.figs[0] || !gyldig.has(op.figs[0]) || (op.figs[0] === 'ingen' && !op.fig0Ingen)) { op.figs[0] = 'ingen'; const x = fri(); op.figs[0] = x ? 'kort:' + x : 'ingen'; }
    if (!gyldig.has(op.figs[1])) { op.figs[1] = 'ingen'; const x = op.figs1Auto && fri(); op.figs[1] = x ? 'kort:' + x : 'ingen'; }
    // Figur 2 uden figur 1 rykker op, så nummereringen følger rækkefølgen.
    if (op.figs[0] === 'ingen' && op.figs[1] !== 'ingen') { op.figs = [op.figs[1], 'ingen']; op.figs1Auto = false; op.fig0Ingen = false; }
    return valg;
  }

  function opFigur(spec, kode, nr) {
    const [t, key] = spec.split(':'); const m = D.maal[key]; if (!m) return '';
    const anm = (m.beskrivelse || '').trim();
    const kilde = `${anm ? `<p class="fkilde fanm">Anm: ${esc(anm.replace(/\.?$/, '.'))}</p>` : ''}<p class="fkilde">Kilde: ${esc(m.kilde)}.</p>`;
    if (t === 'kort') {
      const aar = sidsteAar(m), kl = klasser(m, aar);
      const leg = kl.legend.map(([c, tx]) => `<span><i style="background:var(--${c.replace(/^c/, 'q')})"></i>${esc(tx)}</span>`).join('') + '<span><i class="na"></i>Ingen tal</span>';
      return `<figure class="opfig kortfig"><figcaption><b>Figur${nr ? ' ' + nr : ''}.</b> ${esc(m.navn)} i alle kommuner, ${aar}.</figcaption>
        <div class="mapbox opkort">${kortSVG(k => kl.klasse(val(m, k, aar)), { sel: kode, label: `${m.navn} ${aar} pr. kommune` })}</div><div class="kortside"><div class="legend">${leg}</div></div>${kilde}</figure>`;
    }
    const rf = ref(m, erRegion(kode) ? REGK : KODER);
    const serier = [{ navn: K[kode].navn, farve: SERIE[0], vals: m.v[kode] || m.aar.map(() => null) }];
    if (!SUM.has(key)) serier.push({ navn: rf.navn, farve: SERIE[1], vals: rf.vals });
    const id = 'opfiglin' + (nr || 0);
    return { html: `<figure class="opfig"><figcaption><b>Figur${nr ? ' ' + nr : ''}.</b> ${esc(m.navn)}, ${m.aar[0]}–${m.aar[m.aar.length - 1]}.</figcaption>${legendHTML(serier)}<div class="fig" id="${id}"></div>${kilde}</figure>`, m, serier, id };
  }

  // Afsnittene kan rettes direkte i notatet. Rettelserne gemmes i brugerens egen browser pr. kommune og afsnit
  // og bliver stående, når valgene ændres, indtil man vælger "Gendan automatisk tekst".
  const opRed = kode => store.get('opRed-' + kode, {});
  const OP_AFSNIT = { budget: 'budgetaftalen', finans: 'finansiel situation', baggrund: 'baggrundsinformation', opm: 'opmærksomhedspunkter' };
  function opAfsnit(kode, a, auto) {
    const r = opRed(kode)[a];
    if (r == null && !auto) return '';
    return `<p class="afs${r != null ? ' rettet' : ''}" data-afs="${a}" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true" aria-label="Afsnit om ${OP_AFSNIT[a]}, kan rettes" title="Klik for at rette teksten">${r != null ? r : auto}</p>`;
  }
  function opRedStatus(kode) {
    const n = Object.keys(opRed(kode)).length, el = $('#opred');
    if (!el) return;
    el.hidden = !n;
    $('#opredtxt').textContent = n ? `Du har rettet ${n === 1 ? 'ét afsnit' : n + ' afsnit'}. Rettede afsnit opdateres ikke, når du ændrer valgene.` : '';
  }

  function tegnNotat(kode) {
    const op = state.op, reg = erRegion(kode), b = reg ? null : D.budget2027[kode];
    const valg = opFigurValg(op, kode);
    [0, 1].forEach(i => {
      const grp = {};
      valg.forEach(([v, t, g]) => { (grp[g] = grp[g] || []).push(`<option value="${v}" ${v === op.figs[i] ? 'selected' : ''}>${esc(t)}</option>`); });
      $('#opfig' + i).innerHTML = Object.entries(grp).map(([g, o]) => g ? `<optgroup label="${g}">${o.join('')}</optgroup>` : o.join('')).join('');
    });
    observers.forEach(o => o.disconnect()); observers = [];

    // Skabelonen: Notat, Fakta om [ ] Kommune og fire afsnit uden overskrifter i fast rækkefølge:
    // 1) prioriteringer fra budgetaftalen, 2) finansiel situation, 3) baggrundsinformation, 4) opmærksomhedspunkter med figurer.
    const fuldt = opFuldtNavn(kode);
    const brugt = new Set();
    const figSpecs = op.figs.filter(f => f && f !== 'ingen');
    const figNr = new Map();
    figSpecs.forEach((f, i) => { const k = f.split(':')[1]; figNr.set(k, [...(figNr.get(k) || []), i + 1]); });
    const jfBrugt = new Set();  // henvisningen står kun ved målets første forekomst
    const jf = key => figNr.has(key) && !jfBrugt.has(key) && jfBrugt.add(key) ? `, <i>jf. figur ${figNr.get(key).join(' og ')}</i>` : '';
    const figs = figSpecs.map((f, i) => { const x = opFigur(f, kode, i + 1); return typeof x === 'string' ? { html: x } : x; }).filter(f => f.html);
    const figHTML = figs.length > 1 ? `<div class="figpar">${figs.map(f => f.html).join('')}</div>` : figs.length ? figs[0].html : '';

    // 1) budgetaftalen som sammenhængende tekst
    const budP = op.budget.filter(p => op.bud.has(p.id)), hent = g => budP.filter(p => p.gruppe === g).map(p => opPunktTekst(p.tekst));
    let bud = '';
    if (b && budP.length) {
      const partier = op.bud.has('partier') && (b.partier || []).length ? ` mellem ${opListe(b.partier)}` : '';
      const dato = b.aftaleDato ? `den ${opDatoLang(b.aftaleDato)} ` : '';
      const s = [`${esc(fuldt)}s byråd har ${dato}indgået et budgetforlig for ${esc(b.budgetaar || '2027')}${esc(partier)}.`];
      if (op.bud.has('resume') && b.resume) s.push(esc(b.resume));
      const pr = hent('Prioriteter'), be = hent('Besparelser'), fi = hent('Finansiering');
      if (pr.length) s.push(`Budgettet indebærer prioriteringer af ${esc(opListe(pr))}.`);
      if (be.length || fi.length) s.push(`Til at finansiere ${pr.length ? 'prioriteringerne' : 'budgettet'} er der ${be.length ? `foretaget besparelser på ${esc(opListe(be))}` : ''}${be.length && fi.length ? ', og der er fundet finansiering via ' : fi.length ? 'fundet finansiering via ' : ''}${fi.length ? esc(opListe(fi)) : ''}.`);
      budP.filter(p => p.gruppe === 'Skat og klima').forEach(p => s.push(esc(opStort(p.tekst.replace(/^Skat: /, 'Om skatten: ').replace(/^Klima: /, 'Om klima: ')).replace(/\.?$/, '.'))));
      bud = s.join(' ');
    }
    // 2) og 3) standardinformationer som sætninger
    const saetninger = (afsnit, foran = 0) => {
      const ks = OP_STD.filter(g => g.afsnit === afsnit && op.std.has(g.id)).flatMap(g => g.maal.filter(x => D.maal[x] && seneste(D.maal[x], kode)[0] != null));
      let forrige = null;
      return ks.map((x, i) => {
        const t = opSaetning(D.maal[x], x, kode, op.basis, { i: i + foran, n: ks.length + foran, forrigeAar: x === 'bef' ? null : forrige });
        forrige = x === 'bef' || x === 'frem_vaekst' ? null : seneste(D.maal[x], kode)[0];
        if (t) brugt.add(D.maal[x].kilde); return t ? t.replace(/\.$/, jf(x) + '.') : '';
      }).filter(Boolean);
    };
    const fin = saetninger('finans').join(' ');
    const byland = !reg && OP_KOMMUNEGRUPPE[kode] && OP_STD.some(g => g.afsnit === 'baggrund' && op.std.has(g.id));
    let bag = saetninger('baggrund', byland ? 1 : 0);
    if (bag.length && byland) {
      const g = OP_KOMMUNEGRUPPE[kode];
      bag.unshift(`${esc(fuldt)} er en ${g}.`);
    }
    bag = bag.join(' ');
    const prik = t => t.replace(/\.\./g, '.');
    // 4) opmærksomhedspunkter
    const opmP = op.punkter.filter(p => op.opm.has(p.key)); let opmSkift = 0;
    const opm = opmP.map((p, i) => {
      brugt.add(p.m.kilde); const r = '', hl = p.z > 0 ? 'højt' : 'lavt';
      const tal = `med ${esc(fmt(p.v, p.m))} i ${p.aar} mod ${esc(fmt(p.b.v, p.m))} ${esc(p.b.tekst)}${r ? ` (${r})` : ''}${jf(p.key)}`;
      if (i === 0) return `${esc(fuldt)} skiller sig især ud ved, at ${esc(opNavn(p.m))} ligger ${hl} ${tal}.`;
      const bind = opBind(i, opmP.length), samme = (p.z > 0) === (opmP[i - 1].z > 0);
      return samme ? `${bind} ligger ${esc(opNavn(p.m))} også ${hl} ${tal}.` : `${opmSkift++ ? 'Omvendt' : 'Til gengæld'} ligger ${esc(opNavn(p.m))} ${hl} ${tal}.`;
    }).join(' ');

    const tomt = !bud && !fin && !bag && !opm && !figHTML;
    $('#notat').innerHTML = `
      <p class="ndok">Notat</p>
      <h1>Fakta om ${esc(fuldt)}</h1>
      ${tomt ? '<p class="muted">Vælg mindst ét punkt til venstre for at bygge notatet.</p>' : ''}
      ${[['budget', bud], ['finans', fin], ['baggrund', bag], ['opm', opm]].map(([a, t]) => opAfsnit(kode, a, t ? prik(t) : '')).join('')}
      ${figHTML}`;
    figs.forEach(f => { if (f.id && $('#' + f.id)) linje($('#' + f.id), { aar: f.m.aar, serier: f.serier, m: f.m, skaler: true }); });
    opRedStatus(kode);
    requestAnimationFrame(() => {
      const n = $('#notat'); if (!n) return;
      // skabelonens A4-side: margener 41 mm top, 25 mm bund og venstre, 50 mm højre giver et skriveområde på 135 x 231 mm
      const cs = getComputedStyle(n), px = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), py = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const sider = (n.scrollHeight - py) / ((n.clientWidth - px) * 231 / 135) * OP_PRINTFAKTOR;
      $('#opstatus').textContent = sider > 1.03 ? `Notatet fylder ca. ${nf(1).format(Math.max(1.1, sider))} sider. Fravælg nogle punkter, hvis det skal kunne være på én side.` : 'Notatet kan være på én side.';
    });
  }

  /* ---------- mediedækning: udtalelser fra relevante interessenter om kommunen ---------- */
  let MEDIER = null;
  const MED_TYPE = { politiker: 'Politiker', erhverv: 'Virksomhed', organisation: 'Organisation' };
  const MED_VAEGT = { 3: 1, 2: 0.7, 1: 0.45 };
  // Relevans = hvor tungt personen vejer i kommunen × hvor ny udtalelsen er (halveres for hvert år),
  // og halveret igen, hvis den er fra før seneste kommunalvalg.
  function medScore(u, idag, valg) {
    const dage = Math.max(0, (idag - new Date(u.dato)) / 864e5);
    return (MED_VAEGT[u.vaegt] || 0.45) * Math.pow(0.5, dage / 365) * (new Date(u.dato) < valg ? 0.5 : 1);
  }
  const medNiveau = s => s >= 0.75 ? ['høj', 'Høj relevans'] : s >= 0.45 ? ['mid', 'Middel relevans'] : ['lav', 'Lav relevans'];
  function medDato(u) {
    const d = new Date(u.dato);
    return u.datoCa ? 'ca. ' + d.toLocaleDateString('da-DK', { month: 'long', year: 'numeric' })
      : d.toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  async function medier() {
    setView('medier');
    if (!MEDIER) {
      main.innerHTML = '<div class="wrap band empty">Indlæser mediedækning …</div>';
      try { MEDIER = await fetch('data/medier.json').then(r => r.json()); }
      catch (e) { main.innerHTML = '<div class="wrap band empty">Mediedækningen kunne ikke indlæses.</div>'; return; }
      if (state.view !== 'medier') return;
    }
    const har = Object.keys(MEDIER.kommuner).filter(k => K[k]).sort((a, b) => K[a].navn.localeCompare(K[b].navn, 'da'));
    const kode = MEDIER.kommuner[state.kode] ? state.kode : (state.medKode && MEDIER.kommuner[state.medKode] ? state.medKode : har[0]);
    state.medKode = kode;
    const idag = new Date(MEDIER.opdateret), valg = new Date(MEDIER.kommunalvalg);
    const alle = MEDIER.kommuner[kode].map(u => ({ ...u, s: medScore(u, idag, valg) }));
    const mangler = !MEDIER.kommuner[state.kode] && !erRegion(state.kode) ? `<p class="note">Der er endnu ingen mediedækning for ${esc(K[state.kode].navn)}. Viser ${esc(K[kode].navn)} i stedet.</p>` : '';
    const nyeste = alle.reduce((m, u) => u.dato > m ? u.dato : m, '');
    main.innerHTML = `<section class="band medier"><div class="wrap">
      <h2>Hvad siger politikere, erhvervsliv og organisationer om ${esc(K[kode].navn)}?</h2>
      <p class="muted">${alle.length} udtalelser om kommunens økonomi, politik, konkrete initiativer og behov, sorteret efter relevans: hvor tungt personen eller organisationen vejer i kommunen, og hvor ny udtalelsen er. Nyeste er fra ${esc(medDato({ dato: nyeste }))}.</p>
      ${mangler}
      <div class="filters">
        <label for="medk">Kommune<select id="medk">${har.map(k => `<option value="${k}"${k === kode ? ' selected' : ''}>${esc(K[k].navn)}</option>`).join('')}</select></label>
        <div class="chips" role="group" aria-label="Hvem udtaler sig">${[['alle', 'Alle'], ...Object.entries(MED_TYPE)].map(([v, t]) => `<button data-mf="${v}" aria-pressed="${state.medF === v}">${t}</button>`).join('')}</div>
        <div class="chips" role="group" aria-label="Sortering">${[['relevans', 'Mest relevante'], ['nyeste', 'Nyeste']].map(([v, t]) => `<button data-ms="${v}" aria-pressed="${state.medS === v}">${t}</button>`).join('')}</div>
        ${ibTxt('_medier', 'Sådan er udtalelserne udvalgt')}
      </div>
      <ol class="mliste" id="mliste"></ol>
      <p class="small muted">${har.length < 98 ? `Mediedækning for ${har.length} af 98 kommuner indtil videre. ` : ''}Opdateret ${esc(medDato({ dato: MEDIER.opdateret }))}. Udtalelserne er sammenfattet i egne ord, og citaterne er gengivet fra kilden. Tjek altid originalen via linket.</p>
    </div></section>`;
    const tegn = () => {
      const vis = alle.filter(u => state.medF === 'alle' || u.type === state.medF)
        .sort((a, b) => state.medS === 'nyeste' ? b.dato.localeCompare(a.dato) : b.s - a.s);
      $('#mliste').innerHTML = vis.length ? vis.map(u => {
        const [nk, nt] = medNiveau(u.s);
        const foer = new Date(u.dato) < valg;
        return `<li class="mkort">
          <div class="mtop"><span class="mdato">${esc(medDato(u))}</span><span class="tag">${esc(MED_TYPE[u.type] || u.type)}</span><span class="tag rel-${nk}">${nt}</span>${foer ? '<span class="tag">Før kommunalvalget 2025</span>' : ''}</div>
          <h3>${esc(u.emne)}</h3>
          <p class="mhvem"><strong>${esc(u.navn)}</strong>${u.parti ? ` (${esc(u.parti)})` : ''}, ${esc(u.rolle)}</p>
          <p>${esc(u.resume)}</p>
          ${u.citat ? `<blockquote>»${esc(u.citat)}«</blockquote>` : ''}
          <p class="small muted">Kilde: <a href="${esc(u.url)}" target="_blank" rel="noopener">${esc(u.medie)}</a></p>
        </li>`;
      }).join('') : '<li class="empty">Ingen udtalelser af denne type endnu.</li>';
    };
    $('#medk').addEventListener('change', e => { state.medKode = e.target.value; state.kode = e.target.value; store.set('kode', state.kode); $('#vaelg').value = state.kode; medier(); });
    main.querySelectorAll('[data-mf]').forEach(b => b.addEventListener('click', () => {
      state.medF = b.dataset.mf; main.querySelectorAll('[data-mf]').forEach(x => x.setAttribute('aria-pressed', x === b)); tegn();
    }));
    main.querySelectorAll('[data-ms]').forEach(b => b.addEventListener('click', () => {
      state.medS = b.dataset.ms; main.querySelectorAll('[data-ms]').forEach(x => x.setAttribute('aria-pressed', x === b)); tegn();
    }));
    tegn();
  }

  function om() {
    setView('om');
    main.innerHTML = `<section class="band"><div class="wrap">
      <h2>Om data: ${Object.keys(D.maal).length} mål for 98 kommuner, opdateret ${esc(D.genereret)}</h2>
      <p>Tallene hentes automatisk fra Danmarks Statistiks Statistikbank hver mandag via et GitHub-job og samles til denne side med scriptet <code>scripts/byg_site_data.py</code>. Budgetaftalerne for 2027 er indsamlet fra kommunernes hjemmesider og uploads og analyseret tekst for tekst.</p>
      <p class="muted small">Beløb er i løbende priser. Pr. indbygger-tal bruger befolkningen 1. januar samme år. Landstal er summen for hele landet; hvor DST ikke giver et landstal, sammenlignes med mediankommunen.</p>
      <p class="muted small">Regionstallene kommer fra de samme tabeller. Hvor en tabel kun har kommunetal, er antal lagt sammen og andele vægtet sammen fra kommunerne; kolonnen Region viser, hvordan. Økonomital for en region gælder kommunerne i regionen, ikke regionsrådets egen økonomi.</p>
      <p class="muted small">Kortene går fra mørkegrøn for den mest positive gruppe til mørkerød for den mindst positive, fx høj erhvervsindkomst, lav ledighed eller høj befolkningstilvækst. For nogle mål er det en vurdering, hvad der er godt; retningen står under hvert kort.</p>
      <p class="small">Klik på <span class="ib" aria-hidden="true">i</span> ved et mål for at læse, hvad tallet dækker over, og hvordan det er opgjort.</p>
      <div class="scroll"><table><thead><tr><th>Mål</th><th>Emne</th><th>År</th><th>Kilde</th><th>Region</th><th>Definition</th></tr></thead><tbody>
      ${maalListe().map(x => { const m = D.maal[x]; return `<tr><td>${esc(m.navn)}${ib(x)}</td><td>${esc(m.kategori)}</td><td class="num">${m.aar[0]}–${m.aar[m.aar.length - 1]}</td><td>${esc(m.kilde)}</td><td>${{ dst: 'DST', sum: 'Lagt sammen', vaegt: 'Vægtet' }[m.region] || '–'}</td><td class="small">${esc(m.beskrivelse || '')}</td></tr>`; }).join('')}
      </tbody></table></div>
      <h3 style="margin-top:24px">Opdelte figurer</h3>
      <p class="small muted">Vises som stablede søjler eller linjer på kommune- og regionssiderne.</p>
      <div class="scroll"><table><thead><tr><th>Figur</th><th>Emne</th><th>År</th><th>Kilde</th><th>Dele</th></tr></thead><tbody>
      ${Object.entries(D.opdelinger).map(([x, o]) => `<tr><td>${esc(o.navn)}${ib(x)}</td><td>${esc(o.kategori)}</td><td class="num">${o.aar[0]}–${o.aar[o.aar.length - 1]}</td><td>${esc(o.kilde)}</td><td class="small">${esc(o.dele.join(', '))}</td></tr>`).join('')}
      </tbody></table></div>
      <h3 style="margin-top:24px">Hvad er nyt</h3>
      <ul><li>Mediedækning (testudgave for København, Aarhus, Odense og Læsø): udtalelser fra borgmestre, ministre, virksomheder og organisationer om kommunens økonomi, politik og behov, sorteret efter relevans og aktualitet.</li><li>Kortene er farvet fra mørkegrøn (mest positive) til mørkerød (mindst positive) efter, hvad der er godt for det enkelte mål.</li><li>One pager: et udkast til et notat på én side om en kommune. Vælg standardinformationer, opmærksomhedspunkter (hvor kommunen skiller sig mest ud) og punkter fra budgetaftalen, tilføj et kort eller en figur, og udskriv eller kopiér teksten.</li><li>Hent som Excel: alle figurer og kort kan hentes med tallene for hele landet, de fem regioner og alle 98 kommuner i alle år, og med figuren tegnet som et rigtigt Excel-diagram ud fra tallene i arket.</li><li>De fem regioner med tal fra de samme tabeller: egen side, profil for hver region, sammenligning og rangliste.</li><li>Opdelte figurer som stablede søjler eller linjer: befolkningstilvækstens dele, alder, tilknytning til arbejdsmarkedet, offentligt forsørgede efter ydelse, brancher, uddannelse og udgifter.</li><li>Infotegn ved alle tal og figurer, der forklarer, hvad målet dækker over.</li><li>Budgetaftaler 2027 for ${Object.keys(D.budget2027).length} kommuner med prioriteter, besparelser, finansiering og skat.</li><li>Kort over alle kommuner med valgfrit mål og zoom på hovedstaden.</li><li>Erhverv: hvor borgerne arbejder, fordelt på 10 brancher.</li><li>Kommunale nøgletal: udgifter pr. ældre, pr. elev, pr. 0-10-årig, gæld og service.</li><li>Nye emner fra Danmarks Statistik: befolkningsfremskrivning til 2050, arealdække, pendling, offentligt forsørgede, arbejdspladser, nye firmaer, lavindkomst og ulighed, klassestørrelse, anbragte børn, ældrepleje, anmeldte forbrydelser, boliger, biler og elbiler, idræt, folkekirken og kommunalvalg.</li><li>Sammenligning af op til tre kommuner og ranglister for alle mål.</li></ul>
    </div></section>`;
  }

  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    const mm = h.match(/^(kommune|region)-(\d{3})$/);
    if (mm && K[mm[2]]) return profil(mm[2]);
    if (h === 'kommune') return profil(state.kode);
    if (h === 'regioner') return regionOversigt();
    if (h === 'sammenlign') return sammenlign();
    if (h === 'rangliste') return rangliste();
    if (h === 'budget') return budget();
    if (h === 'onepager') return onepager();
    if (h === 'medier') return medier();
    if (h === 'om') return om();
    return overblik();
  }

  async function start() {
    try {
      const [d, k, f] = await Promise.all([fetch('data/data.json').then(r => r.json()), fetch('data/kort.json').then(r => r.json()),
        fetch('data/forklaringer.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
      D = d; KORT = k; INFO = f || {};
    } catch (e) {
      main.innerHTML = '<div class="wrap band empty">Data kunne ikke indlæses. Prøv at genindlæse siden.</div>'; return;
    }
    KODER = D.kommuner.map(x => x.kode);
    D.kommuner.forEach(x => { K[x.kode] = x; });
    (D.regioner || []).forEach(r => { K[r.kode] = { ...r, erRegion: true }; });
    REGK = (D.regioner || []).map(r => r.kode);
    if (!erRegion(state.region)) state.region = REGK[0];
    if (!D.opdelinger) D.opdelinger = {};
    Object.entries(D.maal).forEach(([key, m]) => { m.key = key; });
    if (!K[state.kode] || erRegion(state.kode)) state.kode = '101';
    hovedBox = bbox(KODER.filter(x => K[x].region === 'Region Hovedstaden' && x !== '400'));
    const sel = $('#vaelg');
    const o1 = x => `<option value="${x}">${esc(K[x].navn)}</option>`;
    sel.innerHTML = `<optgroup label="Regioner">${REGK.map(o1).join('')}</optgroup><optgroup label="Kommuner">${KODER.slice().sort((a, b) => K[a].navn.localeCompare(K[b].navn, 'da')).map(o1).join('')}</optgroup>`;
    sel.value = state.kode;
    sel.addEventListener('change', e => {
      const v = e.target.value, reg = erRegion(v);
      if (reg) { state.region = v; store.set('region', v); } else { state.kode = v; store.set('kode', v); }
      if (state.view === 'rangliste') { state.rangNiveau = reg ? 'regioner' : 'kommuner'; store.set('rangNiveau', state.rangNiveau); rangliste(); }
      else if (state.view === 'sammenlign') { state.sml[0] = v; store.set('sml', state.sml); sammenlign(); }
      else if (state.view === 'onepager') { state.opKode = v; onepager(); }
      else if (state.view === 'medier' && !reg) medier();
      else location.hash = (reg ? 'region-' : 'kommune-') + v;
    });
    const antalB = Object.keys(D.budget2027).length;
    $('#snap').textContent = `Datasnapshot ${new Date(D.genereret).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' })} · Danmarks Statistik og ${antalB} budgetaftaler for 2027 · uofficiel sammenstilling`;
    window.addEventListener('hashchange', route);
    route();
  }
  start();
}
