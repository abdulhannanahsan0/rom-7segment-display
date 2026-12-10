// Logic check of the breadboard netlist (layout.json, read back from the holes and wires) with the real ROM image.
const fs = require('fs'), path = require('path');
require('./src/sim.js');
const { Sim, MS } = globalThis.AttSim;
const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'layout.json')));
const rom = new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'bcd7seg_rom.bin')));
const SEG = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
let fails = 0, n = 0;
function check(name, ok, info) { n++; if (!ok) { fails++; console.log('FAIL', name, info || ''); } }
function shown(sim) {            // run 4 clock periods, collect what each display lights while its cathode is low
  const lit = { DS1: new Set(), DS2: new Set(), DS3: new Set(), DS4: new Set() }, bad = [];
  for (let k = 0; k < 16; k++) {
    sim.wait(0.5 * MS - 1000);    // just before the next edge: settled
    const low = [1, 2, 3, 4].filter(i => sim.n('COM' + i) === 0);
    if (low.length !== 1) bad.push(low.join(','));
    for (const i of low) for (const s of 'abcdefg') if (sim.n('SEG_' + s)) lit['DS' + i].add(s);
    sim.wait(1000);
  }
  const d = {}; for (const k in lit) { const s = [...lit[k]].sort().join(''); const i = SEG.findIndex(x => [...x].sort().join('') === s); d[k] = s === '' ? ' ' : i < 0 ? '?' + s : String(i); }
  return { str: d.DS1 + d.DS2 + d.DS3 + d.DS4, bad };
}
function load(sim, num) {
  const dg = num.split('').map(Number);
  const set = (hi, lo) => { for (let b = 0; b < 4; b++) { sim.setInput('SW' + (4 + b), hi >> b & 1); sim.setInput('SW' + b, lo >> b & 1); } sim.wait(1 * MS); };
  const pulse = p => { sim.setInput(p, 1); sim.wait(5 * MS); sim.setInput(p, 0); sim.wait(5 * MS); };
  set(dg[0], dg[1]); pulse('PA'); set(dg[2], dg[3]); pulse('PB');
}
const sim = new Sim(L.sim, { U1: rom }, { init163: () => 0 });
sim.wait(1 * MS); sim.setClock(1000); sim.wait(3 * MS);
for (const num of ['5823', '2942', '0000', '9999', '1234', '8076', '0101', '9518']) {
  load(sim, num); sim.wait(3 * MS); const r = shown(sim);
  check('show ' + num, r.str === num, 'got ' + r.str); check('one cathode at a time for ' + num, !r.bad.length, r.bad.join(' '));
}
// digits keep their value while the switches change, until the pulser is pressed
for (let b = 0; b < 8; b++) sim.setInput('SW' + b, 1); sim.wait(5 * MS);
check('switches alone do not change the display', shown(sim).str === '9518');
sim.setInput('PB', 1); sim.wait(2 * MS); sim.setInput('PB', 0); sim.wait(3 * MS);
check('codes 10-15 are blank', shown(sim).str === '95  ', shown(sim).str);
// every digit in every position
for (let d = 0; d < 10; d++) { const s = String(d).repeat(4); load(sim, s); sim.wait(2 * MS); check('all ' + d, shown(sim).str === s, shown(sim).str); }
console.log(`${n - fails} of ${n} checks pass`); process.exit(fails ? 1 : 0);
