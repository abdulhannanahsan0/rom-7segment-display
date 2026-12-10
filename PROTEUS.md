# OEL in Proteus: 4-digit display with a ROM as the BCD to 7-segment converter

Group 2. This is the circuit in the 3D guide, drawn with **net labels**: every pin gets a short wire stub with a label, and pins with the same label are joined. Use exactly these label names; they match the 3D guide, so you can compare the two.

Digital chips in Proteus have hidden power pins. You do not wire VCC or GND to the chips themselves, only the tie-offs listed below.

## 1. Parts (press P, then search for the name)

| Ref | Search for | Notes |
|---|---|---|
| U1 | `27256` | EPROM model standing in for the AT28C256. Set **Image File** to `bcd7seg_rom.bin` (full path). |
| U2 | `74LS74` | Placed as one part; Proteus shows it as U2:A and U2:B |
| U3, U4 | `74LS153` | |
| U5 | `74LS139` | Placed as one part; only U5:A is used |
| U6, U7, U8, U9 | `74LS163` | If it is missing, use `74LS161`: with /LOAD low it behaves the same here |
| R1-R7 | `RES` | 1k |
| DS1-DS4 | `7SEG-COM-CATHODE` | Set **ION** to `1mA` on each, see section 5 |
| SW0-SW7 | `LOGICSTATE` | Debugging Tools. Click to flip 0/1. These are the trainer switches |
| PA, PB | `LOGICSTATE` | Pulsers A and B. Click 0 → 1 to load (the rising edge loads), then click back to 0 |
| CLK | `DCLOCK` | Generator Mode (the circle icon on the left toolbar). Frequency 1kHz, or 2Hz to watch it scan |

Power and ground: use the **POWER** and **GROUND** terminals (Terminals Mode).

## 2. Inputs

| Part | Label on its output |
|---|---|
| SW0 ... SW7 | `SW0` ... `SW7` |
| PA | `PULSE_A` |
| PB | `PULSE_B` |
| CLK generator | `CLK` |

## 3. Chips, pin by pin

Pin names in brackets are as printed on the Proteus symbol. "/" means active low (drawn with a bar over it).

### U6-U9: 74LS163 registers (one digit each)

Same for all four: pin 1 (/CLR or /MR) → **POWER**. Pins 7 (ENP), 9 (/LOAD) and 10 (ENT) → **GROUND**. Pin 15 (RCO): leave unconnected.

| Pin | Name | U6 (DS1) | U7 (DS2) | U8 (DS3) | U9 (DS4) |
|---|---|---|---|---|---|
| 2 | CLK | PULSE_A | PULSE_A | PULSE_B | PULSE_B |
| 3 | A (D0/P0) | SW4 | SW0 | SW4 | SW0 |
| 4 | B (D1/P1) | SW5 | SW1 | SW5 | SW1 |
| 5 | C (D2/P2) | SW6 | SW2 | SW6 | SW2 |
| 6 | D (D3/P3) | SW7 | SW3 | SW7 | SW3 |
| 14 | QA (Q0) | N1A | N2A | N3A | N4A |
| 13 | QB (Q1) | N1B | N2B | N3B | N4B |
| 12 | QC (Q2) | N1C | N2C | N3C | N4C |
| 11 | QD (Q3) | N1D | N2D | N3D | N4D |

### U2: 74LS74 digit counter

| Pin | Name | Label |
|---|---|---|
| 1, 4, 10, 13 | /CLR1, /PRE1, /PRE2, /CLR2 | **POWER** |
| 3 | CLK1 | CLK |
| 2 | D1 | Q0_N |
| 5 | Q1 | Q0 |
| 6 | /Q1 | Q0_N |
| 11 | CLK2 | Q0_N |
| 12 | D2 | Q1_N |
| 9 | Q2 | Q1 |
| 8 | /Q2 | Q1_N |

### U3 and U4: 74LS153 multiplexers

| Pin | Name | U3 | U4 |
|---|---|---|---|
| 14 | A (select) | Q0 | Q0 |
| 2 | B (select) | Q1 | Q1 |
| 1, 15 | /1G, /2G (enables) | **GROUND** | **GROUND** |
| 6 | 1C0 | N1A | N1C |
| 5 | 1C1 | N2A | N2C |
| 4 | 1C2 | N3A | N3C |
| 3 | 1C3 | N4A | N4C |
| 7 | 1Y | BCD_A | BCD_C |
| 10 | 2C0 | N1B | N1D |
| 11 | 2C1 | N2B | N2D |
| 12 | 2C2 | N3B | N3D |
| 13 | 2C3 | N4B | N4D |
| 9 | 2Y | BCD_B | BCD_D |

### U5: 74LS139 display select

| Pin | Name | Label |
|---|---|---|
| 1 | /1G (1E) | **GROUND** |
| 2 | 1A | Q0 |
| 3 | 1B | Q1 |
| 4 | /1Y0 | COM1 |
| 5 | /1Y1 | COM2 |
| 6 | /1Y2 | COM3 |
| 7 | /1Y3 | COM4 |
| 15 | /2G (2E) | **POWER** (second half off) |
| 13, 14 | 2B, 2A | **GROUND** |

### U1: 27256 ROM

| Pin name | Label |
|---|---|
| A0 | BCD_A |
| A1 | BCD_B |
| A2 | BCD_C |
| A3 | BCD_D |
| A4 ... A14 (11 pins) | **GROUND** |
| /CE, /OE | **GROUND** |
| VPP | **POWER** |
| D0 | ROM_a |
| D1 | ROM_b |
| D2 | ROM_c |
| D3 | ROM_d |
| D4 | ROM_e |
| D5 | ROM_f |
| D6 | ROM_g |
| D7 | leave unconnected |

The real AT28C256 has /WE on pin 27 (tied to +5 V) and A14 on pin 1. The Proteus 27256 has VPP on pin 1 and A14 on pin 27. Only the breadboard follows the AT28C256 pinout; in Proteus, wire by pin name.

### R1-R7 and the displays

| Resistor | Left end | Right end |
|---|---|---|
| R1 | ROM_a | SEG_a |
| R2 | ROM_b | SEG_b |
| R3 | ROM_c | SEG_c |
| R4 | ROM_d | SEG_d |
| R5 | ROM_e | SEG_e |
| R6 | ROM_f | SEG_f |
| R7 | ROM_g | SEG_g |

Each display DS1-DS4: pins A-G → `SEG_a` ... `SEG_g` (all four displays share them). DP is left unconnected. The common (cathode) pin is `COM1` on DS1, `COM2` on DS2, `COM3` on DS3 and `COM4` on DS4.

## 4. Testing it (number 5823)

1. Press Play. The displays show whatever the registers start with (usually 0 in Proteus; random on the real chips).
2. Set SW7-SW4 to 0101 and SW3-SW0 to 1000. Click PA to 1, then back to 0. DS1 and DS2 show 5 and 8.
3. Set SW7-SW4 to 0010 and SW3-SW0 to 0011. Click PB to 1, then back to 0. The displays read **5823**.
4. Set DCLOCK to 2 Hz and watch one display at a time, DS1 to DS4.

## 5. If the displays stay dark or flicker

- **ION.** Proteus lights a segment only when its current is above the display's **ION** property (default 10 mA). Through 1 kΩ a segment gets about 3 mA, so set ION to 1 mA on each display. The real displays are fine at 3 mA.
- **Flicker.** At 1 kHz Proteus redraws more slowly than the displays switch, so you may see flicker or only some digits lit at a time. That is the animation, not the circuit. To show all four digits at once in the screenshot, pause the simulation at different moments, or use 2 Hz and explain the scanning.
- **ROM.** If every display is blank, check U1's Image File path. Open the simulation log: "cannot open file" means the path is wrong.

## 6. Check it against the 3D guide

When the drawing is done, use **Tools → Netlist Compiler** (format SDF). Send me the netlist and I'll run it through the same logic checks as the 3D guide (28 checks).
