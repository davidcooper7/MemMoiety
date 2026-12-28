/* Cross-reference engine: turn group names mentioned in card prose into
   hoverable, clickable links to the card for that group.

   The deck's whole value is telling look-alikes apart, but the prose that does
   that is dense with names the learner doesn't know yet — which is exactly the
   problem. So every mention becomes a wiki-style link: hover for a structure
   and a one-line summary, click to go there. */
(() => {
  'use strict';

  // Terms shorter than this, or with no letter in them, are too ambiguous to link.
  const MIN_LEN = 4;

  // Bare words too generic to be worth a link even if some card lists them as a
  // synonym. Common group names (amide, ether, ketone) are deliberately NOT here:
  // they are real cards, and first-mention-only keeps them from overwhelming the text.
  const TOO_COMMON = new Set(['acid', 'base', 'ring', 'group', 'cage', 'core', 'linker', 'warhead',
    'azole', 'azine', 'diazine', 'benzodiazine', 'diazanaphthalene', 'azanaphthalene']);

  /* A parenthetical in a card name is usually a second name worth linking
     ("Imine (Schiff base)", "Tetrahydropyran (oxane)"), but sometimes it is a
     qualifier ("Amine (aliphatic)", "Alkyne (terminal)", "Acetal (ketone-derived
     subclass)"). Promoting a qualifier to a term is how "aliphatic" ends up
     linking to the amine card. Any of these words marks it as a qualifier. */
  const QUALIFIER = new Set(['as', 'when', 'if', 'eg', 'ie', 'sense', 'subclass', 'tautomer',
    'substituent', 'substituted', 'aliphatic', 'aromatic', 'cyclic', 'acyclic', 'terminal',
    'internal', 'generic', 'primary', 'secondary', 'tertiary', 'dialkyl', 'diaryl', 'form',
    'version', 'type', 'acceptor', 'donor', 'derived', 'made', 'only', 'usually', 'often']);

  const isQualifier = (s) =>
    s.toLowerCase().split(/[^a-z0-9]+/).some((w) => w && QUALIFIER.has(w));

  const normKey = (s) => s.toLowerCase().replace(/[\u2010-\u2015]/g, '-').replace(/[-\s]+/g, ' ').trim();
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* Every string that should point at this card: its name, the name with any
     parenthetical split off, and its synonyms — each likewise split. */
  function termsFor(card) {
    const out = [];
    const add = (s) => {
      if (typeof s !== 'string') return;
      const t = s.trim();
      if (!t) return;
      out.push(t);
      const m = t.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      if (!m) return;
      if (m[1].trim()) out.push(m[1].trim());
      if (m[2].trim() && !isQualifier(m[2])) out.push(m[2].trim());
    };
    add(card.name);
    for (const s of card.synonyms || []) add(s);
    return out;
  }

  function usable(term) {
    if (term.length < MIN_LEN) return false;
    if (!/[A-Za-z]/.test(term)) return false;          // pure formulas/numbers
    if (TOO_COMMON.has(normKey(term))) return false;
    return true;
  }

  /* Card names carry locants the prose usually drops: a card called
     "1,2-Benzisothiazole" is written "benzisothiazole" mid-sentence, and
     "Thiazolidine-2,4-dione" is written "thiazolidinedione". Strip the locants
     to recover the bare parent word. */
  function deLocant(s) {
    const out = s
      .replace(/\[[^\]]*\]/g, '')                        // imidazo[1,2-a]pyridine -> imidazopyridine
      .replace(/(^|[\s(/])[0-9][0-9,'\u2032\u2019-]*-/g, '$1')  // leading 1,2- / 7- / 2,4-
      .replace(/-[0-9][0-9,'\u2032\u2019-]*-/g, '')      // interior -2,4-
      .replace(/\s{2,}/g, ' ')
      .trim();
    return out === s ? null : out;
  }

  /* The id is already the bare parent word, minus any trailing locant segments
     ("oxadiazolone-1-2-4" -> "oxadiazolone", "azaindole-7" -> "azaindole"). */
  function fromId(id) {
    return id.replace(/(-[0-9a-z])+$/, '').replace(/-/g, ' ');
  }

  /* Build the term -> card id index.
     Strong terms come from a card's own name and synonyms and always win.
     Weak terms are the locant-stripped and id-derived forms; if two cards
     generate the same weak term it is genuinely ambiguous ("oxadiazole" from
     both the 1,2,4- and 1,3,4- cards) and gets dropped rather than guessed. */
  function buildIndex(cards) {
    const strong = new Map();
    const weak = new Map();   // key -> Set of ids
    const claimWeak = (term, id) => {
      if (!usable(term)) return;
      const k = normKey(term);
      if (!weak.has(k)) weak.set(k, new Set());
      weak.get(k).add(id);
    };
    for (const c of cards) {
      for (const t of termsFor(c)) if (usable(t)) strong.set(normKey(t), c.id);
      /* Locants are stripped only from the card's own name and id. Doing it to a
         synonym drifts the meaning: phthalazine's "benzo-2,3-diazine" would
         reduce to "benzodiazine", which is the family of four (cinnoline,
         phthalazine, quinazoline, quinoxaline), not phthalazine. */
      for (const t of termsFor({ name: c.name, synonyms: [] })) {
        const d = deLocant(t);
        if (d) claimWeak(d, c.id);
      }
      claimWeak(fromId(c.id), c.id);
    }
    const byTerm = new Map();
    for (const [k, ids] of weak) if (ids.size === 1) byTerm.set(k, [...ids][0]);
    for (const [k, id] of strong) byTerm.set(k, id);   // strong overrides weak
    return byTerm;
  }

  /* One alternation of every term, longest first so "tetrahydroquinoline" and
     "oxime ether" win over "quinoline" and "oxime". Hyphens and spaces are
     interchangeable; a trailing plural is absorbed into the match. */
  function buildRegex(byTerm) {
    const keys = [...byTerm.keys()].sort((a, b) => b.length - a.length || a.localeCompare(b));
    if (!keys.length) return null;
    const alt = keys.map((k) => escapeRe(k).replace(/\s+/g, '[-\\s]+')).join('|');
    return new RegExp(`(?<![A-Za-z0-9])(${alt})(e?s)?(?![A-Za-z0-9])`, 'gi');
  }

  /* Split a prose string into text and link nodes.
     `seen` holds ids already linked in this section, so a term links on its
     first mention only — enough to be reachable without a sea of underlines. */
  function annotate(text, opts) {
    const { byTerm, re, selfId, seen, makeLink } = opts;
    if (!text) return [];
    if (!re) return [text];
    const out = [];
    let last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      const id = byTerm.get(normKey(m[1]));
      if (!id || id === selfId || seen.has(id)) continue;
      seen.add(id);
      if (m.index > last) out.push(text.slice(last, m.index));
      out.push(makeLink(id, m[0]));
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  /* First sentence, for the hover preview. Avoids splitting on "e.g.",
     "1,2,4-" and similar, by requiring a space and a capital after the stop. */
  function firstSentence(text, max = 180) {
    if (!text) return '';
    const m = text.match(/^.*?[.!?](?=\s+[A-Z(])/);
    let s = m ? m[0] : text;
    if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '') + '\u2026';
    return s;
  }

  window.Xref = { buildIndex, buildRegex, annotate, firstSentence, normKey };
})();
