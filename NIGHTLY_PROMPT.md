# MemMoiety nightly task prompt (cloud miner)

The nightly scheduled task runs in the cloud and is **mining only**. It reads and
writes this OneDrive drop folder through the Microsoft 365 connector — no laptop,
no git. Example molecules, SMARTS, images, validation and git all happen locally
in the repo during integration.

## Control files in this folder
- `master_list.json` — the prioritized queue (keep in sync with the repo's copy).
- `integrated.json` — ids already integrated into the repo; the local integration
  step appends to it.
- `new-cards/` — mined cards awaiting integration, plus `NOTES.md`.

## What the task does each night
1. Read `master_list.json`, `integrated.json`, and the filenames in `new-cards/`.
2. Pick the **10 highest-priority** groups (lowest `priority`, ties by list order)
   whose id is NOT in `integrated.json` and NOT already a file in `new-cards/`.
3. For each, write `new-cards/<id>.json` with **exactly these fields and no others**:

   ```json
   {
     "id": "slug from master_list",
     "name": "canonical display name",
     "synonyms": ["other accepted names"],
     "class": "EXACTLY the class string of this id's master_list entry, e.g. 5-membered heteroaromatic",
     "smiles": "GENERIC group only. Bare ring for heteroaromatics; '*' attachment points for acyclic groups, e.g. *S(=O)(=O)N(*)*",
     "pronunciation": "rough phonetic guide",
     "what_it_is": "one-line description of the structure",
     "disambiguation": "closest look-alikes and the exact structural difference (most important field)",
     "med_chem_notes": "1-2 notes: pKa/basicity, H-bonding, metabolic liability, bioisostere role, tox flag",
     "related_groups": ["ids worth reviewing alongside it"],
     "mnemonic": "a memory hook for the name or regiochemistry, and nothing else",
     "needs_review": true
   }
   ```

   No `example`, `example_drugs`, `smarts`, `canonical_smiles`, or image fields.
4. Write `new-cards/NOTES.md` listing the ids mined and flagging anything uncertain.
5. Write nothing else.

## Accuracy rules
- `class` must be copied verbatim from the id's `master_list.json` entry; no qualifiers such as "(azole)".
- Bioisostere and pharmacophore claims must fit the numbers (an NH with pKa ~10 is not a carboxylic-acid mimic) and name the atom that actually binds.
- Accuracy beats volume. Fewer than 10 is fine if that's all you're confident in — say why in NOTES.md.
- Quantitative claims (e.g. pKa) must be well established; give approximate values with "~"; omit if unsure.
- Make `disambiguation` concrete: name the closest look-alikes and the exact difference (which atoms adjacent, which 1,3), with a property contrast where it helps (e.g. "pyrazole pKaH ~2.5 vs imidazole ~7").
- Describe electronics accurately (don't call a π-deficient ring "electron-rich").
