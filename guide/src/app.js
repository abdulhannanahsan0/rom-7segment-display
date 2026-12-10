/* Interface for the OEL build guide (adapted from the attendance guide). */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const L = window.GUIDE.layout, C = window.CONTENT, S = window.Scene3D, { Sim, SEG, MS } = window.AttSim;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem('oel.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('oel.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
  const cls = {}; C.CLASSES.forEach(c => { cls[c.id] = c; });

  // ---------------- indexes
  const P = {}; L.parts.forEach(p => { P[p.ref] = p; });
  const netPins = {}, netWires = {}, stripKey = h => h[0] + '|' + h[1] + '|' + (h[2].length > 1 ? h[2] : 'abcde'.includes(h[2]) ? 't' : 'b');
  L.parts.forEach(p => p.pins.forEach(q => { if (q.net) (netPins[q.net] = netPins[q.net] || []).push({ ref: p.ref, pin: q }); }));
  L.wires.forEach(w => { (netWires[w.net] = netWires[w.net] || []).push(w.id); });
  const bname = i => L.boards[i].name, PANEL = L.boards.findIndex(b => b.panel);
  const isPower = n => n === 'VCC' || n === 'GND';

  // ---------------- simulator
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const roms = { U1: b64(window.GUIDE.rom) };
  const SEGS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const REG = ['U6', 'U7', 'U8', 'U9'];
  let hz = store.get('hz', 1000), sim, lit, lastShown = '    ';
  function sampleLit() {            // segments lit on each display right now (only the one whose cathode is low)
    for (let i = 1; i <= 4; i++) if (sim.n('COM' + i) === 0) { let s = lit['DS' + i]; for (const x of 'abcdefg') if (sim.n('SEG_' + x) && !s.includes(x)) s += x; lit['DS' + i] = s; }
  }
  function newSim() {
    sim = new Sim(L.sim, roms, { init163: () => Math.floor(Math.random() * 16) });
    lit = { DS1: '', DS2: '', DS3: '', DS4: '' };
    let pend = false;              // sample 400 ns after a change, once the ROM has settled
    const acc = () => { if (!pend) { pend = true; sim.schedule(sim.t + 400, () => { pend = false; sampleLit(); }); } };
    sim.on('DS1', ['a', 'b', 'c', 'd', 'e', 'f', 'g'], acc); for (let i = 1; i <= 4; i++) sim.on('DS' + i, ['COM'], acc);
    sim.wait(1 * MS); sim.setClock(hz);
  }
  newSim();
  const alias = {}, analog = new Set();
  function level(n) { if (!n) return undefined; if (n === 'VCC') return 1; if (n === 'GND') return 0; return sim.value[n]; }
  const uiQ = [];
  const later = (ms, fn) => uiQ.push({ at: sim.t + ms * MS, fn });
  const digitOf = s => { if (!s) return ' '; const k = [...s].sort().join(''); const i = SEGS.findIndex(x => [...x].sort().join('') === k); return i < 0 ? '?' : String(i); };
  const reg = r => sim.regs[r].v;
  const setSw = (k, v) => sim.setInput('SW' + k, v ? 1 : 0);
  const press = (p, on) => sim.setInput(p, on ? 1 : 0);
  function setHz(h) { hz = h; store.set('hz', h); sim.setClock(h); }
  function setDigits(hi, lo) { for (let b = 0; b < 4; b++) { setSw(4 + b, hi >> b & 1); setSw(b, lo >> b & 1); } }
  function loadNumber(str) {
    const d = str.split('').map(Number);
    later(0, () => setDigits(d[0], d[1])); later(350, () => press('PA', true)); later(550, () => press('PA', false));
    later(900, () => setDigits(d[2], d[3])); later(1250, () => press('PB', true)); later(1450, () => press('PB', false));
  }
  const hzText = h => (h >= 1000 ? h / 1000 + ' kHz' : h + ' Hz');

  // ---------------- UI state
  const ui = { tab: store.get('tab', 'build'), sel: null, classesOff: new Set(), live: store.get('live', false), builtOnly: false,
    done: new Set(store.get('done', [])), bought: new Set(store.get('bought', [])), flip: store.get('flip', false), tour: -1, tourFocus: null, cur: null };
  const hn = h => S.holeName(h);

  // ---------------- build steps
  const ORDER = ['A', 'B', 'C'];
  const steps = [];
  function partLine(p) {
    const b = p.board, k = p.kind, h = q => hn(q.hole);
    if (k === 'ic') return `<b>${p.ref}</b> ${p.value} <span class="where">pin 1 at ${h(p.pins[0])}, notch to the left</span>`;
    if (k === 'seg7') return `<b>${p.ref}</b> display <span class="where">pin 1 (bottom left) at ${h(p.pins[0])}, decimal point bottom right</span>`;
    if (k === 'button') return `<b>${p.ref}</b> button "${esc(p.value)}" <span class="where">legs at ${h(p.pins[0])}, ${h(p.pins[1])}, ${h(p.pins[2])}, ${h(p.pins[3])}</span>`;
    if (k === 'dip') return `<b>${p.ref}</b> DIP switch <span class="where">switch 1 at column ${p.col}, across the centre gap</span>`;
    if (k === 'slide') return `<b>${p.ref}</b> slide switch <span class="where">${h(p.pins[0])}, ${h(p.pins[1])}, ${h(p.pins[2])}</span>`;
    if (k === 'npn') return `<b>${p.ref}</b> ${p.value} <span class="where">C ${h(p.pins[0])}, B ${h(p.pins[1])}, E ${h(p.pins[2])}, flat face towards you</span>`;
    if (k === 'power') return `<b>${p.ref}</b> 5 V input <span class="where">+ to ${h(p.pins[0])}, − to ${h(p.pins[1])}</span>`;
    const pol = { ecap: ['+ leg', '− leg (stripe)'], diode: ['plain end', 'banded end'], led: ['long leg', 'short leg'], buzzer: ['+', '−'] }[k] || ['', ''];
    const nm = { res: 'resistor', cap: 'capacitor', ecap: 'electrolytic', diode: 'diode', led: 'LED', buzzer: 'buzzer' }[k];
    return `<b>${p.ref}</b> ${esc(p.value)} ${nm} <span class="where">${pol[0]} ${h(p.pins[0])} → ${pol[1]} ${h(p.pins[1])}</span>`;
  }
  const cutCm = w => (S.cutLength(w).total / 10).toFixed(1);
  const cm = v => (v / 10).toFixed(1);
  const cutHTML = w => { const k = S.cutLength(w); return `<b class="cut">Cut ${cutCm(w)} cm</b><span class="cutparts">${cm(k.strip)} bare + ${cm(k.sleeve)} insulated + ${cm(k.strip)} bare</span>`; };
  const ARROW = { over: '', left: '↰', right: '↱', back: '↩', jog: '~', down: '' };
  function bendText(b, i, n) {
    if (b.kind === 'over') return `Bend 90°. The bare end points down into the hole, the wire heads <b>${b.dir}</b>`;
    if (b.kind === 'down') return 'Bend 90° <b>down</b> into the second hole';
    if (b.kind === 'jog') return `Small sideways step of ${Math.round(b.short * 10) / 10} mm, then carry on <b>${b.dir}</b>`;
    if (b.kind === 'back') return `Turn back <b>${b.dir}</b>`;
    return `Bend 90° flat, <b>${b.kind}</b> turn (now heading ${b.dir})`;
  }
  // the wire drawn straight, before bending: a tick at every bend, distances between ticks
  function stripSVG(w) {
    const k = S.wirePlan(w), c = cls[w.cls], W0 = 340, n = k.pieces.length, min = Math.min(38, (W0 - 8) / n), sum = k.total;
    const free = W0 - 8 - min * n, px = k.pieces.map(v => min + free * v / sum); let x = 4, g = '';
    const id = 'sw' + w.id + Math.random().toString(36).slice(2, 6);
    const fill = c.band ? `<defs><linearGradient id="${id}" x1="0" x2="18" y1="0" y2="0" gradientUnits="userSpaceOnUse" spreadMethod="repeat"><stop offset="${1 - c.share}" stop-color="${c.color}"/><stop offset="${1 - c.share}" stop-color="${c.band}"/></linearGradient></defs>` : '';
    const bareA = px[0] * Math.min(1, k.strip / k.pieces[0]), bareB = px[n - 1] * Math.min(1, k.strip / k.pieces[n - 1]);
    g += `<rect x="4" y="33" width="${W0 - 8}" height="4" fill="#c98b4a"/><rect x="${4 + bareA}" y="30" width="${W0 - 8 - bareA - bareB}" height="10" rx="2" fill="${c.band ? `url(#${id})` : c.color}" stroke="#495057" stroke-width=".8"/>`;
    px.forEach((p, i) => {
      g += `<text x="${x + p / 2}" y="58" text-anchor="middle" class="sv">${cm(k.pieces[i])}</text>`; x += p;
      if (i < n - 1) g += `<line x1="${x}" x2="${x}" y1="22" y2="46" stroke="var(--hi)" stroke-width="2"/><circle cx="${x}" cy="12" r="9" fill="var(--hi)"/><text x="${x}" y="16" text-anchor="middle" class="sn">${i + 1}</text>`;
    });
    return `<svg class="strip" viewBox="0 0 ${W0} 64" role="img" aria-label="Bend positions along the straight wire, in cm">${fill}${g}</svg>`;
  }
  function bendTable(w) {
    const k = S.wirePlan(w), n = k.bends.length;
    return `<table class="live bends"><tr><th>Bend</th><th>From last</th><th>From start</th><th>What to do</th></tr>${k.bends.map((b, i) => `<tr><td><b>${i + 1}</b> ${ARROW[b.kind]}</td><td>${cm(b.gap)} cm</td><td>${cm(b.at)} cm</td><td>${bendText(b, i, n)}</td></tr>`).join('')}<tr><td>End</td><td>${cm(k.tail)} cm</td><td>${cm(k.total)} cm</td><td>Other bare end</td></tr></table>`;
  }
  function wireLine(w) {
    const c = cls[w.cls];
    return `<i class="sw" style="background:${c.bg}"></i>${c.wire} <span class="where">${hn(w.a)} → ${hn(w.b)}</span> <span class="len">cut ${cutCm(w)} cm</span> <span class="net">${w.net}</span>`;
  }
  (function makeSteps() {
    const T = (id, html) => ({ id: 't:' + id, html });
    steps.push({ title: 'Before you start', note: 'Read once. Tick each line when it is true.', items: [
      T('p1', 'Program the AT28C256 with <b>bcd7seg_rom.bin</b> on your Arduino programmer (see the Parts and ROM tab) and label it U1.'),
      T('p2', 'Use three strips of the trainer breadboard: A at the top, then B, then C. Column 1 on the left. Label them with tape.'),
      T('p3', 'Trainer power off while you place parts and wires.'),
      T('p4', 'Strip about 7 mm at each end. Lay wires flat with square bends, around the chips, never over them.')] });
    const rail = L.wires.filter(w => w.kind === 'rail' || w.kind === 'feed'), bridge = L.wires.filter(w => w.kind === 'bridge');
    steps.push({ title: 'Power rails', note: 'Every + rail joins every other + rail, and the same for −. The trainer +5 V and GND go into the rails of board C. The centre bridges are only needed if the red and blue lines on your strips have a gap in the middle.',
      items: rail.map(w => ({ id: 'w:' + w.id })).concat(bridge.map(w => ({ id: 'w:' + w.id })),
        [T('pw', 'Power test: switch the trainer on. Measure between a + rail and a − rail on every strip: 4.9 to 5.2 V. Switch off again.')]) });
    const built = new Set([PANEL]);
    ORDER.forEach(bn => {
      const bi = L.boards.findIndex(b => b.name === bn), title = 'Board ' + bn + ': ' + L.boards[bi].title;
      built.add(bi);
      const ps = L.parts.filter(p => p.board === bn);
      const rank = p => ({ ic: 0, seg7: 1, res: 4 }[p.kind]);
      ps.sort((a, b) => rank(a) - rank(b) || a.pins[0].hole[1] - b.pins[0].hole[1]);
      steps.push({ title: title + ' · parts', board: bi, items: ps.map(p => ({ id: 'p:' + p.ref })) });
      steps.push({ title: title + ' · power jumpers', board: bi, note: 'Red to a + rail, black to a − rail. These also tie the unused inputs: /LOAD, ENP and ENT of the 74163s, the MUX enables, and ROM address lines A4-A14.',
        items: L.wires.filter(w => w.kind === 'power' && w.a[0] === bi).sort((a, b) => a.a[1] - b.a[1]).map(w => ({ id: 'w:' + w.id })) });
      const sig = L.wires.filter(w => w.kind === 'signal' && (w.a[0] === bi || w.b[0] === bi) && built.has(w.a[0]) && built.has(w.b[0]) && !w._s);
      sig.forEach(w => { w._s = 1; });
      sig.sort((a, b) => (a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : 0) || a.net.localeCompare(b.net, undefined, { numeric: true }));
      steps.push({ title: title + ' · signal wires', board: bi, items: sig.map(w => ({ id: 'w:' + w.id })) });
      if (bn === 'A') steps.push({ title: 'Test 1 · registers', test: true, items: [
        T('t1a', 'Power on. Wire U6 QA-QD (pins 14, 13, 12, 11) to four trainer LEDs for a moment.'),
        T('t1b', 'Set SW7-SW4 to 0101 and press pulser A: the LEDs show 0101 (5). Change the switches: the LEDs do not change until you press pulser A again.'),
        T('t1c', 'Power off and remove the test leads.')] });
      if (bn === 'B') steps.push({ title: 'Test 2 · digit counter', test: true, items: [
        T('t2a', 'Pulse generator on its slowest range. Wire U2 pin 5 (Q0) and pin 9 (Q1) to two trainer LEDs.'),
        T('t2b', 'Power on. Q1 Q0 count 00, 01, 10, 11 and repeat.'),
        T('t2c', 'Power off and remove the test leads.')] });
      if (bn === 'C') steps.push({ title: 'Test 3 · the whole circuit', test: true, items: [
        T('t3a', 'Power on, pulse generator on 1 kHz. SW7-SW0 = 0101 1000, press pulser A. Then SW7-SW0 = 0010 0011, press pulser B. The displays read <b>5823</b>.'),
        T('t3b', 'Slowest clock range: one display lights at a time, DS1 to DS4 in turn, each showing its own digit.'),
        T('t3c', 'SW7-SW4 = 1111 and pulser B: DS3 goes blank (codes 10-15 are stored as 00 in the ROM).'),
        T('t3d', 'Load your own number, back on 1 kHz. Done.')] });
    });
  })();
  const itemIndex = {}; steps.forEach((s, si) => s.items.forEach(it => { itemIndex[it.id] = si; }));
  const allItems = steps.flatMap(s => s.items.map(i => i.id));
  function itemHTML(it) { if (it.html) return it.html; const [t, id] = it.id.split(':'); return t === 'p' ? partLine(P[id]) : wireLine(L.wires[+id]); }

  // ---------------- view
  function focusFor(sel) {
    if (!sel) return null;
    const parts = new Set(), wires = new Set(), marks = [];
    const addNet = n => { (netWires[n] || []).forEach(w => wires.add(w)); (netPins[n] || []).forEach(x => parts.add(x.ref)); };
    if (sel.type === 'part') {
      const p = P[sel.ref]; parts.add(p.ref);
      const strips = new Set(p.pins.map(q => stripKey(q.hole)));
      p.pins.forEach(q => { if (q.net && !isPower(q.net)) addNet(q.net); });
      L.wires.forEach(w => { if (isPower(w.net) && w.kind === 'power' && (strips.has(stripKey(w.a)) || strips.has(stripKey(w.b)))) wires.add(w.id); });
      if (p.pins.every(q => !q.net || isPower(q.net))) p.pins.forEach(q => marks.push(q.hole));
    } else if (sel.type === 'net') { addNet(sel.net); if (sel.pin) marks.push(sel.pin); }
    else if (sel.type === 'wire') { const w = L.wires[sel.id]; if (isPower(w.net)) { wires.add(w.id); (netPins[w.net] || []).forEach(x => { if (x.pin.hole[0] === w.a[0] && stripKey(x.pin.hole) === stripKey(w.a)) parts.add(x.ref); }); } else addNet(w.net); marks.push(w.a, w.b); }
    else if (sel.type === 'group') { sel.parts.forEach(r => parts.add(r)); sel.nets.forEach(addNet); sel.parts.forEach(r => parts.add(r)); }
    return { parts, wires, marks };
  }
  function refreshView() { renderCut();
    const v = { classesOff: ui.classesOff, hideParts: new Set(), hideWires: new Set(), parts: null, wires: null };
    if (ui.tab === 'build' && ui.builtOnly) {
      allItems.forEach(id => { if (ui.done.has(id) || id === ui.cur) return; const [t, x] = id.split(':'); if (t === 'p') v.hideParts.add(x); else if (t === 'w') v.hideWires.add(+x); });
    }
    const f = focusFor(ui.sel || ui.tourFocus);
    if (f) { v.parts = f.parts; v.wires = f.wires; }
    S.applyView(v); S.mark(f ? f.marks : null);
  }
  function select(sel, opts) {
    ui.sel = sel; opts = opts || {};
    if (sel && !opts.keepTab && sel.type !== 'group') showTab('inspect');
    refreshView(); renderInspector();
    if (sel && opts.fly !== false) {
      const f = focusFor(sel); let holes = [];
      if (sel.type === 'part') holes = P[sel.ref].pins.map(q => q.hole);
      else if (sel.type === 'wire') holes = [L.wires[sel.id].a, L.wires[sel.id].b];
      else if (sel.type === 'net') holes = (netPins[sel.net] || []).map(x => x.pin.hole);
      if (sel.type === 'part' && opts.wide) { f.wires.forEach(id => { holes.push(L.wires[id].a, L.wires[id].b); }); }
      if (holes.length && !isPower(sel.net || '')) S.focusPoints(holes, sel.type === 'part' ? 210 : 170);
    }
    $('#clearSel').hidden = !ui.sel && !ui.tourFocus;
  }
  // labels floating on the selected wire: bend numbers, and the distance between bends
  function renderSeg(w) {
    const el = $('#segLabels'); if (!w) { el.innerHTML = ''; el._p = null; return; }
    const k = S.wirePlan(w), p = [];
    el.innerHTML = k.bends.map((b, i) => { p.push(b.pos); return `<i class="bn">${i + 1}</i>`; }).join('') + k.mids.map(m => { p.push(m.pos); return `<i class="bl">${cm(m.len)} cm</i>`; }).join('');
    el._p = p;
  }
  function placeSeg() {
    const el = $('#segLabels'); if (!el._p) return; const r = $('#stage').getBoundingClientRect(), at = [];
    [...el.children].forEach((c, i) => {
      const q = S.project(el._p[i]); const num = c.className === 'bn'; let x = q[0], y = q[1] - (num ? 16 : -16);
      for (let t = 0; t < 6 && at.some(a => Math.abs(a[0] - x) < (a[2] + (num ? 10 : 26)) && Math.abs(a[1] - y) < 18); t++) y += num ? -18 : 18;
      at.push([x, y, num ? 10 : 26]);
      c.style.display = q[2] && x > 0 && y > 0 && x < r.width && y < r.height ? '' : 'none'; c.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    });
  }
  const FITS = [['rail', 'Row a to the nearest rail hole'], ['stack', 'Bottom − rail to top + rail of the board below'], ['side', 'Column 63 to column 1 of the board on the right'], ['strip', 'Bare wire at each end'], ['extra', 'Spare per wire']];
  function applyFit() {
    S.setFit(store.get('fit', {}));
    renderBuild(); renderInspector(); renderCut(); if ($('#shopBody').innerHTML) renderShop();
  }
  function renderFit() {
    $('#fitBox').innerHTML = `<p class="hint">Measure these on your boards with a ruler, from hole centre to hole centre, in mm. Every cut and bend length updates.</p>` +
      FITS.map(([k, t]) => `<label>${t}<span><input type="number" step="0.1" min="0" max="60" data-fit="${k}" value="${S.fit[k]}"> mm</span></label>`).join('') +
      `<label>I press wires flat on the board (ignore the drawn heights)<span><input type="checkbox" data-fit="flat" ${S.fit.flat ? 'checked' : ''}></span></label><button class="mini" id="fitReset">Reset</button>`;
  }
  function renderCut() {
    renderSeg(ui.sel && ui.sel.type === 'wire' ? L.wires[ui.sel.id] : null);
    const el = $('#cutCard'), w = ui.sel && ui.sel.type === 'wire' ? L.wires[ui.sel.id] : null; el.hidden = !w; if (!w) return;
    const c = cls[w.cls]; el.innerHTML = `${cutHTML(w)}${stripSVG(w)}<span class="cutwhere"><i class="sw" style="background:${c.bg}"></i>${c.wire} · ${hn(w.a)} → ${hn(w.b)}</span>`;
  }

  // ---------------- inspector
  const lv = n => { const v = level(n); return v === undefined ? 'x' : v; };
  const dot = n => `<i class="lv lv${lv(n)}" data-lv="${esc(n || '')}"></i>`;
  const chip = n => n ? `<button class="net c-${L.nets[n] || 'ctrl'}" data-net="${esc(n)}">${esc(n)}</button>` : '<span class="nc">not connected</span>';
  function pinout(p) {
    const n = p.pins.length, half = n / 2; let rows = '';
    for (let i = 0; i < half; i++) {
      const a = p.pins[i], b = p.pins[n - 1 - i];
      rows += `<tr><td class="pn-net r">${chip(a.net)} ${dot(a.net)}</td><td class="pn-name r">${esc(a.name.replace(/^([12]):/, '$1').replace(/^[A-F]:/, ''))}</td><td class="pn-num">${a.id}</td>
        <td class="pn-body">${i === 0 ? '<span class="notch"></span>' : ''}</td>
        <td class="pn-num">${b.id}</td><td class="pn-name">${esc(b.name.replace(/^([12]):/, '$1').replace(/^[A-F]:/, ''))}</td><td class="pn-net">${dot(b.net)} ${chip(b.net)}</td></tr>`;
    }
    return `<div class="scrollx"><table class="pinout">${rows}</table></div>`;
  }
  const pinNet = (p, num) => (p.pins.find(q => q.id === num) || {}).net;
  const bit = n => { const v = level(n); return v === undefined ? '?' : v; };
  const liveRow = (cells, on) => `<tr class="${on ? 'on' : ''}">${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const num = (p, pins) => pins.reduce((a, pn, i) => a | ((level(pinNet(p, pn)) || 0) << i), 0);
  const hex2 = v => v.toString(16).toUpperCase().padStart(2, '0');
  function liveHTML(p) {
    const t = p.value, N = n => pinNet(p, n), B = n => bit(N(n));
    if (t === '74163') {
      const ins = [3, 4, 5, 6], outs = [14, 13, 12, 11], v = reg(p.ref), w = num(p, ins);
      let h = '<table class="live"><tr><th>Bit</th><th>Input (waiting)</th><th>Output (stored)</th></tr>';
      'ABCD'.split('').forEach((x, i) => { h += liveRow([x + ' (' + (1 << i) + ')', `${chip(N(ins[i]))} = <b>${B(ins[i])}</b>`, `${chip(N(outs[i]))} = <b>${B(outs[i])}</b>`], false); });
      return h + `</table><p class="rule">Stored digit: <b>${v}</b>${v > 9 ? ' (not a BCD digit, so the ROM shows a blank)' : ''}. Waiting at the inputs: <b>${w}</b>. It loads on the rising edge of ${chip(N(2))}, now ${B(2)}.</p><p class="rule">/LOAD = 0: every clock edge loads. /CLR = 1. ENP = ENT = 0: it never counts.</p>`;
    }
    if (t === '74LS153') {
      const s = num(p, [14, 2]);
      let h = `<table class="live"><tr><th>B A</th><th>Section 1 to ${chip(N(7))}</th><th>Section 2 to ${chip(N(9))}</th></tr>`;
      for (let k = 0; k < 4; k++) h += liveRow([(k >> 1) + ' ' + (k & 1) + ' (DS' + (k + 1) + ')', `${chip(N(6 - k))} = <b>${B(6 - k)}</b>`, `${chip(N(10 + k))} = <b>${B(10 + k)}</b>`], k === s);
      return h + `</table><p class="rule">Select B A = ${B(2)} ${B(14)}, so the highlighted row goes through: 1Y = <b>${B(7)}</b>, 2Y = <b>${B(9)}</b>. Both enables are tied low.</p>`;
    }
    if (t === '74LS139') {
      const s = num(p, [2, 3]);
      let h = '<table class="live"><tr><th>1B 1A</th><th>Output</th><th>Display</th></tr>';
      for (let k = 0; k < 4; k++) h += liveRow([(k >> 1) + ' ' + (k & 1), `${chip(N(4 + k))} = <b>${B(4 + k)}</b>`, 'DS' + (k + 1) + (k === s ? ' on' : ' off')], k === s);
      return h + '</table><p class="rule">Exactly one output is low: that display\'s cathode is grounded. Half 2 is unused: /2G = 1 keeps its outputs high.</p>';
    }
    if (t === 'AT28C256') {
      const a = num(p, [10, 9, 8, 7]);
      let h = '<table class="live"><tr><th>Address (BCD)</th><th>Byte</th><th>g f e d c b a</th><th>Lights</th></tr>';
      for (let k = 0; k < 16; k++) { const d = roms.U1[k]; h += liveRow([k + (k > 9 ? ' (unused)' : ''), hex2(d), (d & 127).toString(2).padStart(7, '0').split('').join(' '), [...'abcdefg'].filter((x, i) => d >> i & 1).join('') || 'blank'], k === a); }
      return `<p class="rule">Address now: <b>${a}</b> (A3-A0 = ${a.toString(2).padStart(4, '0')}). Output: <b>${hex2(roms.U1[a])} hex</b>.</p>` + h + '</table><p class="rule">Addresses 16 to 32,767 are never used: A4-A14 are grounded. /CE and /OE are low (always reading), /WE is high (never writing).</p>';
    }
    if (t === '74LS74') {
      let h = '<table class="live"><tr><th>Flip-flop</th><th>D</th><th>CLK</th><th>/PRE</th><th>/CLR</th><th>Q</th></tr>';
      [['A', 2, 3, 4, 1, 5], ['B', 12, 11, 10, 13, 9]].forEach(([g, d, c, s, r, q]) => { h += liveRow([g, `${chip(N(d))}=${B(d)}`, `${chip(N(c))}=${B(c)}`, `${chip(N(s))}=${B(s)}`, `${chip(N(r))}=${B(r)}`, `${chip(N(q))} = <b>${B(q)}</b>`], B(q) === 1); });
      return h + `</table><p class="rule">Count Q1 Q0 = <b>${B(9)}${B(5)}</b> = ${num(p, [5, 9])}. Each flip-flop has /Q wired to D, so it flips on every rising clock. The second one is clocked by /Q0, so it flips each time Q0 falls.</p>`;
    }
    return '';
  }
  let scopeNets = [];
  function renderInspector() {
    const el = $('#inspect'), sel = ui.sel; scopeNets = [];
    if (!sel || sel.type === 'group') { el.innerHTML = `<div class="empty"><h3>Nothing selected</h3><p>Click any chip, part or wire in the 3D view. Everything it is not connected to fades out.</p><p>Right-click a chip for its datasheet.</p></div>`; return; }
    let h = '';
    if (sel.type === 'part') {
      const p = P[sel.ref], ty = C.TYPES[p.value], pa = C.PASSIVE[p.kind] || {}, ds = (ty && ty.ds) || pa.ds;
      h += `<header class="ihead"><div><h3>${p.ref} <span>${esc(p.kind === 'ic' ? p.value : p.value)}</span></h3><p class="sub">${esc(ty ? ty.name : pa.name || '')} · board ${p.board}</p></div>
        ${ds ? `<a class="btn" href="${ds}" target="_blank" rel="noopener">Datasheet</a>` : ''}</header>`;
      if (p.kind === 'ic') {
        h += `<p class="role">${esc(C.ROLES[p.ref] || '')}</p><p class="what">${esc(ty.what)}</p>
          <h4>Pins and where they go</h4><p class="hint">Top view, as in the datasheet. On the board the notch points left and pin 1 is the bottom-left leg, at ${hn(p.pins[0].hole)}. Click a signal to trace it.</p>${pinout(p)}
          <h4>What it is doing right now</h4><div id="liveBox">${liveHTML(p)}</div><h4>Signals over the last 6 seconds</h4><canvas id="scope" height="10"></canvas>`;
        scopeNets = [...new Set(p.pins.map(q => q.net).filter(n => n && !isPower(n) && !analog.has(n)))].slice(0, 14);
      } else {
        h += `${(p.what || pa.note) ? `<p class="role">${esc(p.what || pa.note)}</p>` : ''}${p.decouple ? `<p class="what">Decoupling capacitor for ${p.decouple}. It sits across the + and − rails next to the chip and absorbs the tiny current spikes the chip makes when it switches.</p>` : ''}
          <h4>Legs</h4><table class="live"><tr><th>Leg</th><th>Hole</th><th>Signal</th></tr>${p.pins.map(q => liveRow([esc(q.name), hn(q.hole), q.net ? chip(q.net) + ' ' + dot(q.net) : '<span class="nc">not used</span>'], false)).join('')}</table>`;
      }
    } else {
      const net = sel.type === 'wire' ? L.wires[sel.id].net : sel.net, c = cls[L.nets[net] || (net === 'VCC' ? 'vcc' : 'gnd')];
      h += `<header class="ihead"><div><h3>${esc(net)} <span>${dot(net)}</span></h3><p class="sub">${c.wire} wire · ${esc(c.label)}</p></div></header><p class="role">${esc(C.netInfo(net))}</p>`;
      if (sel.type === 'wire') { const w = L.wires[sel.id]; h += `<h4>This wire</h4><p class="what"><i class="sw" style="background:${c.bg}"></i>${hn(w.a)} → ${hn(w.b)}</p><div class="cutbox">${cutHTML(w)}${stripSVG(w)}</div><h4>Where to bend</h4><p class="hint">Start from the end that goes into ${hn(w.a)}. Distances run along the wire from the cut tip, bare end included. Left and right are seen from above.</p>${bendTable(w)}<p class="fine">Bends closer together than 2.6 mm are given as one bend. Lengths use your measurements under Build, "Match my real boards".</p>`; }
      if (!isPower(net)) {
        h += `<h4>Connected legs</h4><table class="live"><tr><th>Part</th><th>Leg</th><th>Hole</th></tr>${(netPins[net] || []).map(x => `<tr><td><button class="lnk" data-ref="${x.ref}">${x.ref}</button></td><td>${x.pin.id} ${esc(x.pin.name)}</td><td>${hn(x.pin.hole)}</td></tr>`).join('')}</table>
          <h4>Wires (${(netWires[net] || []).length})</h4><ul class="wl">${(netWires[net] || []).map(id => `<li><button class="lnk" data-wire="${id}">${hn(L.wires[id].a)} → ${hn(L.wires[id].b)}</button></li>`).join('')}</ul><h4>Signal over the last 6 seconds</h4><canvas id="scope" height="10"></canvas>`;
        scopeNets = [net];
      } else h += `<p class="what">${net === 'VCC' ? 'Every plain white wire and every + rail.' : 'Every plain black wire and every − rail.'}</p>`;
    }
    el.innerHTML = h; drawScope();
  }
  function drawScope() {
    const cv = $('#scope'); if (!cv || !scopeNets.length) return;
    const css = getComputedStyle(document.documentElement), w = cv.clientWidth || 320, rowH = 22, hgt = scopeNets.length * rowH + 6, dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hgt * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px'; }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, hgt);
    const span = 6000 * MS, t1 = sim.t, t0 = t1 - span, lab = 78, X = t => lab + (t - t0) / span * (w - lab - 4);
    x.font = '11px "JetBrains Mono", ui-monospace, monospace'; x.textBaseline = 'middle';
    scopeNets.forEach((n, i) => {
      const y1 = i * rowH + 5, y0 = y1 + rowH - 9, src = alias[n] || n, hist = sim.history[src] || [];
      x.fillStyle = css.getPropertyValue('--muted'); x.fillText(n.length > 10 ? n.slice(0, 10) : n, 2, y1 + 7);
      x.strokeStyle = css.getPropertyValue('--line'); x.lineWidth = 1; x.beginPath(); x.moveTo(lab, y0 + 2.5); x.lineTo(w - 4, y0 + 2.5); x.stroke();
      let v = hist.length ? 1 - hist[0][1] : (sim.value[src] === undefined ? 1 : sim.value[src]), k = 0;
      if (hist.length && hist[0][0] <= t0) { while (k < hist.length && hist[k][0] <= t0) { v = hist[k][1]; k++; } }
      x.strokeStyle = cls[L.nets[n] || 'ctrl'].color === '#f1f3f5' ? css.getPropertyValue('--fg') : cls[L.nets[n] || 'ctrl'].color; x.lineWidth = 1.6; x.beginPath();
      const Y = b => (b ? y1 : y0); x.moveTo(lab, Y(v));
      for (; k < hist.length; k++) { const px = Math.max(lab, X(hist[k][0])); x.lineTo(px, Y(v)); v = hist[k][1]; x.lineTo(px + 0.8, Y(v)); }
      x.lineTo(w - 4, Y(v)); x.stroke();
    });
  }

  // ---------------- understand tab
  const logItems = [];
  function log(text, parts, nets) { logItems.unshift({ text, parts: parts || [], nets: nets || [] }); if (logItems.length > 9) logItems.pop(); renderLog(); }
  function renderLog() { const el = $('#log'); if (!el) return; el.innerHTML = logItems.map((l, i) => `<li><button data-log="${i}">${l.text}</button></li>`).join('') || '<li class="nc">Flip a switch and press a pulser, or slow the clock down.</li>'; }
  const prev = {};
  const bitsOf = r => 'ABCD'.split('').map(x => 'N' + (REG.indexOf(r) + 1) + x);
  function watch() {
    const now = { PA: sim.n('PULSE_A'), PB: sim.n('PULSE_B'), hz: sim.clockHz, sel: sim.n('Q0') | (sim.n('Q1') << 1) };
    if (prev.PA === undefined) { Object.assign(prev, now); return; }
    const dg = r => { const v = reg(r); return v > 9 ? v + ' (blank)' : v; };
    if (now.PA > prev.PA) log(`<b>Pulser A.</b> U6 stored ${dg('U6')} from SW7-SW4 and U7 stored ${dg('U7')} from SW3-SW0.`, ['PA', 'U6', 'U7', 'DS1', 'DS2'], ['PULSE_A', ...bitsOf('U6'), ...bitsOf('U7')]);
    if (now.PB > prev.PB) log(`<b>Pulser B.</b> U8 stored ${dg('U8')} and U9 stored ${dg('U9')}.`, ['PB', 'U8', 'U9', 'DS3', 'DS4'], ['PULSE_B', ...bitsOf('U8'), ...bitsOf('U9')]);
    if (now.hz !== prev.hz) log(now.hz ? `<b>Clock ${hzText(now.hz)}.</b> ${now.hz >= 100 ? 'Too fast to see the scanning: all four digits look steady.' : 'Slow enough to watch one display at a time.'}` : '<b>Clock stopped.</b> Use Step to advance one display.', ['TCLK', 'U2'], ['CLK', 'Q0', 'Q1']);
    if (now.hz <= 4 && now.sel !== prev.sel) {
      const r = REG[now.sel], v = reg(r);
      log(`<b>Display ${now.sel + 1}.</b> Q1 Q0 = ${now.sel >> 1}${now.sel & 1}. U3 and U4 pass ${r}'s digit (${v}) to the ROM, which outputs ${hex2(roms.U1[v])} hex. U5 pulls COM${now.sel + 1} low.`,
        ['U2', 'U3', 'U4', 'U5', 'U1', r, 'DS' + (now.sel + 1)], ['Q0', 'Q1', 'COM' + (now.sel + 1), 'BCD_A', 'BCD_B', 'BCD_C', 'BCD_D', ...bitsOf(r)]);
    }
    Object.assign(prev, now);
  }
  function renderPanel() {
    $('#dNum').textContent = lastShown;
    $$('#sws [data-sw]').forEach(b => b.classList.toggle('on', !!sim.inputs['SW' + b.dataset.sw]));
    const hi = [4, 5, 6, 7].reduce((a, k, i) => a | (sim.inputs['SW' + k] << i), 0), lo = [0, 1, 2, 3].reduce((a, k, i) => a | (sim.inputs['SW' + k] << i), 0);
    const d = v => (v > 9 ? v + ' (blank)' : v);
    $('#swVal').textContent = `SW7-SW4 = ${d(hi)}, SW3-SW0 = ${d(lo)}`;
    $('#stored').textContent = REG.map(r => { const v = reg(r); return v > 9 ? '_' : v; }).join('');
    $('#cnt').textContent = sim.n('Q1') + '' + sim.n('Q0') + ' → DS' + ((sim.n('Q0') | (sim.n('Q1') << 1)) + 1);
    $$('#clk [data-hz]').forEach(b => b.classList.toggle('on', +b.dataset.hz === sim.clockHz));
    $$('#pulsers [data-pulse]').forEach(b => b.classList.toggle('down', sim.inputs[b.dataset.pulse] === 1));
  }
  function runTour(i) {
    ui.tour = i; const stp = C.TOUR[i];
    ui.tourFocus = stp.focus.parts.length ? { type: 'group', parts: stp.focus.parts, nets: stp.focus.nets } : null; ui.sel = null;
    $('#tourTitle').textContent = (i + 1) + ' of ' + C.TOUR.length + ' · ' + stp.title; $('#tourBody').textContent = stp.body;
    $('#tourPrev').disabled = i === 0; $('#tourNext').textContent = i === C.TOUR.length - 1 ? 'Finish' : 'Next step';
    $('#tourCard').hidden = false; $('#tourStart').hidden = true;
    if (!ui.live) setLive(true);
    refreshView(); $('#clearSel').hidden = false;
    if (ui.tourFocus) { const holes = []; stp.focus.parts.forEach(r => P[r].pins.forEach(q => holes.push(q.hole))); S.focusPoints(holes, 170); } else S.home();
    let at = 150; const q = (ms, fn) => { later(at, fn); at += ms; };
    for (const a of stp.run) {
      if (a[0] === 'clock') q(60, () => setHz(a[1]));
      else if (a[0] === 'digits') q(500, () => setDigits(a[1], a[2]));
      else if (a[0] === 'pulse') { q(350, () => press(a[1], true)); q(400, () => press(a[1], false)); }
    }
  }
  function endTour() { ui.tour = -1; ui.tourFocus = null; $('#tourCard').hidden = true; $('#tourStart').hidden = false; refreshView(); $('#clearSel').hidden = !ui.sel; }
  function setLive(on) { ui.live = on; store.set('live', on); $('#liveBtn').setAttribute('aria-pressed', on); $('#legendMode').textContent = on ? 'Live: red = 1, blue = 0' : 'Wire colours'; if (!on) S.wireColors(null); document.body.classList.toggle('live', on); }

  // ---------------- parts and ROM
  function wireNeeds() {
    const m = {}; L.wires.forEach(w => { m[w.cls] = (m[w.cls] || 0) + S.cutLength(w).total; });
    return C.CLASSES.map(c => ({ c, n: L.wires.filter(w => w.cls === c.id).length, m: Math.max(0.5, Math.ceil((m[c.id] || 0) / 1000 * 1.4 * 2) / 2) }));
  }
  function renderShop() {
    const ics = {}; L.parts.filter(p => p.kind === 'ic').forEach(p => { (ics[p.value] = ics[p.value] || []).push(p.ref); });
    const order = ['74163', '74LS74', '74LS153', '74LS139', 'AT28C256'];
    let rows = order.map(t => `<tr><td>${t} · ${esc(C.TYPES[t].name)} <a href="${C.TYPES[t].ds}" target="_blank" rel="noopener">datasheet</a><small>${t === 'AT28C256' ? 'Bring it already programmed.' : t === '74163' ? 'A 74161 also works here.' : 'From the lab'}</small></td><td>${ics[t].join(', ')}</td><td class="num"><b>${ics[t].length}</b></td></tr>`).join('');
    rows += `<tr><td>1 kΩ resistor, ¼ W<small>One per segment line</small></td><td>R1-R7</td><td class="num"><b>7</b></td></tr>`;
    rows += `<tr><td>7-segment display, common cathode<small>Not common anode: the 74LS139 pulls the cathode low.</small></td><td>DS1-DS4</td><td class="num"><b>4</b></td></tr>`;
    const wn = wireNeeds(), tb = [...roms.U1.slice(0, 16)];
    $('#shopBody').innerHTML = `<p class="lead">Everything comes from the lab trainer and the lab chip stock, except the programmed AT28C256. No 7447, 7448, CD4511 or any other decoder IC.</p>
      <div class="scrollx"><table class="bom"><thead><tr><th>Part</th><th>Refs</th><th class="num">Qty</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="fine">From the trainer: +5 V and GND, the pulse generator (TTL output), pulsers A and B, and data switches SW0-SW7.</p>
      <h3>Programming the ROM</h3>
      <p>Use the Arduino programmer from the attendance project unchanged: same eeprom_tool.ino sketch, same wiring (2 × 74HC595 for the address, D2-D9 for the data, A0 to /WE). Put the AT28C256 in it, then:</p>
      <pre class="code">python3 eeprom_host.py /dev/ttyUSB0 unlock          # only once, for a new chip
python3 eeprom_host.py /dev/ttyUSB0 write bcd7seg_rom.bin</pre>
      <p class="fine">The write reads the chip back and checks it. bcd7seg_rom.bin is 32,768 bytes: the 16 below, then zeros. On Windows the port is COM3 or similar.</p>
      <div class="scrollx"><table class="live"><tr><th>Address</th><th>Byte</th><th>Segments</th></tr>${tb.map((d, k) => `<tr><td>${k}</td><td><b>${hex2(d)}</b></td><td>${[...'abcdefg'].filter((x, i) => d >> i & 1).join('') || 'blank'}</td></tr>`).join('')}</table></div>
      <p class="fine">Bit 0 = segment a ... bit 6 = g, bit 7 unused. A 1 lights the segment (common cathode).</p>
      <h3>Wire</h3>
      <div class="scrollx"><table class="bom"><thead><tr><th>Colour</th><th>Used for</th><th class="num">Wires</th><th class="num">About</th></tr></thead><tbody>
      ${wn.map(x => `<tr><td><i class="sw" style="background:${x.c.bg}"></i>${x.c.wire}</td><td>${esc(x.c.label)}</td><td class="num">${x.n}</td><td class="num"><b>${x.m} m</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td></td><td>Total (${L.wires.length} wires)</td><td></td><td class="num"><b>${wn.reduce((a, x) => a + x.m, 0)} m</b></td></tr></tfoot></table></div>
      <p class="fine">Any colours work. Keeping red for +5 V and black for ground, and nothing else, makes mistakes easy to spot.</p>`;
  }

  // ---------------- build tab rendering
  function renderBuild() {
    const done = allItems.filter(id => ui.done.has(id)).length;
    $('#progText').textContent = `${done} of ${allItems.length} done`; $('#progBar').style.width = (done / allItems.length * 100).toFixed(1) + '%';
    const open = new Set(store.get('open', [0])); let h = '';
    steps.forEach((s, si) => {
      const d = s.items.filter(i => ui.done.has(i.id)).length, all = d === s.items.length;
      h += `<details class="step ${all ? 'all' : ''} ${s.test ? 'test' : ''}" data-step="${si}" ${open.has(si) ? 'open' : ''}><summary><span class="st-n">${si + 1}</span><span class="st-t">${esc(s.title)}</span><span class="st-c">${d}/${s.items.length}</span></summary>
        ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}${s.board !== undefined ? `<button class="mini" data-board="${s.board}">Show board ${bname(s.board)}</button>` : ''}
        <ul>${s.items.map(it => `<li class="${ui.done.has(it.id) ? 'done' : ''} ${ui.cur === it.id ? 'cur' : ''}" data-item="${it.id}"><input type="checkbox" id="c-${it.id}" ${ui.done.has(it.id) ? 'checked' : ''} aria-label="done"><div class="it">${itemHTML(it)}</div></li>`).join('')}</ul></details>`;
    });
    $('#steps').innerHTML = h;
  }
  function gotoItem(id, scroll) {
    ui.cur = id; const [t, x] = id.split(':');
    $$('#steps li.cur').forEach(e => e.classList.remove('cur'));
    const li = $(`#steps li[data-item="${CSS.escape(id)}"]`);
    if (li) { li.classList.add('cur'); const det = li.closest('details'); if (!det.open) det.open = true; if (scroll) li.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    if (t === 'p') select({ type: 'part', ref: x }, { keepTab: true }); else if (t === 'w') select({ type: 'wire', id: +x }, { keepTab: true }); else { select(null, { keepTab: true }); }
  }
  function nextItem() { const i = allItems.findIndex(id => !ui.done.has(id)); if (i >= 0) gotoItem(allItems[i], true); }

  // ---------------- tabs
  function showTab(t) {
    ui.tab = t; store.set('tab', t === 'inspect' ? 'build' : t);
    $$('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    $$('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + t; });
    if (t === 'shop' && !$('#shopBody').innerHTML) renderShop();
    $('#keyHint').hidden = t !== 'understand';
    refreshView();
  }

  // ---------------- events
  function tipFor(h) {
    if (!h) return '';
    if (h.ref) { const p = P[h.ref], ty = C.TYPES[p.value]; return `<b>${p.ref}</b> ${esc(p.value)}${ty ? ' · ' + esc(ty.name) : ''}`; }
    const w = L.wires[h.wire]; return `<b>${esc(w.net)}</b> ${cls[w.cls].wire} · cut ${cutCm(w)} cm · ${hn(w.a)} → ${hn(w.b)}${ui.live && !isPower(w.net) ? ' · ' + (level(w.net) === undefined ? 'analog' : level(w.net)) : ''}`;
  }
  let heldRef = null;
  function wire3D() {
    const tip = $('#tip'), menu = $('#menu');
    let pend = null;
    S.onHover = e => { pend = e; };
    S.onFrameHover = () => { if (!pend) return; const e = pend; pend = null; const h = S.hit(e), r = $('#stage').getBoundingClientRect(); if (!h) { tip.hidden = true; $('#stage').style.cursor = ''; return; } tip.innerHTML = tipFor(h); tip.hidden = false; tip.style.left = Math.min(r.width - 220, e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; $('#stage').style.cursor = 'pointer'; };
    S.onDown = e => {
      menu.hidden = true; if (e.button !== 0 || ui.tab !== 'understand') return;
      const h = S.hit(e); if (h && (h.ref === 'PA' || h.ref === 'PB')) { heldRef = h.ref; S.dragLock = true; press(h.ref, true); }
    };
    S.onUp = (e, click, btn) => {
      if (heldRef) { press(heldRef, false); heldRef = null; S.dragLock = false; return; }
      if (!click) return; const h = S.hit(e);
      if (btn === 2) { if (h) openMenu(e, h); return; }
      if (!h) { if (ui.sel) select(null, { keepTab: true }); return; }
      if (ui.tab === 'understand' && h.ref && /^SW\d$/.test(h.ref)) { setSw(+h.ref[2], !sim.inputs[h.ref]); return; }
      if (ui.tab === 'understand' && h.ref === 'TCLK') { hz = 0; sim.stepClock(); return; }
      select(h.ref ? { type: 'part', ref: h.ref } : { type: 'wire', id: h.wire }, { fly: false });
    };
    function openMenu(e, h) {
      const r = $('#stage').getBoundingClientRect(); let items = '';
      if (h.ref) {
        const p = P[h.ref], ty = C.TYPES[p.value], pa = C.PASSIVE[p.kind] || {}, ds = (ty && ty.ds) || pa.ds;
        items += `<div class="m-h">${p.ref} · ${esc(p.value)}</div>`;
        if (ds) items += `<a href="${ds}" target="_blank" rel="noopener" role="menuitem">Open datasheet (PDF)</a>`;
        items += `<button data-m="explain" data-ref="${p.ref}" role="menuitem">Explain this part</button><button data-m="isolate" data-ref="${p.ref}" role="menuitem">Isolate and zoom to its wiring</button><button data-m="board" data-board="${L.boards.findIndex(b => b.name === p.board)}" role="menuitem">Show board ${p.board}</button>`;
      } else { const w = L.wires[h.wire]; items += `<div class="m-h">${esc(w.net)}</div><button data-m="net" data-net="${esc(w.net)}" role="menuitem">Trace this whole signal</button><button data-m="wire" data-wire="${w.id}" role="menuitem">Show both ends of this wire</button>`; }
      menu.innerHTML = items; menu.hidden = false;
      menu.style.left = Math.min(r.width - 230, e.clientX - r.left) + 'px'; menu.style.top = Math.min(r.height - 170, e.clientY - r.top) + 'px';
    }
    menu.addEventListener('click', e => {
      const b = e.target.closest('[data-m]'); menu.hidden = true; if (!b) return;
      if (b.dataset.m === 'explain') select({ type: 'part', ref: b.dataset.ref });
      if (b.dataset.m === 'isolate') select({ type: 'part', ref: b.dataset.ref }, { wide: true });
      if (b.dataset.m === 'board') S.focusBoard(+b.dataset.board);
      if (b.dataset.m === 'net') select({ type: 'net', net: b.dataset.net });
      if (b.dataset.m === 'wire') select({ type: 'wire', id: +b.dataset.wire });
    });
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; }, true);
  }
  function wireUI() {
    $('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
    $('#side').addEventListener('click', e => {
      const t = e.target;
      const net = t.closest('[data-net]'); if (net) { select({ type: 'net', net: net.dataset.net }); return; }
      const ref = t.closest('[data-ref]'); if (ref) { select({ type: 'part', ref: ref.dataset.ref }); return; }
      const w = t.closest('[data-wire]'); if (w) { select({ type: 'wire', id: +w.dataset.wire }); return; }
      const lg = t.closest('[data-log]'); if (lg) { const l = logItems[+lg.dataset.log]; ui.tourFocus = null; select({ type: 'group', parts: l.parts, nets: l.nets }, { keepTab: true, fly: false }); const holes = []; l.parts.forEach(r => P[r].pins.forEach(q => holes.push(q.hole))); S.focusPoints(holes, 170); return; }
      const bd = t.closest('[data-board]'); if (bd) { S.focusBoard(+bd.dataset.board); return; }
      const li = t.closest('li[data-item]');
      if (li) {
        const id = li.dataset.item;
        if (t.matches('input[type=checkbox]')) {
          if (t.checked) ui.done.add(id); else ui.done.delete(id); store.set('done', [...ui.done]); li.classList.toggle('done', t.checked);
          const det = li.closest('details'), s = steps[+det.dataset.step], d = s.items.filter(i => ui.done.has(i.id)).length;
          $('.st-c', det).textContent = d + '/' + s.items.length; det.classList.toggle('all', d === s.items.length);
          const n = allItems.filter(x => ui.done.has(x)).length; $('#progText').textContent = `${n} of ${allItems.length} done`; $('#progBar').style.width = (n / allItems.length * 100).toFixed(1) + '%';
          if (t.checked && ui.cur === id) { const k = allItems.indexOf(id); if (k + 1 < allItems.length && itemIndex[allItems[k + 1]] === itemIndex[id]) gotoItem(allItems[k + 1], false); else refreshView(); } else refreshView();
        } else gotoItem(id, false);
      }
    });
    $('#steps').addEventListener('toggle', e => { const open = $$('#steps details[open]').map(d => +d.dataset.step); store.set('open', open); }, true);
    $('#nextBtn').addEventListener('click', nextItem);
    $('#builtOnly').addEventListener('change', e => { ui.builtOnly = e.target.checked; refreshView(); });
    $('#flipRows').checked = ui.flip; $('#flipRows').addEventListener('change', e => { ui.flip = e.target.checked; store.set('flip', ui.flip); S.setFlip(ui.flip); renderBuild(); renderInspector(); });
    $('#resetProg').addEventListener('click', () => { const b = $('#resetProg'); if (b.dataset.sure) { ui.done.clear(); store.set('done', []); renderBuild(); refreshView(); delete b.dataset.sure; b.textContent = 'Reset progress'; } else { b.dataset.sure = 1; b.textContent = 'Click again to clear all ticks'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Reset progress'; }, 3500); } });
    $('#shopBody').addEventListener('change', e => { const c = e.target.closest('[data-bought]'); if (!c) return; if (c.checked) ui.bought.add(c.dataset.bought); else ui.bought.delete(c.dataset.bought); store.set('bought', [...ui.bought]); c.closest('tr').classList.toggle('got', c.checked); });
    // stage controls
    $('#viewHome').addEventListener('click', () => S.home()); $('#viewTop').addEventListener('click', () => S.top());
    $('#clearSel').addEventListener('click', () => { if (ui.tour >= 0) endTour(); select(null, { keepTab: true }); });
    $('#liveBtn').addEventListener('click', () => setLive(!ui.live));
    const lg = $('#legend'); lg.innerHTML = C.CLASSES.map(c => `<button data-cls="${c.id}" aria-pressed="true" title="${c.wire}"><i style="background:${c.bg}"></i>${esc(c.label)}</button>`).join('');
    lg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.cls; if (ui.classesOff.has(id)) ui.classesOff.delete(id); else ui.classesOff.add(id); b.setAttribute('aria-pressed', !ui.classesOff.has(id)); refreshView(); });
    $('#boards').innerHTML = L.boards.map((b, i) => `<button data-board="${i}" title="${esc(b.title)}">${b.name}</button>`).join('');
    $('#boards').addEventListener('click', e => { const b = e.target.closest('button'); if (b) S.focusBoard(+b.dataset.board); });
    // front panel
    $('#sws').innerHTML = [7, 6, 5, 4, 3, 2, 1, 0].map(k => `<button data-sw="${k}" aria-label="Switch ${k}"><i></i><span>SW${k}</span></button>`).join('');
    $('#sws').addEventListener('click', e => { const b = e.target.closest('[data-sw]'); if (b) setSw(+b.dataset.sw, !sim.inputs['SW' + b.dataset.sw]); });
    const pul = $('#pulsers');
    pul.addEventListener('pointerdown', e => { const b = e.target.closest('[data-pulse]'); if (!b) return; b.setPointerCapture(e.pointerId); press(b.dataset.pulse, true); });
    const up = e => { const b = e.target.closest('[data-pulse]'); if (b && sim.inputs[b.dataset.pulse]) press(b.dataset.pulse, false); };
    pul.addEventListener('pointerup', up); pul.addEventListener('pointercancel', up);
    pul.addEventListener('keydown', e => { const b = e.target.closest('[data-pulse]'); if (b && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(b.dataset.pulse, true); } });
    pul.addEventListener('keyup', e => { const b = e.target.closest('[data-pulse]'); if (b && (e.key === ' ' || e.key === 'Enter')) press(b.dataset.pulse, false); });
    $('#clk').addEventListener('click', e => { const b = e.target.closest('[data-hz]'); if (b) setHz(+b.dataset.hz); });
    $('#stepBtn').addEventListener('click', () => { hz = 0; store.set('hz', 0); sim.stepClock(); });
    const go = () => { const v = $('#numIn').value.replace(/\D/g, ''); if (v.length === 4) { loadNumber(v); $('#numMsg').textContent = 'Loading ' + v + ': switches, pulser A, switches, pulser B.'; } else $('#numMsg').textContent = 'Type exactly four digits.'; };
    $('#loadBtn').addEventListener('click', go); $('#numIn').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    $('#simReset').addEventListener('click', () => { newSim(); uiQ.length = 0; logItems.length = 0; for (const k in prev) delete prev[k]; renderLog(); if (ui.tour >= 0) endTour(); renderInspector(); });
    $('#tourStart').addEventListener('click', () => { $('#simReset').click(); runTour(0); });
    $('#tourNext').addEventListener('click', () => { if (ui.tour >= C.TOUR.length - 1) endTour(); else runTour(ui.tour + 1); });
    $('#tourPrev').addEventListener('click', () => { if (ui.tour > 0) runTour(ui.tour - 1); });
    $('#tourEnd').addEventListener('click', endTour);
  }

  // ---------------- main loop
  let last = performance.now(), tick = 0;
  function frame(now) {
    const dt = Math.min(100, now - last); last = now;
    const target = sim.t + dt * MS;
    uiQ.sort((a, b) => a.at - b.at);
    while (uiQ.length && uiQ[0].at <= target) { const it = uiQ.shift(); sim.runUntil(Math.max(sim.t, it.at)); it.fn(); }
    sim.runUntil(target);
    watch();
    if (S.onFrameHover) S.onFrameHover();
    placeSeg();
    sampleLit();
    const segs = Object.assign({}, lit); lastShown = ['DS1', 'DS2', 'DS3', 'DS4'].map(k => digitOf(segs[k])).join('');
    for (const k in lit) lit[k] = '';
    const leds = { TCLK: sim.n('CLK') === 1 }, down = { PA: sim.inputs.PA === 1, PB: sim.inputs.PB === 1 }, sw = {};
    for (let k = 0; k < 8; k++) sw['SW' + k] = sim.inputs['SW' + k] === 1;
    const sig = JSON.stringify([leds, segs, down, sw]);
    if (sig !== frame.sig) { frame.sig = sig; S.setLive({ leds, segs, down, sw }); }
    if (++tick % 4 === 0) {
      if (ui.live) S.wireColors(level);
      if (ui.tab === 'understand') renderPanel();
      if (ui.tab === 'inspect') { $$('#inspect [data-lv]').forEach(e => { e.className = 'lv lv' + lv(e.dataset.lv); }); if (tick % 16 === 0 && ui.sel && ui.sel.type === 'part' && P[ui.sel.ref].kind === 'ic' && !$('#liveBox:hover')) $('#liveBox').innerHTML = liveHTML(P[ui.sel.ref]); drawScope(); }
    }
  }
  function boot() {
    const bg = () => getComputedStyle(document.documentElement).getPropertyValue('--bench').trim() || '#cfd6dd';
    S.init($('#stage'), bg());
    const mq = window.matchMedia('(prefers-color-scheme: dark)'); const re = () => S.setBackground(bg());
    if (mq.addEventListener) mq.addEventListener('change', re); new MutationObserver(re).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (ui.flip) S.setFlip(true);
    S.setFit(store.get('fit', {})); renderFit();
    $('#fitBox').addEventListener('change', e => { const k = e.target.dataset.fit; if (!k) return; const f = store.get('fit', {}), v = e.target.type === 'checkbox' ? e.target.checked : parseFloat(e.target.value); if (v === true || v === false || (v >= 0 && v <= 60)) f[k] = v; store.set('fit', f); applyFit(); renderFit(); });
    $('#fitBox').addEventListener('click', e => { if (e.target.id === 'fitReset') { store.set('fit', {}); applyFit(); renderFit(); } });
    wireUI(); wire3D(); renderBuild(); renderLog(); renderInspector(); setLive(ui.live); showTab(ui.tab);
    S.onFrame = frame;
    const route = () => { const h = location.hash.slice(1); if (['build', 'understand', 'shop'].includes(h)) showTab(h); else if (/^part-/.test(h) && P[h.slice(5)]) select({ type: 'part', ref: h.slice(5) }); else if (h === 'tour') { showTab('understand'); runTour(0); } };
    route(); window.addEventListener('hashchange', route);
    window.__guide = { sim: () => sim, select, showTab, runTour, S, ui };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
