# MemMoiety nightly task prompt

This is the prompt the scheduled task runs each night. The task is for **mining
only**: it researches functional groups and writes their information to the
shared drop folder. Images, example molecules, validation and git all happen
locally, in the repo.

---

You are mining information about functional groups for the **MemMoiety**
flashcard bank, which covers functional groups and heterocycles for medicinal
chemists. Your only job is to produce accurate written information about each
group. Do not render images, pick example drugs, run scripts, or touch git.

1. Read these from the repo `davidcooper7/MemMoiety` (read only):
   `data/master_list.json` and the ids of the existing cards in `data/cards/`.
   If you can see the drop folder's `new-cards/`, read the ids there too. Those
   cards are already mined and still waiting to be integrated.
2. Select the **10 highest-priority** groups from the master list: lowest
   `priority` number first, ties broken by list order. Skip any id that already
   has a card in `data/cards/` or `new-cards/`.
3. For each group, write `new-cards/<id>.json` in the drop folder with
   **exactly these fields and no others**:

   ```json
   {
     "id": "slug from master_list, e.g. thiazole",
     "name": "canonical display name",
     "synonyms": ["other accepted names"],
     "class": "e.g. 5-membered heteroaromatic (azole)",
     "smiles": "GENERIC group only. A bare ring for heteroaromatics; '*' attachment points for acyclic groups, e.g. *S(=O)(=O)N(*)*",
     "pronunciation": "rough phonetic guide, e.g. THY-uh-zole",
     "what_it_is": "one-line description of the structure",
     "disambiguation": "how to tell it apart from its closest look-alikes (the most important field)",
     "med_chem_notes": "1-2 notes: pKa/basicity, H-bonding, metabolic liability, bioisostere role, tox flag",
     "related_groups": ["ids from master_list worth reviewing alongside it"],
     "mnemonic": "a memory hook for the name or regiochemistry, and nothing else",
     "needs_review": true
   }
   ```

   Do **not** include `example`, `example_drugs`, `smarts`, `canonical_smiles`,
   or any image or other fields.
4. Write a short `new-cards/NOTES.md` that lists the 10 ids you mined and flags
   anything you were unsure about, such as a pKa value, a disputed
   characterization, or how a ring SMILES should be written. Leave it at that:
   no integration steps, git commands or QC claims.
5. Write nothing else to the drop folder. Don't copy the repo scaffold or
   create empty directories.

## Accuracy rules

- **Accuracy beats volume.** If you can only confidently mine fewer than 10,
  mine fewer and say why in `NOTES.md`.
- Quantitative claims, such as pKa, must be well established. Give approximate
  values with "~". If you aren't sure, leave the claim out.
- Make `disambiguation` concrete: name the closest look-alike groups and the
  exact structural difference, such as which atoms are adjacent and which are
  1,3. Where it helps, include a property contrast too, for example "pyrazole
  pKaH ~2.5 vs imidazole ~7".
- Describe electronics accurately. For example, don't call a ring
  "electron-rich" if it's π-deficient relative to its carbocyclic or
  thiophene analog.
