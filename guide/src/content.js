/* Static content for the OEL guide: what each chip is, what each signal means, the walkthrough. */
window.CONTENT = (function () {
  const TI = 'https://www.ti.com/lit/ds/symlink/';
  const TYPES = {
    '74163': { name: 'Synchronous 4-bit counter, used as a register', ds: TI + 'sn74ls163a.pdf',
      what: 'A 4-bit counter with synchronous load. With /LOAD tied low, every rising clock edge copies the inputs A-D to QA-QD, so it behaves as a 4-bit register. ENP and ENT are tied low so it never counts. A 74161 works the same here.' },
    '74LS74': { name: 'Dual D flip-flop', ds: TI + 'sn74ls74a.pdf',
      what: 'Two 1-bit memories, each with its own clock, an active-low preset and an active-low clear. Wiring each /Q back to its own D makes it toggle on every clock. Two of them in a row make a 2-bit counter.' },
    '74LS153': { name: 'Dual 4-to-1 multiplexer', ds: TI + 'sn74ls153.pdf',
      what: 'Two selectors that share the select inputs B A. Each one passes one of its four inputs C0-C3 to its output Y: B A = 00 picks C0, 01 picks C1, 10 picks C2, 11 picks C3. /G high would force Y low.' },
    '74LS139': { name: 'Dual 2-to-4 decoder', ds: TI + 'sn74ls139a.pdf',
      what: 'Two decoders. In each, the 2-bit input B A pulls exactly one of four outputs low: /Y0 for 00 up to /Y3 for 11. Only half is used here; the other half is disabled with /G high.' },
    'AT28C256': { name: '32 KB EEPROM, used as the BCD to 7-segment converter', ds: 'https://ww1.microchip.com/downloads/en/DeviceDoc/doc0006.pdf',
      what: 'A memory of 32,768 bytes that keeps its contents without power. Here only the first 16 bytes matter: the BCD digit is the address (A0-A3, A4-A14 grounded) and the byte stored there is the segment pattern (I/O0 = a ... I/O6 = g). A memory used this way is a decoder followed by an OR array: combinational logic from a table.' },
  };
  const ROLES = {
    U1: 'The BCD to 7-segment converter. Address = the BCD digit from the MUXes, data = which segments to light. Programmed with bcd7seg_rom.bin: 3F 06 5B 4F 66 6D 7D 07 7F 6F, then 00 for codes 10-15 (blank).',
    U2: 'Digit counter. Both flip-flops toggle; the first is clocked by the trainer pulse generator, the second by /Q0. Q1 Q0 counts 00, 01, 10, 11 and repeats.',
    U3: 'Picks bits A and B of the digit being shown. Section 1 passes bit A (value 1) of DS1, DS2, DS3 or DS4 to ROM address A0; section 2 passes bit B (value 2) to A1.',
    U4: 'Picks bits C and D of the digit being shown, to ROM address A2 and A3.',
    U5: 'Grounds the cathode of the display whose turn it is. Only one display is ever on; they take turns fast enough to look steady.',
    U6: 'Holds digit 1 (DS1). Loads SW7-SW4 when pulser A is pressed.',
    U7: 'Holds digit 2 (DS2). Loads SW3-SW0 when pulser A is pressed.',
    U8: 'Holds digit 3 (DS3). Loads SW7-SW4 when pulser B is pressed.',
    U9: 'Holds digit 4 (DS4). Loads SW3-SW0 when pulser B is pressed.',
  };
  const NETS = {
    VCC: '+5 V supply', GND: 'Ground (0 V)',
    CLK: 'Trainer pulse generator. Each rising edge moves to the next display.',
    PULSE_A: 'Pulser A. Its rising edge loads digits 1 and 2 from the switches.', PULSE_B: 'Pulser B. Its rising edge loads digits 3 and 4.',
    Q0: 'Digit counter bit 0 (select A of the MUXes and the decoder)', Q1: 'Digit counter bit 1 (select B)',
    Q0_N: 'Inverse of Q0. Fed back to D so the flip-flop toggles, and clocks the second flip-flop.', Q1_N: 'Inverse of Q1, fed back to its D',
  };
  function netInfo(n) {
    if (NETS[n]) return NETS[n];
    let m;
    if ((m = /^SW(\d)$/.exec(n))) return 'Data switch ' + m[1] + ' (up = 1). ' + (+m[1] >= 4 ? 'Bit ' + (m[1] - 4) + ' of the left digit of the pair (DS1 or DS3).' : 'Bit ' + m[1] + ' of the right digit of the pair (DS2 or DS4).');
    if ((m = /^N(\d)([A-D])$/.exec(n))) return 'Stored digit ' + m[1] + ' (shown on DS' + m[1] + '), bit ' + m[2] + ' (value ' + (1 << 'ABCD'.indexOf(m[2])) + ')';
    if ((m = /^BCD_([A-D])$/.exec(n))) return 'BCD bit ' + m[1] + ' (value ' + (1 << 'ABCD'.indexOf(m[1])) + ') of the digit being shown right now. ROM address A' + 'ABCD'.indexOf(m[1]) + '.';
    if ((m = /^COM(\d)$/.exec(n))) return 'Common cathode of DS' + m[1] + '. Low = this display is on.';
    if ((m = /^ROM_([a-g])$/.exec(n))) return 'Segment ' + m[1] + ' from the ROM, before its 1 kΩ resistor. High = lit.';
    if ((m = /^SEG_([a-g])$/.exec(n))) return 'Segment ' + m[1] + ' of all four displays, after the 1 kΩ resistor. Shared: only the display whose cathode is low lights it.';
    return '';
  }
  const CLASSES = [
    { id: 'vcc', label: '+5 V', color: '#e03131', wire: 'Red' },
    { id: 'gnd', label: 'Ground', color: '#23272e', wire: 'Black' },
    { id: 'in', label: 'Switches, pulsers, clock', color: '#f2c200', wire: 'Yellow' },
    { id: 'reg', label: 'Stored digits', color: '#1c7ed6', wire: 'Blue' },
    { id: 'sel', label: 'Counter and cathodes', color: '#2f9e44', wire: 'Green' },
    { id: 'bcd', label: 'BCD to ROM', color: '#f76707', wire: 'Orange' },
    { id: 'seg', label: 'Segments', color: '#f1f3f5', wire: 'White' },
  ];
  CLASSES.forEach(c => { c.bg = c.color; });
  const PASSIVE = {
    res: { name: 'Resistor, 1 kΩ (brown black red)', note: 'Limits the segment current. One per segment, shared by all four displays because only one display is on at a time.' },
    seg7: { name: '7-segment display, common cathode, 0.56 inch', note: 'Decimal point at the bottom right. Pin 1 is bottom left. Pins 3 and 8 are the common cathode; pin 8 is wired.' },
    term: { name: 'Trainer terminal' },
  };
  // guided walkthrough: run = actions, focus = what to highlight
  const TOUR = [
    { title: 'The idea', body: 'Four displays share one set of segment wires. Only one display is switched on at a time, and the circuit cycles through them faster than the eye can follow. So one BCD to 7-segment converter (the ROM) serves all four digits.',
      focus: { parts: ['DS1', 'DS2', 'DS3', 'DS4', 'U1'], nets: [] }, run: [['clock', 1000]] },
    { title: 'Typing the number in', body: 'The trainer has 8 switches, so the digits go in two at a time. Set SW7-SW4 to digit 1 and SW3-SW0 to digit 2, then press pulser A: U6 and U7 store them. Watch: 5 and 8 go in.',
      focus: { parts: ['U6', 'U7', 'PA', 'SW0', 'SW1', 'SW2', 'SW3', 'SW4', 'SW5', 'SW6', 'SW7'], nets: ['PULSE_A'] }, run: [['digits', 5, 8], ['pulse', 'PA']] },
    { title: 'Second pair', body: 'Now digit 3 on SW7-SW4 and digit 4 on SW3-SW0, and pulser B. U8 and U9 store 2 and 3. Changing the switches afterwards changes nothing until a pulser is pressed again.',
      focus: { parts: ['U8', 'U9', 'PB'], nets: ['PULSE_B'] }, run: [['digits', 2, 3], ['pulse', 'PB']] },
    { title: 'Slow the clock down', body: 'At 1 Hz you can see what really happens: one display at a time. The 74LS74 counts 00, 01, 10, 11 on the pulse generator clock.',
      focus: { parts: ['U2', 'TCLK'], nets: ['CLK', 'Q0', 'Q1', 'Q0_N', 'Q1_N'] }, run: [['clock', 1]] },
    { title: 'Picking the digit', body: 'Q1 Q0 select one of four inputs on each 74LS153 section. Four sections, one per BCD bit, so the 4-bit digit of the display whose turn it is arrives at the ROM address.',
      focus: { parts: ['U3', 'U4'], nets: ['Q0', 'Q1', 'BCD_A', 'BCD_B', 'BCD_C', 'BCD_D'] }, run: [] },
    { title: 'The ROM is the converter', body: 'Address = BCD digit, data = segment pattern. For 5 the ROM outputs 6D hex = 110 1101: segments a, c, d, f, g. No 7447 or other decoder chip anywhere.',
      focus: { parts: ['U1', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7'], nets: ['BCD_A', 'BCD_B', 'BCD_C', 'BCD_D'] }, run: [] },
    { title: 'Choosing the display', body: 'The same Q1 Q0 drive the 74LS139. It pulls exactly one cathode low, so only that display lights the pattern. 00 = DS1 ... 11 = DS4.',
      focus: { parts: ['U5', 'DS1', 'DS2', 'DS3', 'DS4'], nets: ['COM1', 'COM2', 'COM3', 'COM4'] }, run: [] },
    { title: 'Back to full speed', body: 'At 1 kHz each display is on for 1 ms out of every 4, about 250 times a second. The eye blends it into a steady 5823.',
      focus: { parts: [], nets: [] }, run: [['clock', 1000]] },
  ];
  return { TYPES, ROLES, NETS, netInfo, CLASSES, PASSIVE, TOUR };
})();
