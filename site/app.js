(() => {
  'use strict';

  const LS_KEY = 'memmoiety.progress.v1';
  const $ = (id) => document.getElementById(id);

  const S = {
    all: [],          // every card from bank.json
    byId: new Map(),
    deck: [],         // current filtered/shuffled view
    i: 0,
    flipped: false,
    mode: 'structure', // 'structure' | 'name' — what's on the front
    cls: 'all',
    onlyLearning: false,
    progress: {},     // id -> 'known' | 'learning'
  };

  try { S.progress = JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { S.progress = {}; }
  const saveProgress = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(S.progress)); } catch { /* private mode */ } };

  // Small DOM builder. Text always goes in via textContent, never innerHTML.
  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) {
      if (c == null || c === false || c === '') continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  }

  function structImg(id, suffix, alt) {
    const img = el('img', { src: `assets/structures/${encodeURIComponent(id)}${suffix}.svg`, alt });
    img.addEventListener('error', () => img.closest('figure')?.remove());
    return img;
  }

  // ---------- card faces ----------

  function frontFace(c) {
    if (S.mode === 'structure') {
      return [
        el('figure', { class: 'struct big' }, structImg(c.id, '', 'Structure to identify')),
        el('p', { class: 'hint', text: 'Name this group · tap to flip' }),
      ];
    }
    return [
      el('div', { class: 'f-name' },
        el('h2', { text: c.name }),
        c.pronunciation && el('p', { class: 'pron', text: c.pronunciation })),
      el('p', { class: 'hint', text: 'Picture the structure · tap to flip' }),
    ];
  }

  // ---------- cross-references ----------

  // term -> card id index, plus the compiled matcher. Filled once the deck loads.
  let XREF = { byTerm: new Map(), re: null };

  function xrefLink(id, label) {
    return el('button', {
      type: 'button', class: 'xref', text: label, 'data-xref': id,
      'aria-label': `${label} \u2014 preview and open card`,
      onclick: (e) => { e.stopPropagation(); onXrefActivate(e.currentTarget, id); },
    });
  }

  /* Turn a prose string into text + link nodes. `seen` is shared across one
     logical section so a group links on its first mention there and not after. */
  function prose(text, selfId, seen = new Set()) {
    return window.Xref.annotate(text, {
      byTerm: XREF.byTerm, re: XREF.re, selfId, seen, makeLink: xrefLink,
    });
  }

    // Pass `linkIn` (a card id) to cross-link the body; omit it to leave text plain.
  function section(title, body, cls = '', linkIn = null) {
    if (!body) return null;
    const kids = linkIn ? prose(body, linkIn) : [body];
    return el('section', { class: `b-sec ${cls}` }, el('h3', { text: title }), el('p', {}, ...kids));
  }

  // Every card answers these in the same order, so they can be scanned.
  const FACETS = [
    ['physical', 'Physical character'],
    ['binding', 'How it binds'],
    ['metabolism', 'Metabolism'],
    ['use', "Why you'd use it"],
    ['watch', 'Watch out for'],
    ['seen_in', 'Typically seen in'],
  ];

  function medChemSection(c) {
    const mc = c.med_chem;
    const have = mc ? FACETS.filter(([k]) => mc[k]) : [];
    if (!have.length) return section('Med-chem notes', c.med_chem_notes, '', c.id);
    const seen = new Set();
    return el('section', { class: 'b-sec' },
      el('h3', { text: 'Med-chem' }),
      el('dl', { class: 'facets' },
        ...have.flatMap(([k, label]) => [
          el('dt', { text: label }),
          el('dd', {}, ...prose(mc[k], c.id, seen)),
        ])));
  }

  // The example drug is context, not the lesson: names only.
  function seenInSection(c) {
    const drugs = c.example_drugs || [];
    if (!drugs.length) return null;
    return el('section', { class: 'b-sec' },
      el('h3', { text: 'Seen in' }),
      el('p', { class: 'seen-list', text: drugs.join(' \u00b7 ') }));
  }

  /* "Tell it apart" is a list of contrasts, so render it as one - the single
     densest block on the card, and the one worth scanning rather than reading. */
  function tellApartSection(c) {
    if (!c.disambiguation) return null;
    const { intro, points } = window.Xref.splitPoints(c.disambiguation);
    const seen = new Set();
    if (points.length < 2) return section('Tell it apart', c.disambiguation, 'callout', c.id);
    return el('section', { class: 'b-sec callout' },
      el('h3', { text: 'Tell it apart' }),
      intro ? el('p', { class: 'intro' }, ...prose(intro, c.id, seen)) : null,
      el('ul', { class: 'points' }, ...points.map((p) => el('li', {}, ...prose(p, c.id, seen)))));
  }

  function backFace(c) {
    return [
      el('div', { class: 'b-head' },
        el('div', {},
          el('h2', { text: c.name }),
          c.pronunciation && el('p', { class: 'pron', text: c.pronunciation }),
          c.synonyms?.length && el('p', { class: 'syn', text: 'Also: ' + c.synonyms.join(', ') })),
        el('div', { class: 'badges' },
          c.class && el('span', { class: 'badge', text: c.class }),
          c.needs_review && el('span', { class: 'badge warn', title: 'Not yet checked by a human', text: 'Unreviewed' }))),
      el('figure', { class: 'struct hero' }, structImg(c.id, '', `Generic ${c.name} structure`)),
      section('What it is', c.what_it_is, '', c.id),
      tellApartSection(c),
      section('Mnemonic', c.mnemonic, 'mnemo', c.id),
      medChemSection(c),
      seenInSection(c),
    ].filter(Boolean);
  }

  // ---------- hover preview ----------

  const CAN_HOVER = window.matchMedia('(hover: hover)').matches;
  let pvNode = null, pvAnchor = null, pvTimer = 0;

  function hidePreview() {
    clearTimeout(pvTimer);
    pvNode?.remove();
    pvNode = null; pvAnchor = null;
  }

  function placePreview(node, anchor) {
    const r = anchor.getBoundingClientRect();
    const w = node.offsetWidth, h = node.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    const above = r.top - h - 10;
    const below = above >= 8 ? false : true;
    node.classList.toggle('below', below);
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(below ? r.bottom + 10 : above)}px`;
  }

  function showPreview(anchor, id) {
    const t = S.byId.get(id);
    if (!t) return;
    hidePreview();
    const node = el('div', { class: 'pv', role: 'tooltip' },
      el('figure', { class: 'pv-fig' }, structImg(id, '', `${t.name} structure`)),
      el('div', { class: 'pv-body' },
        el('h4', { text: t.name }),
        t.class && el('p', { class: 'pv-cls', text: t.class }),
        el('p', { class: 'pv-txt', text: window.Xref.firstSentence(t.what_it_is) }),
        el('p', { class: 'pv-hint', text: 'Open this card \u2192' })));
    node.addEventListener('click', (e) => { e.stopPropagation(); hidePreview(); jumpTo(id); });
    node.addEventListener('mouseenter', () => clearTimeout(pvTimer));
    node.addEventListener('mouseleave', hidePreview);
    document.body.append(node);
    pvNode = node; pvAnchor = anchor;
    placePreview(node, anchor);
  }

  /* With a mouse, hover previews and a click navigates. On touch there is no
     hover, so the first tap previews and a tap on the preview navigates. */
  function onXrefActivate(anchor, id) {
    if (!CAN_HOVER && pvAnchor !== anchor) { showPreview(anchor, id); return; }
    hidePreview();
    jumpTo(id);
  }

  if (CAN_HOVER) {
    document.addEventListener('mouseover', (e) => {
      const x = e.target.closest?.('.xref');
      if (!x || pvAnchor === x) return;
      clearTimeout(pvTimer);
      pvTimer = setTimeout(() => showPreview(x, x.dataset.xref), 140);
    });
    document.addEventListener('mouseout', (e) => {
      if (!e.target.closest?.('.xref')) return;
      clearTimeout(pvTimer);
      pvTimer = setTimeout(hidePreview, 200);
    });
  }
  document.addEventListener('focusin', (e) => {
    const x = e.target.closest?.('.xref');
    if (x) showPreview(x, x.dataset.xref); else if (!e.target.closest?.('.pv')) hidePreview();
  });
  window.addEventListener('scroll', hidePreview, true);
  window.addEventListener('resize', hidePreview);

  // ---------- state changes ----------

  function setFlipped(v, animate = true) {
    S.flipped = v;
    const card = $('card');
    if (animate) { card.classList.toggle('flipped', v); return; }
    card.classList.add('no-anim');
    card.classList.toggle('flipped', v);
    void card.offsetWidth; // commit the jump before re-enabling the transition
    card.classList.remove('no-anim');
  }

  function render() {
    hidePreview();
    const c = S.deck[S.i];
    $('card').hidden = !c;
    $('empty').hidden = !!c;
    for (const id of ['prev', 'next', 'flip', 'known', 'learning']) $(id).disabled = !c;
    renderProgress();
    if (!c) {
      $('empty').textContent = S.onlyLearning && S.all.length
        ? 'Nothing left in "still learning". Untick the filter to review every card.'
        : 'No cards match this filter.';
      return;
    }
    $('front').replaceChildren(...frontFace(c));
    $('back').replaceChildren(...backFace(c));
    $('back').scrollTop = 0;
    const st = S.progress[c.id];
    $('known').classList.toggle('on', st === 'known');
    $('learning').classList.toggle('on', st === 'learning');
  }

  function renderProgress() {
    $('pos').textContent = S.deck.length ? `${S.i + 1} / ${S.deck.length}` : '0 / 0';
    const known = S.all.filter((c) => S.progress[c.id] === 'known').length;
    const learning = S.all.filter((c) => S.progress[c.id] === 'learning').length;
    $('tally').textContent = `${known} known · ${learning} learning · ${S.all.length} cards`;
    $('barKnown').style.width = S.all.length ? `${(100 * known) / S.all.length}%` : '0';
  }

  function buildDeck() {
    S.deck = S.all.filter((c) =>
      (S.cls === 'all' || c.class === S.cls) &&
      (!S.onlyLearning || S.progress[c.id] !== 'known'));
    S.i = 0;
    setFlipped(false, false);
    render();
  }

  function go(delta) {
    if (!S.deck.length) return;
    S.i = (S.i + delta + S.deck.length) % S.deck.length;
    setFlipped(false, false);
    render();
  }

  function mark(status) {
    const c = S.deck[S.i];
    if (!c) return;
    S.progress[c.id] = status;
    saveProgress();
    if (S.onlyLearning && status === 'known') {
      S.deck.splice(S.i, 1);
      if (S.i >= S.deck.length) S.i = 0;
      setFlipped(false, false);
      render();
    } else {
      go(1);
    }
  }

  function shuffle() {
    const d = S.deck;
    for (let k = d.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [d[k], d[j]] = [d[j], d[k]];
    }
    S.i = 0;
    setFlipped(false, false);
    render();
  }

  function jumpTo(id) {
    let idx = S.deck.findIndex((c) => c.id === id);
    if (idx < 0) { // not in the filtered view: clear filters
      S.cls = 'all'; $('cls').value = 'all';
      S.onlyLearning = false; $('onlyLearning').checked = false;
      buildDeck();
      idx = S.deck.findIndex((c) => c.id === id);
    }
    if (idx < 0) return;
    S.i = idx;
    /* Land on the back. Following a cross-link is reading, not testing yourself:
       you clicked the name because you wanted the explanation behind it. */
    setFlipped(true, false);
    render();
  }

  function setMode(mode) {
    S.mode = mode;
    for (const b of document.querySelectorAll('.seg button')) {
      const on = b.dataset.mode === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    setFlipped(false, false);
    render();
  }

  // ---------- wiring ----------

  let suppressClick = false;
  $('card').addEventListener('click', () => {
    if (suppressClick) return;
    setFlipped(!S.flipped);
  });
  $('flip').addEventListener('click', () => setFlipped(!S.flipped));
  $('prev').addEventListener('click', () => go(-1));
  $('next').addEventListener('click', () => go(1));
  $('known').addEventListener('click', () => mark('known'));
  $('learning').addEventListener('click', () => mark('learning'));
  $('shuffle').addEventListener('click', shuffle);
  $('cls').addEventListener('change', (e) => { S.cls = e.target.value; buildDeck(); });
  $('onlyLearning').addEventListener('change', (e) => { S.onlyLearning = e.target.checked; buildDeck(); });
  for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => setMode(b.dataset.mode));

  // Drop focus after a button click so Space flips the card instead of re-pressing the button.
  document.addEventListener('click', (e) => e.target.closest('button')?.blur());

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('select, input, textarea, .xref')) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const actions = {
      ' ': () => setFlipped(!S.flipped),
      Enter: () => setFlipped(!S.flipped),
      f: () => setFlipped(!S.flipped),
      ArrowRight: () => go(1),
      ArrowLeft: () => go(-1),
      k: () => mark('known'),
      l: () => mark('learning'),
      s: shuffle,
    };
    if (e.key === 'Escape') { hidePreview(); return; }
    if (actions[key] && S.deck.length) { e.preventDefault(); actions[key](); }
  });

  // Swipe left/right on touch screens to move between cards.
  let touch = null;
  $('stage').addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touch = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  $('stage').addEventListener('touchend', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 400);
      go(dx < 0 ? 1 : -1);
    }
  });

  // ---------- load ----------

  fetch('bank.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((cards) => {
      S.all = cards;
      S.byId = new Map(cards.map((c) => [c.id, c]));
      XREF.byTerm = window.Xref.buildIndex(cards);
      XREF.re = window.Xref.buildRegex(XREF.byTerm);
      const classes = [...new Set(cards.map((c) => c.class).filter(Boolean))].sort();
      for (const c of classes) $('cls').append(el('option', { value: c, text: c }));
      buildDeck();
    })
    .catch((err) => {
      $('card').hidden = true;
      $('empty').hidden = false;
      $('empty').textContent = `Couldn't load the deck (${err.message}).`;
    });
})();
