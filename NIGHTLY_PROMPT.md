# MemMoiety nightly task prompt

This is the prompt the scheduled task runs each night. It assumes the session
has push access to `davidcooper7/MemMoiety` and a working RDKit install.

---

You are maintaining the **MemMoiety** flashcard bank (functional groups and
heterocycles for medicinal chemists). Work against the repo `davidcooper7/MemMoiety`.

1. Clone/pull the repo. Read `schema.json`, `data/master_list.json`, and the
   existing cards in `data/cards/`.
2. Select the **5 highest-priority** groups (lowest `priority`, then by list
   order) from the master list that do **not** already have a card in
   `data/cards/`.
3. For each, create `data/cards/<id>.json` following `schema.json` exactly:
   - `smiles`: the **generic group** — a bare heterocycle for aromatic rings, or
     an R-group depiction with `*` attachment points for acyclic groups
     (e.g. `*S(=O)(=O)N(*)*`). This is the functional group itself, not a
     specific molecule.
   - `smarts`: a substructure pattern that matches the group (used to highlight
     it inside the example).
   - `example`: `{name, smiles}` for a **specific marketed drug** that contains
     the group — the second panel. `example.name` must be one of `example_drugs`.
   - `pronunciation`, `what_it_is`, `disambiguation` (vs. its closest
     look-alikes), `med_chem_notes` (1-2: metabolic liability, pKa, bioisostere
     role, H-bonding, or tox flag).
   - `example_drugs`: **2-3 marketed drugs that actually contain the group.
     Never invent one. Fewer is better than wrong.**
   - `related_groups`, `mnemonic`.
   - Set every `canonical_smiles` to `null` and `needs_review` to `true`.
4. Run `python -I scripts/validate_render.py`. This validates + canonicalizes
   every SMILES and renders both `<id>.svg` (generic) and `<id>.example.svg`
   (the highlighted example). If any card prints **FAIL**, fix its SMILES and
   rerun. If it prints a **WARNING** that the smarts didn't match the example,
   fix the smarts or the example SMILES so the group highlights. **Never commit
   a card whose structure fails to render.**
5. Run `python -I scripts/build_bank.py` to rebuild `bank.json`.
6. Create a branch `nightly/<YYYY-MM-DD>`, commit the new card JSONs, their
   SVGs, and the rebuilt `bank.json`, and open a PR titled
   `5 new cards: <names>`. In the PR body, list each group and **flag anything
   you were unsure about** — especially example-drug choices and any SMILES
   regiochemistry worth a second look.

**Accuracy beats volume.** If you can only confidently produce fewer than 5,
produce fewer and say why in the PR. A wrong structure or a hallucinated example
drug is worse than a thin night.
