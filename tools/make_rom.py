#!/usr/bin/env python3
"""Generate (or check) the AT28C256 image that turns a BCD digit into 7-segment drive.

Address A3..A0 = BCD digit, A14..A4 tied low. Data D0..D6 = segments a..g (1 = lit,
common-cathode), D7 unused. Codes 10-15 and every other address read 00 (blank).

  python3 tools/make_rom.py            write bcd7seg_rom.bin and bcd7seg_rom.hex
  python3 tools/make_rom.py --check    verify the committed files, exit 1 on mismatch
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SIZE = 32 * 1024  # AT28C256

# Which segments light for each digit (6 and 9 drawn with tails).
DIGITS = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"]


def segment_byte(segments: str) -> int:
    return sum(1 << "abcdefg".index(s) for s in segments)


def build_image() -> bytes:
    image = bytearray(SIZE)
    for digit, segments in enumerate(DIGITS):
        image[digit] = segment_byte(segments)
    return bytes(image)


def intel_hex(data: bytes) -> str:
    """Intel HEX of the first non-blank 16-byte record plus EOF (what the programmer needs)."""
    rec = data[:16]
    body = bytes([len(rec), 0, 0, 0]) + rec
    checksum = (-sum(body)) & 0xFF
    return ":" + (body + bytes([checksum])).hex().upper() + "\n:00000001FF\n"


def main() -> int:
    image = build_image()
    bin_path, hex_path = ROOT / "bcd7seg_rom.bin", ROOT / "bcd7seg_rom.hex"
    if "--check" in sys.argv:
        ok = bin_path.read_bytes() == image and hex_path.read_text() == intel_hex(image)
        for d in range(10):
            print(f"  {d} -> 0x{image[d]:02X}  {DIGITS[d]}")
        print("ROM image OK" if ok else "ROM image MISMATCH")
        return 0 if ok else 1
    bin_path.write_bytes(image)
    hex_path.write_text(intel_hex(image))
    print(f"wrote {bin_path.name} ({len(image)} bytes) and {hex_path.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
