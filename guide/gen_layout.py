#!/usr/bin/env python3
"""Breadboard layout for the EE-221 OEL: 4-digit multiplexed display, BCD to 7-segment by an AT28C256 lookup table.

1. Builds the intended netlist (pin numbers from the datasheets).
2. Places every part on 3 breadboards plus the trainer panel and routes every wire hole to hole.
3. Re-extracts the netlist from the holes and wires and checks it equals the intended one.
4. Writes layout.json for the interactive guide (the logic check runs in node: test.js).
Layout engine shared with github.com/abdulhannanahsan0/ttl-attendance-system (guide/gen_layout.py).
"""
import json
import route3d
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent

# ---------------------------------------------------------------- pin maps (name -> pin number), gate prefix "X:"
PINMAP = {
    "74LS74": {"A": {"R": 1, "D": 2, "CLK": 3, "S": 4, "Q": 5, "$Q$": 6},
               "B": {"R": 13, "D": 12, "CLK": 11, "S": 10, "Q": 9, "$Q$": 8}, "": {"GND": 7, "VCC": 14}},
    "74LS153": {"": {"1G": 1, "B": 2, "1C3": 3, "1C2": 4, "1C1": 5, "1C0": 6, "1Y": 7, "GND": 8, "2Y": 9,
                     "2C0": 10, "2C1": 11, "2C2": 12, "2C3": 13, "A": 14, "2G": 15, "VCC": 16}},
    "74LS139": {"1": {"G": 1, "A": 2, "B": 3, "Y0": 4, "Y1": 5, "Y2": 6, "Y3": 7},
                "2": {"Y3": 9, "Y2": 10, "Y1": 11, "Y0": 12, "B": 13, "A": 14, "G": 15}, "": {"GND": 8, "VCC": 16}},
    "74163": {"": {"CLR": 1, "CLK": 2, "A": 3, "B": 4, "C": 5, "D": 6, "ENP": 7, "GND": 8, "LOAD": 9, "ENT": 10,
                   "QD": 11, "QC": 12, "QB": 13, "QA": 14, "RCO": 15, "VCC": 16}},
    "AT28C256": {"": {"A14": 1, "A12": 2, "A7": 3, "A6": 4, "A5": 5, "A4": 6, "A3": 7, "A2": 8, "A1": 9, "A0": 10,
                      "D0": 11, "D1": 12, "D2": 13, "GND": 14, "D3": 15, "D4": 16, "D5": 17, "D6": 18, "D7": 19,
                      "$CE$": 20, "A10": 21, "$OE$": 22, "A11": 23, "A9": 24, "A8": 25, "A13": 26, "$WE$": 27,
                      "VCC": 28}},
}
NPINS = {"74LS74": 14, "74LS153": 16, "74LS139": 16, "74163": 16, "AT28C256": 28}
SIMTYPE = {"AT28C256": "27256"}
LABEL = {"$Q$": "/Q", "R": "/CLR", "S": "/PRE", "$CE$": "/CE", "$OE$": "/OE", "$WE$": "/WE", "CLR": "/CLR",
         "LOAD": "/LOAD", "1G": "/1G", "2G": "/2G", "G": "/G", "Y0": "/Y0", "Y1": "/Y1", "Y2": "/Y2", "Y3": "/Y3",
         "D0": "I/O0", "D1": "I/O1", "D2": "I/O2", "D3": "I/O3", "D4": "I/O4", "D5": "I/O5", "D6": "I/O6",
         "D7": "I/O7"}
ICS = {"U1": "AT28C256", "U2": "74LS74", "U3": "74LS153", "U4": "74LS153", "U5": "74LS139",
       "U6": "74163", "U7": "74163", "U8": "74163", "U9": "74163"}


# ---------------------------------------------------------------- 1. intended netlist
def build_netlist():
    c = {}
    c["U2"] = {"A:CLK": "CLK", "A:D": "Q0_N", "A:$Q$": "Q0_N", "A:Q": "Q0", "A:R": "VCC", "A:S": "VCC",
               "B:CLK": "Q0_N", "B:D": "Q1_N", "B:$Q$": "Q1_N", "B:Q": "Q1", "B:R": "VCC", "B:S": "VCC"}
    for ref, bits in (("U3", "AB"), ("U4", "CD")):
        m = {"A": "Q0", "B": "Q1", "1G": "GND", "2G": "GND", "1Y": "BCD_" + bits[0], "2Y": "BCD_" + bits[1]}
        for k in range(4):
            m[f"1C{k}"] = f"N{k + 1}{bits[0]}"
            m[f"2C{k}"] = f"N{k + 1}{bits[1]}"
        c[ref] = m
    c["U5"] = {"1:G": "GND", "1:A": "Q0", "1:B": "Q1", "2:A": "GND", "2:B": "GND", "2:G": "VCC"}
    for k in range(4):
        c["U5"][f"1:Y{k}"] = f"COM{k + 1}"
    for ref, d, sw0, clk in (("U6", 1, 4, "PULSE_A"), ("U7", 2, 0, "PULSE_A"),
                             ("U8", 3, 4, "PULSE_B"), ("U9", 4, 0, "PULSE_B")):
        m = {"CLR": "VCC", "LOAD": "GND", "ENP": "GND", "ENT": "GND", "CLK": clk}
        for i, x in enumerate("ABCD"):
            m[x] = f"SW{sw0 + i}"
            m["Q" + x] = f"N{d}{x}"
        c[ref] = m
    m = {"$CE$": "GND", "$OE$": "GND", "$WE$": "VCC"}
    for i, x in enumerate("ABCD"):
        m[f"A{i}"] = "BCD_" + x
    for i in range(4, 15):
        m[f"A{i}"] = "GND"
    for i, s in enumerate("abcdefg"):
        m[f"D{i}"] = "ROM_" + s
    c["U1"] = m

    pin, names = {}, {}
    for ref, typ in ICS.items():
        gm = PINMAP[typ]
        for g, mm in gm.items():
            for name, num in mm.items():
                names[(ref, num)] = (g + ":" if g and len(gm) > 2 else "") + LABEL.get(name, name)
        for key, net in c[ref].items():
            g, _, name = key.rpartition(":")
            pin[(ref, gm[g][name])] = net
        pin[(ref, gm[""]["VCC"])] = "VCC"
        pin[(ref, gm[""]["GND"])] = "GND"
    return dict(ICS), pin, names


# ---------------------------------------------------------------- 2. boards and placement
BOARDS = [  # name, title, grid position (column, row)
    ("A", "Number registers (4 × 74163)", 0, 0), ("B", "Digit select and ROM", 0, 1),
    ("C", "Resistors and displays", 0, 2), ("P", "Trainer panel", 0, 3),
]
BI = {b[0]: i for i, b in enumerate(BOARDS)}
PANEL = BI["P"]
NCOL = 63
TOP, BOT = "abcde", "fghij"
RAILS = ("T+", "T-", "B+", "B-")
ROWY = {"T+": 4.0, "T-": 6.54, "a": 12.4, "b": 14.94, "c": 17.48, "d": 20.02, "e": 22.56, "f": 30.18,
        "g": 32.72, "h": 35.26, "i": 37.8, "j": 40.34, "B+": 46.2, "B-": 48.74}
BW, BH, PX, PY = 165.1, 54.6, 171.0, 60.0


def rail_cols():
    return [c for c in range(3, 62) if (c - 3) % 6 != 5]


def hole_xy(h):
    b, col, row = h
    _, _, gx, gy = BOARDS[b]
    return gx * PX + 3.8 + (col - 1) * 2.54, gy * PY + ROWY[row]


class Layout:
    def __init__(self, ics, pin, names):
        self.ics, self.pin, self.names = ics, pin, names
        self.used, self.parts, self.partpins, self.net_of = {}, [], {}, {}
        self.wires, self.strip_net, self.internal = [], {}, []

    def take(self, hole, what):
        assert hole not in self.used, f"hole {hole} used by {self.used[hole]} and {what}"
        assert 1 <= hole[1] <= NCOL, hole
        self.used[hole] = what
        return hole

    @staticmethod
    def strip(hole):
        b, col, row = hole
        if row in RAILS:
            return ("rail", row[1])
        return (b, col, "t" if row in TOP else "b")

    def free_hole(self, strip, prefer):
        b, col, half = strip
        for row in prefer:
            if (b, col, row) not in self.used:
                return (b, col, row)
        raise SystemExit(f"strip {BOARDS[b][0]}{col}{half} is full ({self.strip_net.get(strip)})")

    def free_count(self, strip):
        b, col, half = strip
        return sum((b, col, r) not in self.used for r in (TOP if half == "t" else BOT))

    def rail_hole(self, b, rail, col):
        for c in sorted(rail_cols(), key=lambda c: abs(c - col)):
            if (b, c, rail) not in self.used:
                return (b, c, rail)
        raise SystemExit("rail full")

    def setnet(self, hole, net):
        s = self.strip(hole)
        if s[0] == "rail":
            return
        assert self.strip_net.get(s, net) == net, f"strip {s}: {self.strip_net[s]} vs {net}"
        self.strip_net[s] = net

    def add_part(self, ref, kind, value, board, pins, **geom):
        for pid, label, net, hole in pins:
            self.take(hole, f"{ref}.{pid}")
            self.partpins[(ref, pid)] = hole
            if net:
                self.net_of[(ref, pid)] = net
                self.setnet(hole, net)
        self.parts.append(dict(ref=ref, kind=kind, value=value, board=board,
                               pins=[dict(id=pid, name=label, net=net, hole=hole) for pid, label, net, hole in pins],
                               **geom))

    def ic(self, ref, board, col):
        typ = self.ics[ref]
        n = NPINS[typ]
        wide = typ == "AT28C256"
        rt, rb = ("d", "h") if wide else ("e", "f")
        pins = []
        for p in range(1, n + 1):
            hole = (BI[board], col + p - 1, rb) if p <= n // 2 else (BI[board], col + n - p, rt)
            pins.append((p, self.names.get((ref, p), "NC"), self.pin.get((ref, p)), hole))
        self.add_part(ref, "ic", typ, board, pins, col=col, n=n, wide=wide)

    def display(self, ref, board, col, seg_nets, com):
        order = {1: "e", 2: "d", 3: "COM", 4: "c", 5: "DP", 6: "b", 7: "a", 8: "COM", 9: "f", 10: "g"}
        pins = []
        for p in range(1, 11):
            hole = (BI[board], col + p - 1, "h") if p <= 5 else (BI[board], col + 10 - p, "d")
            name = order[p]
            net = com if p == 8 else seg_nets.get(name)
            pins.append((p, name, net, hole))
        self.add_part(ref, "seg7", "0.56in CC", board, pins, col=col)
        for c in range(col, col + 5):          # the 19 mm body overhangs the rows next to its pins
            for row in "cefgi":
                self.take((BI[board], c, row), f"under {ref}")

    def two(self, ref, kind, value, board, a, b, net_a, net_b, **geom):
        self.add_part(ref, kind, value, board, [(1, geom.pop("l1", "1"), net_a, a), (2, geom.pop("l2", "2"), net_b, b)],
                      **geom)

    def trench(self, ref, kind, value, board, col, net_top, net_bot, **geom):
        b = BI[board]
        self.two(ref, kind, value, board, (b, col, "e"), (b, col, "f"), net_top, net_bot, **geom)

    def terminal(self, ref, label, col, net, what):
        """A trainer output terminal. Its own pin sits under the plate (row e); the wire plugs in at row c."""
        self.add_part(ref, "term", label, "P", [(1, label, net, (PANEL, col, "e"))], col=col, what=what)
        for row in "abd":
            self.take((PANEL, col, row), f"under {ref}")

    def wire(self, a, b, net, kind="signal"):
        self.take(a, f"wire {net}")
        self.take(b, f"wire {net}")
        self.wires.append(dict(a=a, b=b, net=net, kind=kind))

    def power_jumpers(self):
        for s, net in sorted(self.strip_net.items()):
            if net not in ("VCC", "GND") or s[0] == PANEL:
                continue
            b, col, half = s
            hole = self.free_hole(s, "abcd" if half == "t" else "jihg")
            rail = ("T" if half == "t" else "B") + ("+" if net == "VCC" else "-")
            self.wire(hole, self.rail_hole(b, rail, col), net, "power")

    def route(self):
        by_net = defaultdict(list)
        for s, net in self.strip_net.items():
            if net not in ("VCC", "GND"):
                by_net[net].append(s)

        def pos(s):
            b, col, half = s
            return hole_xy((b, col, "c" if half == "t" else "h"))

        def dist(s, t):
            (x1, y1), (x2, y2) = pos(s), pos(t)
            return abs(x1 - x2) + abs(y1 - y2) + (0 if s[0] == t[0] else 40)
        for net in sorted(by_net):
            strips = sorted(by_net[net])
            if len(strips) < 2:
                continue
            cap = {s: self.free_count(s) for s in strips}
            assert all(c >= 1 for c in cap.values()), f"{net}: a strip has no free hole"
            # Prim's spanning tree with a degree limit (= free holes on the strip); grow from the roomiest strip
            start = max(strips, key=lambda s: (cap[s], s))
            tree, deg, edges = [start], defaultdict(int), []
            rest = set(strips) - {start}
            while rest:
                best = None
                for s in tree:
                    if deg[s] >= cap[s]:
                        continue
                    for t in rest:
                        d = dist(s, t) + (30 if cap[t] == 1 and len(rest) > 1 and cap[s] - deg[s] == 1 else 0)
                        if best is None or d < best[0]:
                            best = (d, s, t)
                assert best, f"{net}: cannot route, strips full"
                _, s, t = best
                deg[s] += 1
                deg[t] += 1
                tree.append(t)
                rest.discard(t)
                edges.append((s, t))
            for s, t in edges:
                ha = self.free_hole(s, "cdba" if s[0] == PANEL else "dcba" if s[2] == "t" else "ghij")
                self.take(ha, "tmp")
                hb = self.free_hole(t, "cdba" if t[0] == PANEL else "dcba" if t[2] == "t" else "ghij")
                del self.used[ha]
                self.wire(ha, hb, net)

    def rails(self):
        for b, (name, _, gx, gy) in enumerate(BOARDS):
            if b == PANEL:
                continue
            self.wire((b, 61, "T+"), (b, 61, "B+"), "VCC", "rail")
            self.wire((b, 60, "T-"), (b, 60, "B-"), "GND", "rail")
            for rail in RAILS:      # bridge the gap some boards have in the middle of each rail
                self.wire((b, 31, rail), (b, 33, rail), "VCC" if rail[1] == "+" else "GND", "bridge")
        for b, (name, _, gx, gy) in enumerate(BOARDS):
            for b2, (n2, _, gx2, gy2) in enumerate(BOARDS):
                if PANEL in (b, b2):
                    continue
                if gx2 == gx and gy2 == gy + 1:           # board below
                    self.wire((b, 3, "B+"), (b2, 3, "T+"), "VCC", "rail")
                    self.wire((b, 4, "B-"), (b2, 4, "T-"), "GND", "rail")


PANEL_IO = [  # ref, label, column, net, what it is on the trainer
    ("T5V", "+5V", 4, "VCC", "Trainer +5 V supply terminal"),
    ("TGND", "GND", 8, "GND", "Trainer ground terminal"),
    ("TCLK", "CLOCK", 13, "CLK", "Pulse generator output (TTL). Use the 1 kHz range for the demo, a slow range to watch it scan."),
    ("PA", "PULSER A", 19, "PULSE_A", "Pulser A output (normally low, high while pressed). Loads DS1 and DS2."),
    ("PB", "PULSER B", 26, "PULSE_B", "Pulser B output. Loads DS3 and DS4."),
] + [(f"SW{k}", f"SW{k}", 33 + 4 * (7 - k), f"SW{k}", f"Data switch {k}. Up = 1.") for k in range(7, -1, -1)]


def place(L):
    for ref, label, col, net, what in PANEL_IO:
        L.terminal(ref, label, col, net, what)
    # Board A: the four number registers
    for ref, col in (("U6", 4), ("U7", 19), ("U8", 34), ("U9", 49)):
        L.ic(ref, "A", col)
    # Board B: counter, MUXes, decoder, ROM
    for ref, col in (("U2", 3), ("U3", 13), ("U4", 24), ("U5", 35), ("U1", 47)):
        L.ic(ref, "B", col)
    # Board C: displays and the 7 segment resistors
    segs = {s: "SEG_" + s for s in "abcdefg"}
    for k, col in enumerate((3, 12, 21, 30)):
        L.display(f"DS{k + 1}", "C", col, segs, f"COM{k + 1}")
    for i, s in enumerate("abcdefg"):
        L.trench(f"R{i + 1}", "res", "1k", "C", 44 + 2 * i, "ROM_" + s, "SEG_" + s)
    # trainer supply to the rails of board C (the boards above are fed through the rail jumpers)
    c = BI["C"]
    L.wire((PANEL, 4, "c"), L.rail_hole(c, "B+", 9), "VCC", "feed")
    L.wire((PANEL, 8, "c"), L.rail_hole(c, "B-", 10), "GND", "feed")


# ---------------------------------------------------------------- 3. extract and verify
def extract(L):
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        parent[find(a)] = find(b)
    for hole, what in L.used.items():
        if str(what).startswith("under "):
            continue
        b, col, row = hole
        if row in RAILS:
            union(hole, ("railseg", b, row, 0 if col <= 31 else 1))   # each rail may be split in the middle
        else:
            union(hole, ("strip", b, col, "t" if row in TOP else "b"))
    for w in L.wires:
        union(tuple(w["a"]), tuple(w["b"]))
    return find


def verify(L):
    find = extract(L)
    net_roots, root_net = defaultdict(set), {}
    for (ref, pid), hole in L.partpins.items():
        net = L.net_of.get((ref, pid))
        r = find(hole)
        if net is None:
            continue
        net_roots[net].add(r)
        if root_net.setdefault(r, net) != net:
            raise SystemExit(f"SHORT: {root_net[r]} and {net} joined at {ref}.{pid}")
    for net, roots in net_roots.items():
        if len(roots) != 1:
            raise SystemExit(f"OPEN: net {net} is in {len(roots)} pieces")
    for (ref, pid), hole in L.partpins.items():
        if L.net_of.get((ref, pid)) is None and find(hole) in root_net:
            raise SystemExit(f"NC pin {ref}.{pid} touches {root_net[find(hole)]}")
    for (ref, num), net in L.pin.items():
        assert L.net_of.get((ref, num)) == net, (ref, num, net)
    return find, root_net


def sim_devices(L, find, root_net):
    """Device list for the JS simulator, read back from the breadboard (not from the intended netlist)."""
    dev = {}

    def net(ref, pid):
        h = L.partpins.get((ref, pid))
        n = root_net.get(find(h)) if h else None
        return {"VCC": "+5V"}.get(n, n)
    for part in L.parts:
        ref, kind = part["ref"], part["kind"]
        if kind == "ic":
            typ = part["value"]
            for g, m in PINMAP[typ].items():
                if g == "" and len(PINMAP[typ]) > 1:
                    continue
                name = f"{ref}:{g}" if g else ref
                pins = {pn: net(ref, num) for pn, num in m.items() if pn not in ("VCC", "GND") and net(ref, num)}
                dev[name] = dict(type=SIMTYPE.get(typ, typ), value="", pins=pins)
        elif kind == "res":
            dev[ref] = dict(type="RES", value=part["value"], pins={"1": net(ref, 1), "2": net(ref, 2)})
        elif kind == "term" and part["pins"][0]["net"] not in ("VCC", "GND"):
            dev[ref] = dict(type="CLK" if ref == "TCLK" else "SRC", value="", pins={"Y": net(ref, 1)})
        elif kind == "seg7":
            dev[ref] = dict(type="SEG7CC", value="", pins={p["name"] if p["id"] != 8 else "COM": net(ref, p["id"])
                                                          for p in part["pins"] if p["net"]})
    return dev


# ---------------------------------------------------------------- colours
def net_class(n):
    if n == "VCC":
        return "vcc"
    if n == "GND":
        return "gnd"
    if n.startswith(("SW", "PULSE")) or n == "CLK":
        return "in"
    if n[0] == "N" and n[1:2].isdigit():
        return "reg"
    if n.startswith(("Q0", "Q1", "COM")):
        return "sel"
    if n.startswith("BCD"):
        return "bcd"
    return "seg"


def main():
    ics, pin, names = build_netlist()
    L = Layout(ics, pin, names)
    L.rails()
    place(L)
    L.power_jumpers()
    L.route()
    route3d.L_rail_cols = rail_cols
    moves, stuck = route3d.hidden_holes(L, hole_xy, RAILS, TOP)
    for m in moves:
        print("moved wire", *m)
    for m in stuck:
        print("STUCK", *m)
    find, root_net = verify(L)
    print(f"layout verified: {len(L.parts)} parts, {len(L.wires)} wires, "
          f"{len(set(L.net_of.values()))} nets, no shorts, no opens")
    for i, w in enumerate(L.wires):
        (x1, y1), (x2, y2) = hole_xy(w["a"]), hole_xy(w["b"])
        w["id"] = i
        w["cls"] = net_class(w["net"])
        w["len"] = round(abs(x1 - x2) + abs(y1 - y2), 1)
    if stuck:
        raise SystemExit("stuck wire ends")
    touching = route3d.route_all(L.wires, L.parts, BOARDS, hole_xy,
                                 dict(rowy=ROWY, px=PX, py=PY, bw=BW, bh=BH, ncol=NCOL))
    print(f"routes: all clear of parts, {touching} wire-to-wire touches")
    for p in L.parts:
        for q in p["pins"]:
            q["cls"] = net_class(q["net"]) if q["net"] else None
    data = dict(
        boards=[dict(name=n, title=t, gx=gx, gy=gy, panel=(i == PANEL)) for i, (n, t, gx, gy) in enumerate(BOARDS)],
        geom=dict(ncol=NCOL, rowy=ROWY, bw=BW, bh=BH, px=PX, py=PY, railcols=rail_cols()),
        parts=L.parts, wires=L.wires, sim=sim_devices(L, find, root_net),
        nets={n: net_class(n) for n in sorted(set(L.net_of.values()))},
    )
    (HERE / "layout.json").write_text(json.dumps(data, separators=(",", ":")))
    kinds = defaultdict(int)
    for w in L.wires:
        kinds[w["kind"]] += 1
    print("wires:", dict(kinds), " total length %.1f m" % (sum(w["len"] + 16 for w in L.wires) / 1000))
    return L


if __name__ == "__main__":
    main()
