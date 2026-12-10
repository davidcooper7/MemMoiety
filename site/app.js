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

  function section(title, body, cls = '') {
    if (!body) return null;
    return el('section', { class: `b-sec ${cls}` }, el('h3', { text: title }), el('p', { text: body }));
  }

  function relatedChips(ids) {
    return ids.map((r) => {
      const target = S.byId.get(r);
      if (!target) return el('span', { class: 'chip muted', title: 'No card for this group yet', text: r });
      return el('button', {
        type: 'button', class: 'chip', text: target.name,
        onclick: (e) => { e.stopPropagation(); jumpTo(r); },
      });
    });
  }

  function backFace(c) {
    const ex = c.example && c.example.name;
    return [
      el('div', { class: 'b-head' },
        el('div', {},
          el('h2', { text: c.name }),
          c.pronunciation && el('p', { class: 'pron', text: c.pronunciation }),
          c.synonyms?.length && el('p', { class: 'syn', text: 'Also: ' + c.synonyms.join(', ') })),
        el('div', { class: 'badges' },
          c.class && el('span', { class: 'badge', text: c.class }),
          c.needs_review && el('span', { class: 'badge warn', title: 'Not yet checked by a human', text: 'Unreviewed' }))),
      el('div', { class: 'figs' },
        el('figure', { class: 'struct' },
          structImg(c.id, '', `Generic ${c.name} structure`),
          el('figcaption', { text: 'The group' })),
        ex && el('figure', { class: 'struct' },
          structImg(c.id, '.example', `${ex}, with the ${c.name} highlighted`),
          el('figcaption', {}, 'In ', el('strong', { text: ex })))),
      section('What it is', c.what_it_is),
      section('Tell it apart', c.disambiguation, 'callout'),
      section('Mnemonic', c.mnemonic, 'mnemo'),
      section('Med-chem notes', c.med_chem_notes),
      c.example_drugs?.length && section('Seen in', c.example_drugs.join(' · ')),
      c.related_groups?.length && el('section', { class: 'b-sec' },
        el('h3', { text: 'Review alongside' }),
        el('div', { class: 'chips' }, relatedChips(c.related_groups))),
    ].filter(Boolean);
  }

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
    setFlipped(false, false);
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
    if (e.target instanceof Element && e.target.closest('select, input, textarea')) return;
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
