#!/usr/bin/env python
"""Update the drop folder after a batch has been integrated AND pushed.

Run with: python -I scripts/sync_drop.py --integrated ID [ID ...] [--drop DIR] [--dry-run]

  - appends the ids to <drop>/integrated.json (the miner skips those ids)
  - deletes <drop>/new-cards/<id>.json for those ids
  - deletes <drop>/new-cards/NOTES.md once no card files remain (archive it first)
  - copies the repo's data/master_list.json and NIGHTLY_PROMPT.md into the drop
    folder if they differ, so the cloud miner sees the current queue and prompt
  - removes empty leftover directories in the drop folder

It never touches anything else in the drop folder; unknown files are only reported.
"""
import argparse
import filecmp
import json
import os
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_DROP = os.environ.get(
    "MEMMOIETY_DROP", "/mnt/c/Users/backs/OneDrive - biagoninc.com/MemMoietyFiles")
LEDGER_COMMENT = ("Ids already integrated into the repo (data/cards/). The local integration "
                  "step appends newly-integrated ids here and deletes those files from new-cards/. "
                  "The nightly miner skips any id listed here OR already present in new-cards/.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--integrated", nargs="+", required=True, metavar="ID")
    ap.add_argument("--drop", default=DEFAULT_DROP)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    drop = pathlib.Path(a.drop)
    nc = drop / "new-cards"
    act = (lambda msg, fn: print(f"would {msg}")) if a.dry_run else (lambda msg, fn: (fn(), print(f"done: {msg}")))

    in_repo = {p.stem for p in (ROOT / "data" / "cards").glob("*.json")}
    missing = [i for i in a.integrated if i not in in_repo]
    if missing:
        print(f"refusing: not in data/cards/: {missing}")
        return 1

    ledger = drop / "integrated.json"
    data = json.loads(ledger.read_text()) if ledger.exists() else {}
    ids = data.get("integrated_ids", [])
    # Every card in the repo counts as integrated, plus whatever was listed before.
    new_ids = ids + [i for i in sorted(in_repo) if i not in ids]
    if new_ids != ids:
        out = {"integrated_ids": new_ids, "_comment": data.get("_comment", LEDGER_COMMENT)}
        act(f"ledger: {len(ids)} -> {len(new_ids)} ids",
            lambda: ledger.write_text(json.dumps(out, indent=2) + "\n"))

    for i in a.integrated:
        p = nc / f"{i}.json"
        if p.exists():
            act(f"remove new-cards/{p.name}", p.unlink)

    remaining = [p for p in nc.glob("*.json") if not p.name.startswith("_")] if nc.is_dir() else []
    notes = nc / "NOTES.md"
    if notes.exists() and not remaining:
        act("remove new-cards/NOTES.md (batch fully integrated)", notes.unlink)
    elif remaining:
        print(f"still waiting in new-cards/: {sorted(p.stem for p in remaining)}")

    for src in (ROOT / "data" / "master_list.json", ROOT / "NIGHTLY_PROMPT.md"):
        dst = drop / src.name
        if not dst.exists() or not filecmp.cmp(src, dst, shallow=False):
            act(f"sync {src.name} -> drop folder", lambda s=src, d=dst: shutil.copy2(s, d))

    for d in sorted((p for p in drop.rglob("*") if p.is_dir()), key=lambda p: -len(p.parts)):
        if d != nc and not any(d.iterdir()):
            act(f"remove empty dir {d.relative_to(drop)}", d.rmdir)

    known = {"integrated.json", "master_list.json", "NIGHTLY_PROMPT.md", "INTEGRATE.md", "new-cards"}
    extra = sorted(p.name for p in drop.iterdir() if p.name not in known)
    extra += sorted(f"new-cards/{p.name}" for p in nc.iterdir()
                    if p.name != "NOTES.md" and not (p.suffix == ".json" and not p.name.startswith("_"))) \
        if nc.is_dir() else []
    if extra:
        print(f"left alone (not managed): {extra}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
