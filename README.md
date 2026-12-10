# MemMoiety

Flashcards for organic-chemistry functional groups and heterocycles — the
complicated groups and the easily-confused 5-membered heteroaromatic rings that
medicinal chemists name all day. Built to memorize them (and, down the road,
maybe a small paid site for chemists, biochemists, and students).

Each card is generated and structure-checked automatically, then reviewed by a
human before it ships.

## How it works

- **Cards** live one-per-file in `data/cards/<id>.json`, following the contract
  in `schema.json`. One file per card keeps nightly diffs clean and reviewable.
- **Structures are computed, not drawn by a model.** Each card carries a SMILES;
  `scripts/validate_render.py` parses it with RDKit, canonicalizes it, and
  renders `assets/structures/<id>.svg`. A SMILES that doesn't parse fails the
  run and never gets committed. This is the main guardrail against a wrong
  structure reaching the deck.
- **`master_list.json`** is a prioritized queue of groups to generate. The
  nightly task picks the top unused entries so runs never repeat or drift into
  junk.
- **`bank.json`** is the compiled deck (`scripts/build_bank.py`) that a future
  website reads.
- Every freshly generated card is flagged `needs_review: true` and arrives as a
  pull request to skim before merging.

## The nightly task

A cloud scheduled task runs `NIGHTLY_PROMPT.md` each night: generate the next 5
cards, validate + render, and open a review PR. It pushes to GitHub from the
cloud, so it runs whether or not any laptop is awake.

## Run it locally

```bash
pip install -r requirements.txt
python -I scripts/validate_render.py   # validate SMILES + render SVGs
python -I scripts/build_bank.py        # compile bank.json
```

## Layout

```
schema.json                  card field contract (+ worked example)
NIGHTLY_PROMPT.md            the scheduled-task prompt
data/master_list.json        prioritized queue of groups
data/cards/<id>.json         one card per file
assets/structures/<id>.svg   rendered depiction (generated)
bank.json                    compiled deck (generated)
scripts/validate_render.py   RDKit validate + canonicalize + render
scripts/build_bank.py        compile cards -> bank.json
```
