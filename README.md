# ROM-Based 4-Digit 7-Segment Display

[![Checks](https://github.com/abdulhannanahsan0/rom-7segment-display/actions/workflows/test.yml/badge.svg)](https://github.com/abdulhannanahsan0/rom-7segment-display/actions/workflows/test.yml)

A multiplexed four-digit display that uses an EEPROM lookup table in place of a BCD-to-7-segment decoder chip such as the 74LS47. It was the open-ended lab for EE-221 Digital Logic Design at NUST, designed in December 2026 with Abdul Rehman ([@abd-952007](https://github.com/abd-952007)), Group 2. The layout and logic were verified in simulation first, and the circuit was then built and run on the lab trainer on 8 December 2026.

<img src="docs/guide-3d.png" alt="3D build guide showing the display on three trainer breadboard strips" width="100%">

The interactive 3D guide routes every wire and simulates the circuit live.

## Built on the lab trainer

| | | |
|---|---|---|
| <img src="docs/img/trainer-top.jpg" alt="The display circuit on the lab trainer showing 1209" width="100%"> | <img src="docs/img/trainer-front.jpg" alt="The display circuit showing 5823, front view" width="100%"> | <img src="docs/img/trainer-angle.jpg" alt="The display circuit showing 5823, side view" width="100%"> |
| `1209` loaded from the data switches | `5823`, front | `5823`, from the side |

<img src="docs/img/demo.gif" alt="New digits loaded from the data switches appear on the four displays" width="320">

New digits set on the data switches and loaded with the pulsers. Full clips, no sound: [loading digits, 37 s](docs/img/demo-1.mp4) · [loading digits, 91 s](docs/img/demo-2.mp4)

The two pulser switches load two digits each from SW7–SW0 into the 74163 registers. Every digit on the displays is decoded by the AT28C256 lookup table; there is no 74LS47 on the board.

## The idea

The usual way to drive a 7-segment display from BCD is a 74LS47/48 decoder. Here that decoder is replaced by a truth table stored in an AT28C256 EEPROM: the BCD digit is the address, and the byte at that address is the segment pattern. (A 74LS139 2-to-4 decoder is still used, but only to select which display is lit.)

| BCD (address) | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10–15 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Data `gfedcba` | `3F` | `06` | `5B` | `4F` | `66` | `6D` | `7D` | `07` | `7F` | `6F` | `00` (blank) |

A ROM can show any glyph, so changing the font (for example, the tails on 6 and 9) or adding hex letters means reprogramming the chip, not rewiring it. Invalid BCD codes simply blank the display.

## Architecture

```mermaid
flowchart LR
    SW[8 data switches] --> R12[74163 × 2<br/>digits 1–2]
    SW --> R34[74163 × 2<br/>digits 3–4]
    PA[Pulser A] --> R12
    PB[Pulser B] --> R34
    R12 & R34 --> MUX[74LS153 × 2<br/>4-to-1 mux, 4 bits]
    CLK[Clock] --> CNT[74LS74<br/>2-bit counter]
    CNT --> MUX
    CNT --> DEC[74LS139<br/>cathode select]
    MUX -- BCD --> ROM[(AT28C256<br/>BCD → segments)]
    ROM --> RES[7 × 1 kΩ]
    RES --> DSP[4 × common-cathode<br/>7-segment]
    DEC --> DSP
```

1. **Load.** Eight switches set two BCD digits. Pulser A loads digits 1–2 and Pulser B loads digits 3–4 into four 74163 registers.
2. **Scan.** A 2-bit counter (74LS74) selects one digit at a time. The 74LS153 pair routes that digit's 4 bits to the ROM, and the 74LS139 grounds that display's cathode.
3. **Decode.** The ROM outputs the segment pattern, which goes through 7 shared resistors to all four displays. Only the selected display lights, and at about 1 kHz persistence of vision shows all four.

## Verification

| Check | What it proves |
|---|---|
| `tools/make_rom.py --check` | The committed `.bin`/`.hex` match the segment table exactly |
| `guide/gen_layout.py` | Places every part on the breadboards, routes every wire, then **re-extracts the netlist from the holes** and confirms it matches the design. No wire touches a part or another wire |
| `guide/test.js` | Simulates the routed circuit and checks the right number appears on every digit: **28/28** |

All three run in CI on every push.

## Repository layout

```
├── bcd7seg_rom.bin / .hex   ROM image (32 KB) for the AT28C256
├── tools/make_rom.py        generates and checks the image from the segment table
├── PROTEUS.md               complete schematic as a net-label table, plus a test procedure
├── docs/img/                photos and video clips of the circuit built on the lab trainer
└── guide/
    ├── oel-guide.html       interactive 3D build guide (single file, works offline)
    ├── gen_layout.py        netlist, placement, routing and re-extraction
    ├── route3d.py           3D wire router
    ├── test.js              logic simulation of the routed board
    └── src/                 Three.js scene, simulator and UI
```

## Try it

```bash
git clone https://github.com/abdulhannanahsan0/rom-7segment-display
cd rom-7segment-display
python3 tools/make_rom.py --check     # see the segment table
xdg-open guide/oel-guide.html         # 3D guide: drag to rotate, "Live signals" to simulate
```

To build it, program `bcd7seg_rom.bin` into an AT28C256 with any EEPROM programmer (an Arduino-based one is in [ttl-attendance-system](https://github.com/abdulhannanahsan0/ttl-attendance-system)), then follow the guide step by step. [PROTEUS.md](PROTEUS.md) has the schematic for simulating it in Proteus.

## Bill of materials

| Qty | Part | Role |
|---|---|---|
| 1 | AT28C256 EEPROM | BCD → 7-segment lookup |
| 4 | 74163 | digit registers |
| 2 | 74LS153 | 4-bit digit mux |
| 1 | 74LS74 | 2-bit scan counter |
| 1 | 74LS139 | cathode select |
| 4 | common-cathode 7-segment | display |
| 7 | 1 kΩ | segment current limit |

## Tools and credits

Designed with Abdul Rehman ([@abd-952007](https://github.com/abd-952007)), Group 2, for the EE-221 open-ended lab at NUST. Schematic and simulation in Proteus. The ROM generator, the layout router and the 3D guide are Python and JavaScript; three.js is bundled under its own licence (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

## License

MIT. See [LICENSE](LICENSE).
