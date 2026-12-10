#!/usr/bin/env python
"""Triage the cards waiting in the drop folder's new-cards/. Report only; writes nothing.

Run with: .venv/bin/python -I scripts/triage_cards.py [--drop DIR]

For each new-cards/<id>.json it checks: valid JSON, id matches filename, id is in
master_list, not already integrated, field set (mined or full format), class equals
the master_list class, generic SMILES parses, related_groups are known ids, and
(full format only) example SMILES / smarts / example-in-example_drugs.
"""
import argparse
import json
import os
import pathlib

from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_DROP = os.environ.get(
    "MEMMOIETY_DROP", "/mnt/c/Users/backs/OneDrive - biagoninc.com/MemMoietyFiles")

MINED = ["id", "name", "synonyms", "class", "smiles", "pronunciation", "what_it_is",
         "disambiguation", "med_chem_notes", "related_groups", "mnemonic", "needs_review"]
ENRICH = ["example", "example_drugs", "smarts", "canonical_smiles"]


def check(path, master, existing, integrated):
    issues, info = [], []
    try:
        c = json.loads(path.read_text())
    except Exception as e:  # noqa: BLE001
        return "ERROR", [f"invalid JSON: {e}"], []
    cid = c.get("id")
    if cid != path.stem:
        issues.append(f"id {cid!r} != filename {path.stem!r}")
    if cid not in master:
        issues.append("id not in master_list")
    if cid in existing:
        info.append("ALREADY in data/cards (duplicate)")
    elif cid in integrated:
        info.append("ALREADY listed in integrated.json")

    keys = set(c)
    if keys == set(MINED):
        fmt = "mined"
    elif keys == set(MINED) | set(ENRICH):
        fmt = "full"
    else:
        fmt = "other"
        missing = sorted(set(MINED) - keys)
        extra = sorted(keys - set(MINED) - set(ENRICH))
        if missing:
            issues.append(f"missing fields {missing}")
        if extra:
            issues.append(f"unexpected fields {extra}")
    info.append(f"format={fmt}")

    want_cls = master.get(cid, {}).get("class")
    if want_cls and c.get("class") != want_cls:
        issues.append(f"class {c.get('class')!r} -> should be {want_cls!r}")

    mol = Chem.MolFromSmiles(c.get("smiles") or "")
    if mol is None:
        issues.append(f"generic SMILES does not parse: {c.get('smiles')!r}")
    else:
        info.append(f"smiles={Chem.MolToSmiles(mol)}")

    bad_rel = [r for r in c.get("related_groups", []) if r not in master]
    if bad_rel:
        issues.append(f"related_groups not in master_list: {bad_rel}")
    if c.get("needs_review") is not True:
        issues.append("needs_review is not true")
    for f in ("name", "what_it_is", "disambiguation", "med_chem_notes", "mnemonic", "pronunciation"):
        if not str(c.get(f) or "").strip():
            issues.append(f"empty {f}")

    if fmt == "full":
        ex = c.get("example") or {}
        emol = Chem.MolFromSmiles(ex.get("smiles") or "")
        if emol is None:
            issues.append("example SMILES does not parse")
        q = Chem.MolFromSmarts(c.get("smarts") or "")
        if q is None:
            issues.append("smarts does not parse")
        elif emol is not None and not emol.HasSubstructMatch(q):
            issues.append("smarts does not match example")
        if ex.get("name") not in (c.get("example_drugs") or []):
            issues.append("example.name not in example_drugs")

    status = "ERROR" if any("not parse" in i or "invalid" in i or "not in master" in i for i in issues) \
        else ("FIX" if issues else "OK")
    return status, issues, info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--drop", default=DEFAULT_DROP)
    drop = pathlib.Path(ap.parse_args().drop)
    nc = drop / "new-cards"
    if not nc.is_dir():
        print(f"no new-cards/ folder at {nc}")
        return 1

    master = {g["id"]: g for g in json.loads((ROOT / "data" / "master_list.json").read_text())["groups"]}
    existing = {p.stem for p in (ROOT / "data" / "cards").glob("*.json")}
    ledger = drop / "integrated.json"
    integrated = set(json.loads(ledger.read_text()).get("integrated_ids", [])) if ledger.exists() else set()

    cards = sorted(p for p in nc.glob("*.json") if not p.name.startswith("_"))
    others = sorted(p.name for p in nc.iterdir() if p not in cards)
    print(f"drop: {drop}")
    print(f"{len(cards)} card file(s); other files in new-cards/: {others or 'none'}\n")
    for p in cards:
        status, issues, info = check(p, master, existing, integrated)
        print(f"[{status:5s}] {p.stem:22s} {' | '.join(info)}")
        for i in issues:
            print(f"          - {i}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
