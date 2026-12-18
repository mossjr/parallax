#!/usr/bin/env python3
"""Demo 7 'earlier objects stay in view' oracle (plan section 30).
Written from Arjun's brief, not from the app. For a step i drawn with its object at
cur_px pixels, every earlier object j must be drawn at cur_px * size_j / size_i
(true scale, same zoom). Below 2 px it must be a tick; at most the last 4 labels shown.
Sizes are the cited extents (m) from my own table (oracle.py ranges), not read from src/.
usage: relative.py expect STEP_INDEX CURRENT_PX    |    relative.py check DUMP.json
DUMP.json = list of {step:int, cur_px:float, objs:[{id, px, tick:bool, label:bool, x:float}], cur_x:float}"""
import json, sys
STEPS = [("person",1.75),("car",1.435),("bus",4.42),("statue",92.99),("tree",115.5192),("eiffel",330),
 ("burj",828),("everest",8848.86),("airliner",10668),("trench",10935),("concorde",18288),("jump",41422),
 ("karman",100000),("iss",402336),("us",4654222.848),("earth-moon",16216817.6),("earth-moon-distance",392508408.8)]
TICK_PX, LABELS = 2.0, 4
def expect(i, cur_px):
    cur = STEPS[i][1]
    return [(n, cur_px*s/cur, cur_px*s/cur < TICK_PX) for n, s in STEPS[:i]]
def check(path):
    bad = 0; n = 0
    for d in json.load(open(path)):
        i = d["step"]; exp = {n_: (px, t) for n_, px, t in expect(i, d["cur_px"])}
        got = {o["id"]: o for o in d["objs"]}
        if set(got) != set(exp): print("step", i, "ids differ:", sorted(set(exp)^set(got))); bad += 1
        for k, (px, t) in exp.items():
            o = got.get(k)
            if not o: continue
            n += 1
            if t != o["tick"] and abs(px - TICK_PX) > 0.5: print("step", i, k, "tick flag", o["tick"], "expected", t); bad += 1
            elif not t and abs(o["px"]-px) > max(1.0, 0.01*px): print("step", i, k, "px", o["px"], "expected", round(px,2)); bad += 1
            if o["x"] >= d["cur_x"]: print("step", i, k, "is not left of the current object"); bad += 1
        if sum(1 for o in d["objs"] if o["label"]) > LABELS: print("step", i, "more than", LABELS, "labels"); bad += 1
    print("checked", n, "relative sizes;", "FAIL" if bad else "PASS", bad, "problems"); return bad
if __name__ == "__main__":
    if sys.argv[1] == "expect":
        for r in expect(int(sys.argv[2]), float(sys.argv[3])): print("%-20s %12.4f px %s" % (r[0], r[1], "tick" if r[2] else ""))
    else: sys.exit(1 if check(sys.argv[2]) else 0)
