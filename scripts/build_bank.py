#!/usr/bin/env python
"""Compile data/cards/*.json into a single bank.json the website can read.
Run with: python -I scripts/build_bank.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CARDS = ROOT / "data" / "cards"

FACETS = ("physical", "binding", "metabolism", "use", "watch", "seen_in")

bank = [json.loads(p.read_text()) for p in sorted(CARDS.glob("*.json"))]
(ROOT / "bank.json").write_text(json.dumps(bank, indent=2, ensure_ascii=False) + "\n")
print(f"bank.json: {len(bank)} cards")

# Every card should carry faceted med-chem notes. The site still falls back to
# the prose, so this is a warning and not an error - but a card that reaches the
# deck without facets is unfinished. See step 3 of the integrate-cards skill.
flat = [c["id"] for c in bank if not any((c.get("med_chem") or {}).get(f) for f in FACETS)]
if flat:
    print(f"WARNING: {len(flat)} card(s) have no med_chem facets:")
    for i in range(0, len(flat), 6):
        print("   " + "  ".join(flat[i:i + 6]))
