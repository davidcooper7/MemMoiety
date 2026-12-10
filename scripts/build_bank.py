#!/usr/bin/env python
"""Compile data/cards/*.json into a single bank.json the website can read.
Run with: python -I scripts/build_bank.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CARDS = ROOT / "data" / "cards"

bank = [json.loads(p.read_text()) for p in sorted(CARDS.glob("*.json"))]
(ROOT / "bank.json").write_text(json.dumps(bank, indent=2, ensure_ascii=False) + "\n")
print(f"bank.json: {len(bank)} cards")
