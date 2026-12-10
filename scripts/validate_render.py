#!/usr/bin/env python
"""Validate each card with RDKit and render TWO structures per card:

  assets/structures/<id>.svg          the generic group (R-group dummies labeled R1, R2, ...)
  assets/structures/<id>.example.svg  the specific example molecule, with the group highlighted

Run with: python -I scripts/validate_render.py
Exit 0 = all cards rendered; non-zero = at least one card failed and must be fixed before commit.
"""
import json
import pathlib
import sys

from rdkit import Chem
from rdkit.Chem.Draw import rdMolDraw2D

ROOT = pathlib.Path(__file__).resolve().parent.parent
CARDS = ROOT / "data" / "cards"
SVGDIR = ROOT / "assets" / "structures"
HIGHLIGHT = (0.95, 0.80, 0.30)  # warm amber


def _draw(mol, path, highlight_atoms=None, highlight_bonds=None):
    drawer = rdMolDraw2D.MolDraw2DSVG(320, 260)
    opts = drawer.drawOptions()
    opts.padding = 0.15
    opts.bondLineWidth = 2
    if highlight_atoms:
        acols = {a: HIGHLIGHT for a in highlight_atoms}
        bcols = {b: HIGHLIGHT for b in (highlight_bonds or [])}
        rdMolDraw2D.PrepareAndDrawMolecule(
            drawer, mol,
            highlightAtoms=list(highlight_atoms), highlightAtomColors=acols,
            highlightBonds=list(highlight_bonds or []), highlightBondColors=bcols,
        )
    else:
        rdMolDraw2D.PrepareAndDrawMolecule(drawer, mol)
    drawer.FinishDrawing()
    path.write_text(drawer.GetDrawingText())


def _label_dummies(mol):
    """Render * dummy atoms as R1, R2, ... so the generic group reads clearly."""
    n = 0
    for atom in mol.GetAtoms():
        if atom.GetAtomicNum() == 0:
            n += 1
            atom.SetProp("atomLabel", f"R{n}")
    return mol


def _highlight_match(mol, smarts):
    if not smarts:
        return None, None
    query = Chem.MolFromSmarts(smarts)
    if query is None:
        return None, None
    match = mol.GetSubstructMatch(query)
    if not match:
        return None, None
    mset = set(match)
    bonds = [b.GetIdx() for b in mol.GetBonds()
             if b.GetBeginAtomIdx() in mset and b.GetEndAtomIdx() in mset]
    return list(match), bonds


def render_card(path):
    card = json.loads(path.read_text())
    notes = []

    # --- generic group ---
    smi = card.get("smiles")
    mol = Chem.MolFromSmiles(smi) if smi else None
    if mol is None:
        return card, False, f"generic SMILES does not parse: {smi!r}"
    card["canonical_smiles"] = Chem.MolToSmiles(mol)
    _draw(_label_dummies(mol), SVGDIR / f"{card['id']}.svg")

    # --- specific example + highlight ---
    ex = card.get("example")
    if ex and ex.get("smiles"):
        emol = Chem.MolFromSmiles(ex["smiles"])
        if emol is None:
            return card, False, f"example SMILES does not parse: {ex['smiles']!r}"
        ex["canonical_smiles"] = Chem.MolToSmiles(emol)
        atoms, bonds = _highlight_match(emol, card.get("smarts"))
        if atoms is None:
            notes.append("WARNING: smarts did not match the example (no highlight)")
        _draw(emol, SVGDIR / f"{card['id']}.example.svg", atoms, bonds)

    path.write_text(json.dumps(card, indent=2, ensure_ascii=False) + "\n")
    return card, True, card["canonical_smiles"] + ("  | " + "; ".join(notes) if notes else "")


def main():
    SVGDIR.mkdir(parents=True, exist_ok=True)
    files = sorted(CARDS.glob("*.json"))
    if not files:
        print("no cards found in data/cards/")
        return 0
    all_ok = True
    for path in files:
        card, ok, msg = render_card(path)
        print(f"[{'OK  ' if ok else 'FAIL'}] {path.stem:22s} {msg}")
        all_ok = all_ok and ok
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
