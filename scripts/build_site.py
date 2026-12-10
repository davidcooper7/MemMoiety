#!/usr/bin/env python
"""Assemble the static flashcard site into _site/ (what GitHub Pages serves).

  site/*                 -> _site/
  bank.json              -> _site/bank.json
  assets/structures/*    -> _site/assets/structures/

Run with: python -I scripts/build_site.py
Preview:  python -m http.server -d _site 8000
Run build_bank.py first so bank.json is current.
"""
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"

shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(ROOT / "site", OUT)
shutil.copy2(ROOT / "bank.json", OUT / "bank.json")
shutil.copytree(ROOT / "assets" / "structures", OUT / "assets" / "structures")
print(f"built {OUT.relative_to(ROOT)}/")
