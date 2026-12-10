#!/usr/bin/env python
"""Verify example drugs against PubChem, or look drugs up to get their SMILES.

  Look up (to fill example.smiles from PubChem rather than from memory):
    .venv/bin/python -I scripts/check_examples.py --lookup Fluconazole Ribavirin [--smarts 'c1ncnn1']

  Verify cards in data/cards/ (default: all; or pass ids):
    .venv/bin/python -I scripts/check_examples.py [id ...]

Verification, per card:
  - example.name resolves in PubChem, and its structure has the same connectivity
    (InChIKey first block, largest fragment) as the card's example.smiles
  - every name in example_drugs resolves in PubChem and contains the card's smarts
Exit 1 if anything fails. Only drug names are sent to PubChem.
"""
import argparse
import json
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from rdkit import Chem, RDLogger
from rdkit.Chem.MolStandardize import rdMolStandardize

RDLogger.DisableLog("rdApp.*")
ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{}/property/SMILES,MolecularFormula/JSON"
_cache = {}
_largest = rdMolStandardize.LargestFragmentChooser()


def pubchem(name):
    """Return (cid, smiles_of_largest_fragment, formula) or None."""
    if name in _cache:
        return _cache[name]
    url = API.format(urllib.parse.quote(name))
    res = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                props = json.load(r)["PropertyTable"]["Properties"][0]
            mol = Chem.MolFromSmiles(props["SMILES"])
            if mol is not None:
                mol = _largest.choose(mol)
                res = (props["CID"], Chem.MolToSmiles(mol), props.get("MolecularFormula"))
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                break
            time.sleep(1 + attempt)
        except (urllib.error.URLError, TimeoutError, KeyError, IndexError):
            time.sleep(1 + attempt)
    time.sleep(0.25)  # PubChem asks for <= 5 requests/second
    _cache[name] = res
    return res


def conn_key(smiles):
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        return None
    return Chem.MolToInchiKey(_largest.choose(mol)).split("-")[0]


def has(smiles, query):
    mol = Chem.MolFromSmiles(smiles)
    return bool(mol is not None and query is not None and mol.HasSubstructMatch(query))


def lookup(names, smarts):
    q = Chem.MolFromSmarts(smarts) if smarts else None
    for n in names:
        hit = pubchem(n)
        if not hit:
            print(f"[NOT FOUND] {n}")
            continue
        cid, smi, formula = hit
        tag = "" if q is None else ("  contains-smarts" if has(smi, q) else "  NO SMARTS MATCH")
        print(f"[CID {cid}] {n} ({formula}){tag}\n    {smi}")


def verify(ids):
    files = sorted((ROOT / "data" / "cards").glob("*.json"))
    if ids:
        files = [f for f in files if f.stem in ids]
    ok_all = True
    for f in files:
        c = json.loads(f.read_text())
        q = Chem.MolFromSmarts(c.get("smarts") or "")
        lines, ok = [], True
        ex = c.get("example") or {}
        if ex.get("name"):
            hit = pubchem(ex["name"])
            if not hit:
                ok = False
                lines.append(f"example {ex['name']!r}: NOT FOUND in PubChem")
            elif conn_key(hit[1]) != conn_key(ex.get("smiles") or ""):
                ok = False
                lines.append(f"example {ex['name']!r}: SMILES does not match PubChem (CID {hit[0]}): {hit[1]}")
        for d in c.get("example_drugs") or []:
            hit = pubchem(d)
            if not hit:
                ok = False
                lines.append(f"{d!r}: NOT FOUND in PubChem")
            elif q is None:
                ok = False
                lines.append(f"{d!r}: card has no valid smarts to check against")
            elif not has(hit[1], q):
                ok = False
                lines.append(f"{d!r}: PubChem structure does NOT contain smarts {c.get('smarts')!r}")
        print(f"[{'OK  ' if ok else 'FAIL'}] {c['id']:22s} {ex.get('name', '-')} + {len(c.get('example_drugs') or [])} drugs")
        for line in lines:
            print(f"        - {line}")
        ok_all &= ok
    return ok_all


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lookup", nargs="+", metavar="NAME")
    ap.add_argument("--smarts")
    ap.add_argument("ids", nargs="*")
    a = ap.parse_args()
    if a.lookup:
        lookup(a.lookup, a.smarts)
        return 0
    return 0 if verify(set(a.ids)) else 1


if __name__ == "__main__":
    sys.exit(main())
