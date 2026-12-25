'use strict';
/* Family Flashcards — study modes and games. Uses helpers from app.js. */

/* ---------------- shared helpers ---------------- */
function sides(c) { return Prefs.answerFirst ? { front: c.a, back: c.q } : { front: c.q, back: c.a }; }
function textSize(s) { const n = String(s).length; return n > 320 ? 'xs' : n > 180 ? 'sm' : n > 80 ? 'md' : 'lg'; }

function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'").replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), cur = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}
// Forgives capitals, punctuation and small typos. "A / B" in the sheet accepts either.
function isCorrect(given, answer) {
  const g = norm(given);
  if (!g) return false;
  const options = String(answer).split(/\s+\/\s+/).concat([answer]);
  return options.some(opt => {
    const a = norm(opt);
    if (!a) return false;
    if (a === g) return true;
    const sim = 1 - lev(a, g) / Math.max(a.length, g.length);
    return a.length <= 4 ? false : a.length <= 12 ? sim >= 0.8 : sim >= 0.9;
  });
}
// Lines up the typed words with the real answer; hit[i] is true for each answer word typed correctly.
function wordHits(given, answer) {
  const words = String(answer).split(/\s+/).filter(Boolean);
  const A = words.map(norm), G = norm(given).split(' ').filter(Boolean);
  const dp = Array.from({ length: A.length + 1 }, () => new Array(G.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = G.length - 1; j >= 0; j--)
    dp[i][j] = A[i] && A[i] === G[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Array(A.length).fill(false);
  for (let i = 0, j = 0; i < A.length && j < G.length;) {
    if (A[i] && A[i] === G[j]) { hit[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return { words, A, hit };
}
// 15 per correct word, but only 2 for a word that also appears in the question (easy to copy).
// A fully correct answer (typos forgiven) counts every word; no correct words is a 1-point try.
const COPIED_WORD_PTS = 2;
function typedPoints(given, answer, ok, prompt) {
  const inPrompt = new Set(norm(prompt || '').split(' ').filter(Boolean));
  const { A, hit } = wordHits(given, answer);
  let pts = 0;
  A.forEach((w, i) => { if (w && (ok || hit[i])) pts += inPrompt.has(w) ? COPIED_WORD_PTS : PTS.typedWord; });
  return pts || PTS.tryAgain;
}
const ptsLabel = n => `+${n} point${n === 1 ? '' : 's'}`;

// Marks which words of the correct answer were missing from what was typed.
function renderAnswer(given, answer, ok) {
  if (ok || !norm(given) || String(answer).split(/\s+/).filter(Boolean).length < 4) return h('div', { class: 'answer-text t-' + textSize(answer) }, answer);
  const { words, A, hit } = wordHits(given, answer);
  return h('div', { class: 'answer-text diff t-' + textSize(answer) },
    words.map((w, i) => [h('span', { class: hit[i] || !A[i] ? '' : 'missed' }, w), ' ']));
}

function distractors(card, n) {
  const back = sides(card).back, seen = new Set([norm(back)]), out = [];
  const same = shuffle(Cards.list.filter(x => x.cat === card.cat && x.id !== card.id));
  const other = shuffle(Cards.list.filter(x => x.cat !== card.cat));
  for (const x of same.concat(other)) {
    const b = sides(x).back, k = norm(b);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(b);
    if (out.length >= n) break;
  }
  return out;
}

function promptBlock(card, text, label) {
  return h('div', { class: 'prompt' },
    h('div', { class: 'prompt-top' }, catTag(card), h('span', { class: 'grow' }), speakBtn(text), starBtn(card.id)),
    label ? h('div', { class: 'prompt-label' }, label) : null,
    h('div', { class: 'prompt-text t-' + textSize(text) }, text));
}

function once(fn) { let called = false; return (...a) => { if (called) return; called = true; fn(...a); }; }

function resultPanel(o) {
  return h('div', { class: 'result' },
    o.big ? h('div', { class: 'result-big' }, o.big) : null,
    h('h2', null, o.title),
    o.sub ? h('p', { class: 'muted' }, o.sub) : null,
    o.extra || null,
    h('div', { class: 'stack' }, clean(o.buttons || [])));
}
function needCards(min, label) {
  const p = pool();
  if (p.length >= min) return p;
  toast(`${label} needs at least ${plural(min, 'card')}. Pick more categories.`);
  return null;
}

/* ---------------- look-alike answer choices (Learn levels 2-4) ---------------- */
let wordBankCache = null;
function allWords() {
  if (!wordBankCache || wordBankCache.list !== Cards.list) wordBankCache = { list: Cards.list, words: wordBankFor(Cards.list) };
  return wordBankCache.words;
}
// A stand-in for one word: a nearby number for numbers, otherwise a similar-length word from the cards.
function swapWord(core) {
  if (/^\d+$/.test(core)) {
    let n;
    do { n = +core + Math.floor(Math.random() * 61) - 30; } while (n === +core || n < 0);
    return String(n);
  }
  const low = core.toLowerCase(), cap = /^[A-Z]/.test(core);
  const near = allWords().filter(w => !/^\d+$/.test(w) && w.toLowerCase() !== low && Math.abs(w.length - core.length) <= 3);
  // prefer words with the same capitalization (names for names, ordinary words for ordinary words)
  const same = near.filter(w => /^[A-Z]/.test(w) === cap);
  const opts = same.length ? same : near;
  return opts.length ? matchCase(pick(opts), core) : null;
}
// n wrong choices that copy the real answer with `subs` words swapped (fewer if the answer is short).
function cloneChoices(card, subs, n) {
  const back = sides(card).back, toks = back.split(/(\s+)/), out = [], seen = new Set([norm(back)]);
  const wordIdx = [];
  toks.forEach((t, i) => { if (/[A-Za-z0-9]/.test(t)) wordIdx.push(i); });
  const meaty = wordIdx.filter(i => toks[i].replace(/[^A-Za-z0-9']/g, '').length >= 3);
  const k = Math.min(subs, wordIdx.length);
  for (let tries = 0; k && tries < 50 && out.length < n; tries++) {
    const spots = shuffle(meaty.length >= k ? meaty : wordIdx).slice(0, k), t2 = toks.slice();
    spots.forEach(i => {
      const m = t2[i].match(/^([^A-Za-z0-9']*)(.*?)([^A-Za-z0-9']*)$/), rep = swapWord(m[2]);
      if (rep) t2[i] = m[1] + rep + m[3];
    });
    const cand = t2.join(''), key = norm(cand);
    if (!seen.has(key)) { seen.add(key); out.push(cand); }
  }
  // fall back to ordinary wrong answers if too few look-alikes could be made
  if (out.length < n) distractors(card, n).forEach(d => { if (out.length < n && !seen.has(norm(d))) { seen.add(norm(d)); out.push(d); } });
  return out;
}

/* ---------------- question types ---------------- */
// opts.subs: make the wrong choices look-alikes of the answer with that many words swapped.
function askMC(card, done, opts) {
  opts = opts || {};
  const { front, back } = sides(card);
  const ds = opts.subs ? cloneChoices(card, opts.subs, 3) : distractors(card, 3);
  if (!ds.length) return askSelf(card, done);
  const finish = once(done);
  const fb = h('div', { class: 'feedback' });
  let answered = false;
  const choices = shuffle([back].concat(ds)).map(ch => {
    const b = h('button', { type: 'button', class: 'choice t-' + textSize(ch) }, ch);
    b.onclick = () => {
      if (answered) return;
      answered = true;
      const ok = ch === back;
      choices.forEach(x => { x.b.disabled = true; if (x.ch === back) x.b.classList.add('right'); });
      if (ok) { fb.replaceChildren(h('div', { class: 'fb ok' }, pick(['Correct!', 'Nice!', 'You got it!', 'Well done!']))); setTimeout(() => finish(true), 800); }
      else {
        b.classList.add('wrong');
        fb.replaceChildren(h('div', { class: 'fb bad' }, 'Not quite. The right answer is highlighted.'), btn('Continue', () => finish(false)));
      }
      idk.remove();
    };
    return { b, ch };
  });
  const idk = h('button', { class: 'link center-block', type: 'button', onclick: () => {
    if (answered) return; answered = true; idk.remove();
    choices.forEach(x => { x.b.disabled = true; if (x.ch === back) x.b.classList.add('right'); });
    fb.replaceChildren(btn('Continue', () => finish(false)));
  } }, "I don't know");
  return h('div', { class: 'q-wrap' }, promptBlock(card, front, opts.label || 'Choose the answer'),
    h('div', { class: 'choices' }, choices.map(x => x.b)), idk, fb);
}

function askWritten(card, done) {
  const { front, back } = sides(card);
  const finish = once(done);
  const long = back.length > 60;
  const input = long
    ? h('textarea', { class: 'input answer-input', rows: '4', placeholder: 'Type the answer', autocorrect: 'off', spellcheck: 'false' })
    : h('input', { class: 'input answer-input', type: 'text', placeholder: 'Type the answer', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  const res = h('div', { class: 'feedback' });
  const check = h('button', { class: 'btn primary', type: 'submit' }, 'Check');
  const idk = h('button', { class: 'btn ghost', type: 'button', onclick: () => grade('') }, "Don't know");
  const buttons = h('div', { class: 'row-btns' }, idk, check);
  let graded = false;
  function grade(val) {
    if (graded) return;
    graded = true; input.disabled = true; buttons.remove();
    const ok = isCorrect(val, back);
    const pts = typedPoints(val, back, ok, front), full = typedPoints(val, back, true, front);
    res.replaceChildren(...clean([
      h('div', { class: 'fb ' + (ok ? 'ok' : 'bad') }, ok ? 'Correct!' : val.trim() ? 'Not quite' : "Here's the answer",
        h('span', { class: 'fb-pts' }, ptsLabel(pts))),
      h('div', { class: 'fb-label' }, ok ? 'Answer' : 'Correct answer' + (val.trim() && back.split(/\s+/).length >= 4 ? ' (missed words underlined)' : '')),
      renderAnswer(val, back, ok),
      h('div', { class: 'row-btns' },
        !ok && val.trim() ? h('button', { class: 'btn ghost', type: 'button', onclick: () => finish(true, full) }, 'I was right') : null,
        btn('Continue', () => finish(ok, pts))),
    ]));
    if (ok) setTimeout(() => finish(true, pts), 1100);
  }
  const form = h('form', { class: 'write-form', onsubmit: e => { e.preventDefault(); grade(input.value); } }, input, buttons);
  setTimeout(() => input.focus(), 60);
  return h('div', { class: 'q-wrap' }, promptBlock(card, front, 'Type the answer'), form, res);
}

function askSelf(card, done) {
  const { front, back } = sides(card);
  const finish = once(done);
  const ans = h('div', { class: 'reveal hidden' }, h('div', { class: 'divider' }), h('div', { class: 'answer-text t-' + textSize(back) }, back));
  const row = h('div', { class: 'row-btns hidden' },
    h('button', { class: 'btn bad', type: 'button', onclick: () => finish(false) }, "I didn't know it"),
    h('button', { class: 'btn ok', type: 'button', onclick: () => finish(true) }, 'I knew it'));
  const show = btn('Show answer', () => { ans.classList.remove('hidden'); row.classList.remove('hidden'); show.remove(); }, 'primary big');
  return h('div', { class: 'q-wrap' }, h('div', { class: 'study-card' }, promptBlock(card, front, 'Say the answer in your head'), ans), show, row);
}

/* ---------------- Flashcards ---------------- */
function swipe(el, on) {
  let x0 = 0, y0 = 0, dx = 0, dy = 0, active = false, pid = null;
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    active = true; pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = dy = 0;
    el.style.transition = 'none';
  });
  el.addEventListener('pointermove', e => {
    if (!active || e.pointerId !== pid) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    if (Math.abs(dx) > 8) {
      el.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`;
      el.classList.toggle('lean-ok', dx > 50); el.classList.toggle('lean-bad', dx < -50);
    }
  });
  el.addEventListener('pointerup', () => {
    if (!active) return;
    active = false; el.style.transition = ''; el.classList.remove('lean-ok', 'lean-bad');
    if (Math.abs(dx) > 90) fly(el, dx > 0 ? 1 : -1, dx > 0 ? on.right : on.left);
    else { el.style.transform = ''; if (Math.abs(dx) < 8 && Math.abs(dy) < 8) on.tap(); }
  });
  el.addEventListener('pointercancel', () => { active = false; el.style.transition = ''; el.style.transform = ''; el.classList.remove('lean-ok', 'lean-bad'); });
}
function fly(el, dir, then) {
  if (el._gone) return;
  el._gone = true;
  el.style.transition = 'transform .25s ease-in, opacity .25s';
  el.style.transform = `translateX(${dir * 130}%) rotate(${dir * 16}deg)`;
  el.style.opacity = '0';
  setTimeout(then, 220);
}

MODES.flashcards = function () {
  const base = needCards(1, 'Flashcards'); if (!base) return;
  let shuffled = false;
  const shuffleBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Shuffle', onclick: () => {
    shuffled = !shuffled; shuffleBtn.classList.toggle('on', shuffled);
    toast(shuffled ? 'Shuffled' : 'Original order'); start(shuffled ? shuffle(base) : base.slice());
  } }, icon('shuffle'));
  const s = screen({ title: 'Flashcards', right: shuffleBtn });
  let deck, i, know, still, history;

  function start(cards) { deck = cards; i = 0; know = []; still = []; history = []; show(); }
  function show() {
    s.progress(i, deck.length);
    if (i >= deck.length) return summary();
    s.count(`${i + 1} / ${deck.length}`);
    const c = deck[i], { front, back } = sides(c);
    let flipped = false;
    const card = h('div', { class: 'flip' }, h('div', { class: 'flip-inner' },
      h('div', { class: 'face front' },
        h('div', { class: 'face-top' }, catTag(c), h('span', { class: 'grow' }), speakBtn(front), starBtn(c.id)),
        h('div', { class: 'face-text t-' + textSize(front) }, front),
        h('div', { class: 'face-hint' }, 'Tap to flip')),
      h('div', { class: 'face back' },
        h('div', { class: 'face-top' }, h('span', { class: 'face-label' }, 'Answer'), h('span', { class: 'grow' }), speakBtn(back)),
        h('div', { class: 'face-text t-' + textSize(back) }, back))));
    swipe(card, { tap: () => { flipped = !flipped; card.classList.toggle('flipped', flipped); }, left: () => answer(c, false), right: () => answer(c, true) });
    s.set([
      h('div', { class: 'fc-counts' }, h('span', { class: 'pill bad' }, `Still learning ${still.length}`), h('span', { class: 'pill ok' }, `Know ${know.length}`)),
      h('div', { class: 'fc-stage' }, card),
      h('div', { class: 'fc-controls' },
        h('button', { class: 'round-btn bad', type: 'button', 'aria-label': 'Still learning', onclick: () => fly(card, -1, () => answer(c, false)) }, icon('x')),
        h('button', { class: 'round-btn ghost', type: 'button', 'aria-label': 'Undo', disabled: !history.length, onclick: undo }, icon('undo')),
        h('button', { class: 'round-btn ok', type: 'button', 'aria-label': 'Know it', onclick: () => fly(card, 1, () => answer(c, true)) }, icon('check'))),
      h('p', { class: 'muted center small' }, 'Swipe right if you knew it, left if you are still learning.')]);
  }
  function answer(c, knew) {
    history.push({ i, c, prev: P.cards[c.id] ? Object.assign({}, P.cards[c.id]) : null, knew });
    recordResult(c.id, knew);
    (knew ? know : still).push(c);
    i++; show();
  }
  function undo() {
    const last = history.pop(); if (!last) return;
    restoreState(last.c.id, last.prev);
    const list = last.knew ? know : still; list.splice(list.lastIndexOf(last.c), 1);
    i = last.i; show();
  }
  function summary() {
    s.count('');
    s.set(resultPanel({
      big: `${know.length}/${deck.length}`,
      title: still.length ? 'Nice work! Keep going.' : 'You know them all!',
      sub: still.length ? `You are still learning ${plural(still.length, 'card')}.` : 'Every card in this round was a yes.',
      buttons: [
        still.length ? btn(`Keep studying ${plural(still.length, 'card')}`, () => start(shuffled ? shuffle(still) : still.slice())) : null,
        btn('Restart all cards', () => start(shuffled ? shuffle(base) : base.slice()), still.length ? 'ghost' : 'primary'),
        btn('Back home', () => goHome(), 'ghost')],
    }));
  }
  const onKey = e => {
    if (i >= deck.length) return;
    if (e.key === ' ') { e.preventDefault(); const f = document.querySelector('.flip'); if (f) f.classList.toggle('flipped'); }
    if (e.key === 'ArrowRight') { const f = document.querySelector('.flip'); if (f) fly(f, 1, () => answer(deck[i], true)); }
    if (e.key === 'ArrowLeft') { const f = document.querySelector('.flip'); if (f) fly(f, -1, () => answer(deck[i], false)); }
  };
  document.addEventListener('keydown', onKey);
  onCleanup(() => document.removeEventListener('keydown', onKey));
  start(base.slice());
};

/* ---------------- Review (check yourself, rate the difficulty) ---------------- */
MODES.review = function () {
  const base = needCards(1, 'Review'); if (!base) return;
  const s = screen({ title: 'Review' });
  let keyHandler = null;
  const onKey = e => { if (keyHandler) keyHandler(e); };
  document.addEventListener('keydown', onKey);
  onCleanup(() => document.removeEventListener('keydown', onKey));
  const now = Date.now();
  const due = base.filter(c => isDue(c.id)).sort((a, b) => P.cards[a.id].d - P.cards[b.id].d);
  const fresh = base.filter(c => mastery(c.id) === 'new').slice(0, 15);
  const queue = due.concat(fresh);
  if (!queue.length) {
    const next = base.map(c => (P.cards[c.id] || {}).d).filter(Boolean).sort((a, b) => a - b)[0];
    s.set(resultPanel({
      big: '✓', title: 'All caught up!',
      sub: 'Nothing is due right now.' + (next ? ` The next card comes back in ${fmtInterval(next - now)}.` : ''),
      buttons: [btn('Practice the hardest cards anyway', () => run(prioritize(base).slice(0, 20))), btn('Back home', () => goHome(), 'ghost')],
    }));
    return;
  }
  run(queue);

  function run(q) {
    q = q.slice();
    const total = q.length, tally = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let done = 0;
    function show() {
      s.progress(done, total);
      if (!q.length) return finish();
      s.count(`${done + 1} / ${total}`);
      const c = q[0], { front, back } = sides(c);
      const ans = h('div', { class: 'reveal hidden' }, h('div', { class: 'divider' }), h('div', { class: 'answer-text t-' + textSize(back) }, back));
      const t = Date.now();
      const rateRow = h('div', { class: 'rate-row hidden' }, [1, 2, 3, 4].map(r =>
        h('button', { class: 'rate r' + r, type: 'button', onclick: () => doRate(r) },
          h('b', null, RATE_NAMES[r]), h('small', null, fmtInterval(nextState(P.cards[c.id], r, t).d - t)))));
      const hint = h('p', { class: 'muted center small' }, 'Answer in your head, then tap Show answer.');
      const showBtn = btn('Show answer', reveal, 'primary big');
      function reveal() { ans.classList.remove('hidden'); showBtn.remove(); hint.textContent = 'How hard was it? The time shows when you will see it again.'; rateRow.classList.remove('hidden'); }
      function doRate(r) {
        rate(c.id, r); tally[r]++; q.shift();
        if (r === 1) q.splice(Math.min(q.length, 3), 0, c); else done++;
        show();
      }
      s.set([h('div', { class: 'study-card' }, promptBlock(c, front, 'Question'), ans), hint, showBtn, rateRow]);
      keyHandler = e => {
        if (!rateRow.classList.contains('hidden') && '1234'.includes(e.key)) doRate(+e.key);
        else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (showBtn.isConnected) reveal(); }
      };
    }
    function finish() {
      keyHandler = null; s.count('');
      s.set(resultPanel({
        big: String(total), title: 'Review complete',
        sub: `Again ${tally[1]} · Hard ${tally[2]} · Good ${tally[3]} · Easy ${tally[4]}`,
        extra: h('p', { class: 'muted' }, 'Cards you found hard will come back sooner.'),
        buttons: [btn('Back home', () => goHome())],
      }));
    }
    show();
  }
};

/* ---------------- Learn (adaptive rounds) ---------------- */
// Learn levels: level 1 has ordinary wrong choices; on levels 2-4 the wrong choices are copies of the
// real answer with 3, 2, then 1 word swapped. Every 10 correct answers moves up a level (4 is the top).
// Levels reset each new day, like the games.
const LEARN_SUBS = { 2: 3, 3: 2, 4: 1 }, LEARN_PER_LEVEL = 10, LEARN_MAX_LEVEL = 4;
const swapLabel = n => `Pick the exact answer. The others differ by ${n === 1 ? 'one word' : n + ' words'}.`;
MODES.learn = function () {
  const base = needCards(2, 'Learn'); if (!base) return;
  const s = screen({ title: 'Learn' });
  let candidates = prioritize(base.filter(c => mastery(c.id) !== 'mastered'));
  if (candidates.length < 2) candidates = prioritize(base);
  const items = candidates.slice(0, 20).map(c => ({ c, stage: 0 }));
  let round = 0, { level, count: rightCount } = dailyLevel('learn');
  const levelText = () => level >= LEARN_MAX_LEVEL ? `Level ${level} (top)` : `Level ${level} · ${rightCount}/${LEARN_PER_LEVEL}`;
  const prog = () => { s.progress(items.reduce((a, x) => a + x.stage, 0), items.length * 2); s.count(`${levelText()} · ${items.filter(x => x.stage >= 2).length}/${items.length} learned`); };
  function countRight() {
    if (level >= LEARN_MAX_LEVEL) return;
    rightCount++;
    if (rightCount >= LEARN_PER_LEVEL) {
      level++; rightCount = 0;
      toast(`Level up! Level ${level}: the wrong choices now differ by only ${LEARN_SUBS[level] === 1 ? 'one word' : LEARN_SUBS[level] + ' words'}.`, 4000);
    }
    saveDailyLevel('learn', { level, count: rightCount });
  }

  function nextRound() {
    const pending = items.filter(x => x.stage < 2);
    if (!pending.length) return finished();
    round++;
    const batch = pending.slice(0, 7), results = [];
    let qi = 0;
    const ask = () => {
      prog();
      if (qi >= batch.length) return roundSummary(batch, results);
      const it = batch[qi];
      const handler = (ok, pts) => { recordResult(it.c.id, ok, pts); if (ok) { it.stage++; countRight(); } results.push({ it, ok }); qi++; ask(); };
      const long = sides(it.c).back.length > 80;
      const subs = LEARN_SUBS[level];
      s.set(it.stage === 0 ? askMC(it.c, handler, subs ? { subs, label: swapLabel(subs) } : {})
        : long ? askSelf(it.c, handler) : askWritten(it.c, handler));
    };
    ask();
  }
  function roundSummary(batch, results) {
    const right = results.filter(r => r.ok).length;
    s.set(resultPanel({
      big: `${right}/${results.length}`, title: `Round ${round} done`,
      sub: `${items.filter(x => x.stage >= 2).length} of ${items.length} cards learned so far.`,
      extra: h('div', { class: 'list compact' }, batch.map(it => h('div', { class: 'row' },
        h('span', { class: 'dot ' + (it.stage >= 2 ? 'mastered' : it.stage === 1 ? 'learning' : 'new') }),
        h('div', { class: 'row-text' }, h('div', { class: 'row-q' }, sides(it.c).front), h('div', { class: 'row-a' }, sides(it.c).back))))),
      buttons: [btn('Continue', nextRound), btn('Back home', () => goHome(), 'ghost')],
    }));
  }
  function finished() {
    s.count('');
    s.set(resultPanel({
      big: '★', title: `You learned ${plural(items.length, 'card')}!`,
      sub: 'Each card was answered right as multiple choice and then from memory.',
      buttons: [btn('Learn more cards', () => MODES.learn()), btn('Back home', () => goHome(), 'ghost')],
    }));
  }
  nextRound();
};

/* ---------------- Write ---------------- */
MODES.write = function () {
  const base = needCards(1, 'Write'); if (!base) return;
  const s = screen({ title: 'Write' });
  function run(cards) {
    let i = 0, right = 0; const missed = [];
    const next = () => {
      s.progress(i, cards.length);
      if (i >= cards.length) return summary();
      s.count(`${i + 1} / ${cards.length}`);
      const c = cards[i];
      s.set(askWritten(c, (ok, pts) => { recordResult(c.id, ok, pts); if (ok) right++; else missed.push(c); i++; next(); }));
    };
    const summary = () => {
      s.count('');
      s.set(resultPanel({
        big: Math.round(right / cards.length * 100) + '%', title: missed.length ? 'Round complete' : 'Perfect round!',
        sub: `${right} of ${cards.length} correct.`,
        buttons: [missed.length ? btn(`Practice the ${plural(missed.length, 'missed card')}`, () => run(shuffle(missed))) : null,
          btn('Start over', () => MODES.write(), missed.length ? 'ghost' : 'primary'), btn('Back home', () => goHome(), 'ghost')],
      }));
    };
    next();
  }
  run(prioritize(base));
};

/* ---------------- Test ---------------- */
const TYPE_NAMES = { mc: 'Multiple choice', tf: 'True or false', wr: 'Written' };
MODES.test = function () {
  const base = needCards(2, 'Test'); if (!base) return;
  const s = screen({ title: 'Test', noProgress: true });
  const opts = [5, 10, 20].filter(n => n < base.length).concat(base.length);
  let n = opts.includes(10) ? 10 : opts[opts.length - 1];
  const types = { mc: true, tf: true, wr: true };
  const seg = h('div', { class: 'seg' });
  const drawSeg = () => seg.replaceChildren(...opts.map(o => h('button', { type: 'button', class: 'seg-btn' + (o === n ? ' on' : ''), onclick: () => { n = o; drawSeg(); } }, o === base.length && !([5, 10, 20].includes(o)) ? `All ${o}` : String(o))));
  drawSeg();
  s.set(h('div', { class: 'setup' },
    h('h2', null, 'Set up your test'),
    h('p', { class: 'label' }, 'Number of questions'), seg,
    h('p', { class: 'label' }, 'Question types'),
    h('div', { class: 'options' }, Object.keys(TYPE_NAMES).map(k => toggleRow(TYPE_NAMES[k], types[k], v => { types[k] = v; }))),
    btn('Start test', () => {
      if (!Object.values(types).some(Boolean)) return toast('Pick at least one question type');
      runTest(s, shuffle(prioritize(base).slice(0, n)), types);
    }, 'primary big')));
};
function runTest(s, cards, types) {
  const enabled = Object.keys(types).filter(k => types[k]);
  const qs = cards.map(c => {
    const { front, back } = sides(c);
    let t = pick(enabled);
    if (t === 'wr' && back.length > 100 && enabled.length > 1) t = pick(enabled.filter(x => x !== 'wr'));
    const ds = distractors(c, 3);
    if (t !== 'wr' && !ds.length) t = 'wr';
    const q = { c, t, front, back, answer: null };
    if (t === 'mc') q.choices = shuffle([back].concat(ds));
    if (t === 'tf') { q.truth = Math.random() < 0.5; q.shown = q.truth ? back : ds[0]; }
    return q;
  });
  s.count(plural(qs.length, 'question'));
  const sections = qs.map((q, i) => {
    const body = h('div', { class: 'tq-body' });
    if (q.t === 'mc' || q.t === 'tf') {
      const opts = q.t === 'mc' ? q.choices.map(ch => [ch, ch]) : [['True', true], ['False', false]];
      if (q.t === 'tf') body.append(h('div', { class: 'tf-shown' }, h('span', { class: 'fb-label' }, 'Is this the answer?'), h('div', { class: 't-' + textSize(q.shown) }, q.shown)));
      q.btns = opts.map(([label, val]) => {
        const b = h('button', { type: 'button', class: 'choice' + (q.t === 'tf' ? ' tf' : ' t-' + textSize(label)) }, label);
        b._v = val;
        b.onclick = () => { if (q.locked) return; q.answer = val; q.btns.forEach(x => x.classList.toggle('picked', x === b)); };
        return b;
      });
      body.append(h('div', { class: q.t === 'tf' ? 'tf-row' : 'choices' }, q.btns));
    } else {
      q.input = q.back.length > 60
        ? h('textarea', { class: 'input', rows: '3', placeholder: 'Type the answer', autocorrect: 'off', spellcheck: 'false' })
        : h('input', { class: 'input', type: 'text', placeholder: 'Type the answer', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' });
      body.append(q.input);
    }
    q.sec = h('section', { class: 'tq' },
      h('div', { class: 'tq-head' }, h('span', null, `${i + 1} of ${qs.length}`), h('span', null, TYPE_NAMES[q.t])),
      h('div', { class: 'tq-prompt t-' + textSize(q.front) }, q.front), body);
    return q.sec;
  });
  const banner = h('div', { class: 'test-banner hidden' });
  const after = h('div', { class: 'stack' });
  const submit = btn('Submit test', grade, 'primary big');
  s.set([banner, sections, submit, after]);

  function grade() {
    const blank = qs.filter(q => q.t === 'wr' ? !q.input.value.trim() : q.answer === null).length;
    if (blank && !confirm(`${plural(blank, 'question')} not answered. Submit anyway?`)) return;
    let right = 0, earned = 0; const missed = [];
    qs.forEach(q => {
      q.locked = true;
      let ok, pts;
      if (q.t === 'mc') ok = q.answer !== null && q.answer === q.back;
      else if (q.t === 'tf') ok = q.answer === q.truth;
      else { ok = isCorrect(q.input.value, q.back); q.input.disabled = true; pts = typedPoints(q.input.value, q.back, ok, q.front); }
      if (pts == null) pts = ok ? PTS.tapRight : PTS.tryAgain;
      earned += pts;
      recordResult(q.c.id, ok, pts);
      if (ok) right++; else missed.push(q.c);
      q.sec.classList.add(ok ? 'right' : 'wrong');
      if (q.btns) q.btns.forEach(b => {
        b.disabled = true;
        if (q.t === 'mc' && b._v === q.back) b.classList.add('right');
        if (q.t === 'tf' && b._v === q.truth) b.classList.add('right');
        if (b.classList.contains('picked') && !b.classList.contains('right')) b.classList.add('wrong');
      });
      if (!ok) q.sec.append(h('div', { class: 'tq-correct' }, h('span', { class: 'fb-label' }, 'Correct answer'), h('div', null, q.back)));
    });
    const pct = Math.round(right / qs.length * 100);
    banner.classList.remove('hidden');
    banner.replaceChildren(h('div', { class: 'result-big' }, pct + '%'), h('div', null, `${right} of ${qs.length} correct · ${ptsLabel(earned)}`),
      h('p', { class: 'muted' }, pct >= 90 ? 'Excellent work!' : pct >= 70 ? 'Nice job. Keep it up.' : 'Keep practicing. You will get there.'));
    submit.remove();
    after.replaceChildren(...clean([
      missed.length ? btn(`Retest the ${plural(missed.length, 'missed question')}`, () => { runTest(s, shuffle(missed), types); window.scrollTo(0, 0); }) : null,
      btn('New test', () => MODES.test(), 'ghost'), btn('Back home', () => goHome(), 'ghost')]));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/* ---------------- Match ---------------- */
// Match only works well with short cards: fewer than 10 words on each side.
const MATCH_MAX_WORDS = 9;
const wordCount = s => String(s).split(/\s+/).filter(Boolean).length;
MODES.match = function () {
  const base = pool().filter(c => wordCount(c.q) <= MATCH_MAX_WORDS && wordCount(c.a) <= MATCH_MAX_WORDS);
  if (base.length < 2) {
    toast(`Match uses only short cards (under 10 words on each side). ${base.length ? 'Only 1 card in these categories qualifies' : 'No cards in these categories qualify'}. Try picking more categories.`, 4500);
    return;
  }
  const s = screen({ title: 'Match', noProgress: true });
  const key = 'match:' + selectedCats().slice().sort().join('|') + (Prefs.starred ? ':starred' : '') + (Prefs.answerFirst ? ':swap' : '');
  let raf = null;
  onCleanup(() => cancelAnimationFrame(raf));
  const fmt = ms => (ms / 1000).toFixed(1) + 's';

  function intro() {
    const best = P.best[key];
    s.count('');
    s.set(resultPanel({
      big: icon('grid'), title: 'Match',
      sub: 'Tap a question, then tap its answer. Clear the board as fast as you can. A wrong match adds 1 second.',
      extra: best ? h('p', { class: 'pill ok' }, `Your best: ${fmt(best)}`) : null,
      buttons: [btn('Start game', play, 'primary big'), btn('Back home', () => goHome(), 'ghost')],
    }));
  }
  function play() {
    const chosen = [], fronts = new Set(), backs = new Set();
    for (const c of prioritize(base)) {
      const { front, back } = sides(c), f = norm(front), b = norm(back);
      if (fronts.has(f) || backs.has(b) || fronts.has(b) || backs.has(f)) continue;
      fronts.add(f); backs.add(b); chosen.push(c);
      if (chosen.length >= 6) break;
    }
    const tiles = shuffle(chosen.flatMap(c => [{ id: c.id, side: 'q', text: sides(c).front }, { id: c.id, side: 'a', text: sides(c).back }]));
    let sel = null, left = chosen.length, penalty = 0, finished = false;
    const t0 = performance.now();
    const tick = () => { s.count(fmt(performance.now() - t0 + penalty)); raf = requestAnimationFrame(tick); };
    tick();
    tiles.forEach(t => {
      const len = t.text.length;
      t.el = h('button', { type: 'button', class: 'tile ' + (len > 110 ? 'xs' : len > 60 ? 'sm' : len > 25 ? 'md' : 'lg') + (t.side === 'q' ? ' q' : '') }, h('span', null, t.text));
      t.el.onclick = () => tap(t);
    });
    function tap(t) {
      if (t.gone || finished) return;
      if (sel === t) { t.el.classList.remove('sel'); sel = null; return; }
      if (!sel) { sel = t; t.el.classList.add('sel'); return; }
      const a = sel; sel = null; a.el.classList.remove('sel');
      if (a.id === t.id) {
        a.gone = t.gone = true;
        a.el.classList.add('ok'); t.el.classList.add('ok');
        setTimeout(() => { a.el.classList.add('gone'); t.el.classList.add('gone'); }, 250);
        if (--left === 0) done(performance.now() - t0 + penalty);
      } else {
        penalty += 1000;
        [a, t].forEach(x => { x.el.classList.add('bad'); setTimeout(() => x.el.classList.remove('bad'), 450); });
      }
    }
    function done(ms) {
      finished = true; cancelAnimationFrame(raf);
      const prev = P.best[key], record = !prev || ms < prev;
      if (record) P.best[key] = Math.round(ms);
      addXP(PTS.match); touchDay(); saveProgress();
      setTimeout(() => {
        s.count(fmt(ms));
        s.set(resultPanel({
          big: fmt(ms), title: record ? (prev ? 'New record!' : 'Board cleared!') : 'Board cleared!',
          sub: prev ? (record ? `You beat your old best of ${fmt(prev)}.` : `Your best is ${fmt(prev)}.`) : 'This is your best time to beat.',
          extra: penalty ? h('p', { class: 'muted small' }, `Includes ${penalty / 1000}s of penalties.`) : null,
          buttons: [btn('Play again', play, 'primary big'), btn('Back home', () => goHome(), 'ghost')],
        }));
      }, 450);
    }
    s.set(h('div', { class: 'match-grid' }, tiles.map(t => t.el)));
  }
  intro();
};

/* ---------------- Dunk Tank (letter guessing game) ---------------- */
// Levels: every 3 dunks moves up a level. Level N hides N words, allows 4 + 2(N-1) misses,
// and the man gets fatter. Levels reset each new day.
const DUNKS_PER_LEVEL = 3;
const DUNK_WORD_PTS = 10; // per hidden word solved, dunked or not
const dunkMisses = level => 4 + 2 * (level - 1);
const STOP = new Set(['which', 'their', 'there', 'these', 'those', 'about', 'would', 'could', 'should', 'shall', 'unto', 'where', 'while', 'being', 'thine', 'other']);
const DUNK_SVG = `
<svg viewBox="0 0 240 200" class="dunk-svg" role="img" aria-label="A man sitting over a dunk tank">
  <rect x="20" y="104" width="148" height="90" rx="8" class="tank-back"/>
  <rect x="24" y="126" width="140" height="64" rx="4" class="water"/>
  <rect x="166" y="28" width="8" height="166" rx="2" class="post"/>
  <rect x="174" y="91" width="22" height="5" class="post"/>
  <g class="target">
    <circle cx="214" cy="94" r="21" class="ring-w"/>
    <circle cx="214" cy="94" r="15" class="ring-r"/>
    <circle cx="214" cy="94" r="9" class="ring-w"/>
    <circle cx="214" cy="94" r="4" class="ring-r"/>
  </g>
  <g class="hits"></g>
  <g class="man">
    <path d="M90 98 L108 100 L110 124" class="leg"/>
    <path d="M88 98 L100 104 L98 126" class="leg"/>
    <path d="M90 72 L90 98" class="torso"/>
    <ellipse cx="91" cy="89" rx="0" ry="0" class="belly"/>
    <path d="M90 78 L76 94" class="arm arm-l"/>
    <path d="M90 78 L104 94" class="arm arm-r"/>
    <circle cx="90" cy="59" r="12" class="skin"/>
    <circle cx="86" cy="57" r="1.5" class="eye"/>
    <circle cx="94" cy="57" r="1.5" class="eye"/>
    <path d="M85 63 Q90 67 95 63" class="mouth"/>
    <path d="M83.5 57.5 Q86 54.5 88.5 57.5" class="eye-laugh"/>
    <path d="M91.5 57.5 Q94 54.5 96.5 57.5" class="eye-laugh"/>
    <path d="M84 61.5 Q90 72 96 61.5 Z" class="mouth-laugh"/>
    <g class="hat-g">
      <path d="M76 49 H104" class="hat-brim"/>
      <rect x="81" y="40" width="18" height="9" rx="1.5" class="hat"/>
    </g>
  </g>
  <g class="seat"><rect x="58" y="98" width="110" height="7" rx="2"/></g>
  <rect x="24" y="126" width="140" height="64" rx="4" class="water-front"/>
  <rect x="20" y="104" width="148" height="90" rx="8" class="tank-front"/>
  <text x="108" y="100" class="haha">HA HA!</text>
  <g class="splash">
    <ellipse class="plume" cx="90" cy="128" rx="10" ry="5"/>
    <ellipse class="ripple" cx="90" cy="127" rx="12" ry="3"/>
    <circle cx="90" cy="126" r="5" style="--dx:-58px;--dy:-70px"/>
    <circle cx="90" cy="126" r="4" style="--dx:-30px;--dy:-96px"/>
    <circle cx="90" cy="126" r="6" style="--dx:-6px;--dy:-112px"/>
    <circle cx="90" cy="126" r="4" style="--dx:18px;--dy:-100px"/>
    <circle cx="90" cy="126" r="5" style="--dx:44px;--dy:-80px"/>
    <circle cx="90" cy="126" r="3" style="--dx:66px;--dy:-52px"/>
    <circle cx="90" cy="126" r="3" style="--dx:-76px;--dy:-40px"/>
    <circle cx="90" cy="126" r="4" style="--dx:-44px;--dy:-28px"/>
    <circle cx="90" cy="126" r="3" style="--dx:34px;--dy:-34px"/>
    <circle cx="90" cy="126" r="2.5" style="--dx:-20px;--dy:-60px"/>
    <circle cx="90" cy="126" r="2.5" style="--dx:6px;--dy:-76px"/>
    <circle cx="90" cy="126" r="3" style="--dx:58px;--dy:-108px"/>
    <circle cx="90" cy="126" r="3" style="--dx:-64px;--dy:-104px"/>
    <circle cx="90" cy="126" r="2" style="--dx:82px;--dy:-22px"/>
  </g>
</svg>`;

// Short answers are guessed whole. Long ones hide up to n words, spread apart.
function pickPuzzle(card, n) {
  const { front, back } = sides(card);
  const all = { clue: front, text: back, ranges: [{ s: 0, e: back.length }], whole: true };
  if ((back.match(/[a-z]/gi) || []).length <= 24) return all;
  const re = /[A-Za-z][A-Za-z']*[A-Za-z]/g, words = [];
  let m;
  while ((m = re.exec(back))) {
    const w = m[0].replace(/'/g, '');
    if (w.length >= 5 && !STOP.has(w.toLowerCase())) words.push({ s: m.index, e: m.index + m[0].length, len: w.length });
  }
  if (!words.length) return all;
  const ordered = shuffle(words.filter(w => w.len >= 6)).concat(shuffle(words.filter(w => w.len < 6)));
  const chosen = [];
  for (const w of ordered) { if (chosen.length >= n) break; if (!chosen.some(x => Math.abs(x.s - w.s) < 14)) chosen.push(w); }
  for (const w of ordered) { if (chosen.length >= n) break; if (!chosen.includes(w)) chosen.push(w); }
  return { clue: front, text: back, ranges: chosen.sort((a, b) => a.s - b.s).map(w => ({ s: w.s, e: w.e })), whole: false };
}
// The man gets fatter each level: thicker body, a round belly, a fuller face.
function fattenMan(svg, level) {
  const L = Math.min(level, 6) - 1, q = sel => svg.querySelector(sel);
  q('.torso').style.strokeWidth = 12 + 6 * L;
  const belly = q('.belly'), r = L ? 8 + 5 * L : 0;
  belly.setAttribute('rx', r); belly.setAttribute('ry', Math.round(r * 0.85));
  svg.querySelectorAll('.leg').forEach(el => { el.style.strokeWidth = 6 + 1.5 * L; });
  svg.querySelectorAll('.arm').forEach(el => { el.style.strokeWidth = 5 + L; });
  const head = 12 + 0.9 * L;
  q('.skin').setAttribute('r', head);
  q('.hat-g').setAttribute('transform', `translate(0 ${-(head - 12)})`);
}

MODES.dunk = function () {
  const base = needCards(1, 'Dunk Tank'); if (!base) return;
  const s = screen({ title: 'Dunk Tank', noProgress: true, cls: 'compact' });
  let order = prioritize(base), idx = 0, run = 0, guessFn = null;
  let { level, count: dunks } = dailyLevel('dunk');
  const onKey = e => { if (guessFn && /^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey) guessFn(e.key.toLowerCase()); };
  document.addEventListener('keydown', onKey);
  onCleanup(() => document.removeEventListener('keydown', onKey));
  const levelLabel = () => `Level ${level} · ${dunks}/${DUNKS_PER_LEVEL} dunks`;

  function game() {
    if (idx >= order.length) { order = prioritize(base); idx = 0; }
    const c = order[idx++], pz = pickPuzzle(c, level), maxMiss = dunkMisses(level);
    // The hidden words are guessed one at a time; only the current word's letters count.
    // One pool of balls (misses) covers the whole card. 10 points per word solved.
    const rangeOf = i => pz.ranges.findIndex(r => i >= r.s && i < r.e);
    const lettersOf = r => { const set = new Set(); for (let i = r.s; i < r.e; i++) if (/[a-z]/i.test(pz.text[i])) set.add(pz.text[i].toLowerCase()); return set; };
    const wordsIn = r => Math.max(1, pz.text.slice(r.s, r.e).split(/\s+/).filter(w => /[a-z]/i.test(w)).length);
    let cur = 0, need = lettersOf(pz.ranges[0]), used = new Set(), solvedWords = 0;
    const keys = {};
    let misses = 0, over = false;
    const best = P.best['max:dunk'] || 0;
    s.count(levelLabel());

    const art = h('div', { class: 'dunk-art', html: DUNK_SVG });
    const svg = art.firstElementChild;
    fattenMan(svg, level);
    const balls = h('div', { class: 'balls', 'aria-label': 'Balls thrown' });
    const paintBalls = () => balls.replaceChildren(...Array.from({ length: maxMiss }, (_, i) => h('span', { class: 'b' + (i < misses ? ' used' : '') })));
    const puzzle = h('div', { class: 'puzzle' + (pz.whole ? '' : ' ctx') + (pz.text.length > 300 ? ' long' : '') });
    function paintPuzzle() {
      const parts = []; let i = 0;
      for (const tok of pz.text.split(/(\s+)/)) {
        if (!tok) continue;
        if (/^\s+$/.test(tok)) { parts.push(' '); i += tok.length; continue; }
        const word = h('span', { class: 'pw' });
        for (const ch of tok) {
          const r = rangeOf(i);
          if (r >= 0 && /[a-z]/i.test(ch)) {
            // solved words show fully; the current word shows guessed letters; later words wait
            const shown = r < cur || (r === cur && used.has(ch.toLowerCase()));
            const state = shown ? ' shown' : over ? ' missed' : r === cur ? ' current' : ' later';
            word.append(h('span', { class: 'slot' + state }, shown || over ? ch : '\u00a0'));
          } else word.append(h('span', { class: r >= 0 ? 'fixed' : 'ctx-ch' }, ch));
          i += ch.length;
        }
        parts.push(word);
      }
      puzzle.replaceChildren(...parts);
    }
    const total = pz.ranges.length;
    const intro = () => total > 1
      ? `Word ${cur + 1} of ${total}: guess the highlighted word one letter at a time. Solve all ${total} words to dunk him! ${maxMiss - misses} misses left.`
      : `Guess ${pz.whole ? 'the answer' : 'the missing word'} one letter at a time. Each right letter hits the target. Finish to dunk him! ${maxMiss} misses and he stays dry.`;
    const msg = h('p', { class: 'dunk-msg' }, intro());
    const kb = h('div', { class: 'kb' }, ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map(row =>
      h('div', { class: 'kb-row' }, row.split('').map(l => {
        const b = h('button', { type: 'button', class: 'key', 'aria-label': 'Letter ' + l.toUpperCase() }, l.toUpperCase());
        b.onclick = () => guess(l); keys[l] = b; return b;
      }))));
    const actions = h('div', { class: 'row-btns' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => lose(true) }, 'Give up'));

    function guess(l) {
      if (over || used.has(l)) return;
      used.add(l);
      const b = keys[l]; b.disabled = true;
      if (need.has(l)) {
        b.classList.add('hit'); paintPuzzle();
        if (![...need].every(x => used.has(x))) { throwBall('hit'); return; }
        // this word is solved
        solvedWords += wordsIn(pz.ranges[cur]);
        cur++;
        if (cur >= total) { win(); return; }
        throwBall('hit');
        nextWord();
      } else {
        b.classList.add('miss'); misses++; paintBalls();
        throwBall('miss', () => replay(svg, 'taunt'));
        if (misses >= maxMiss) setTimeout(() => lose(false), 700);
        else if (total > 1) msg.textContent = intro();
      }
    }
    // Move on to the next hidden word with a fresh keyboard.
    function nextWord() {
      need = lettersOf(pz.ranges[cur]); used = new Set();
      setTimeout(() => {
        if (over) return;
        Object.values(keys).forEach(k => { k.disabled = false; k.classList.remove('hit', 'miss'); });
        paintPuzzle();
        msg.replaceChildren(h('b', { class: 'ok-text' }, `Word ${cur} solved! `), intro());
      }, 450);
    }
    const replay = (el, cls) => { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };
    // kind: 'miss' flies past the target, 'hit' bounces off it, 'final' strikes the bullseye.
    function throwBall(kind, then) {
      const ball = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      ball.setAttribute('cx', 12); ball.setAttribute('cy', 186); ball.setAttribute('r', 6);
      ball.setAttribute('class', 'ball');
      svg.append(ball);
      const T = (x, y) => ({ transform: `translate(${x - 12}px,${y - 186}px)`, opacity: 1 });
      let frames, contact;
      if (kind === 'miss') {
        const p = pick([
          [[110, 64], [234, 24], [262, 4]],    // sails over the top
          [[96, 116], [176, 170], [192, 206]],  // falls short
          [[122, 96], [238, 132], [266, 154]],  // goes wide underneath
        ]);
        frames = [T(12, 186), Object.assign(T(...p[0]), { offset: 0.35 }), Object.assign(T(...p[1]), { offset: 0.8 }), Object.assign(T(...p[2]), { opacity: 0 })];
        contact = 0.8;
      } else {
        const fin = kind === 'final';
        const tx = 214 + (fin ? 0 : pick([-9, -5, 5, 9])), ty = 94 + (fin ? 0 : pick([-8, -4, 4, 8]));
        frames = [T(12, 186), Object.assign(T((12 + tx) / 2, ty - 56), { offset: 0.3 }), Object.assign(T(tx, ty), { offset: 0.55 })];
        frames = frames.concat(fin
          ? [Object.assign(T(tx - 20, ty + 34), { opacity: 0 })]
          : [Object.assign(T(tx - 36, ty + 28), { offset: 0.8 }), Object.assign(T(tx - 56, 198), { opacity: 0 })]);
        contact = 0.55;
      }
      const dur = 700;
      const atContact = () => { if (kind !== 'miss') replay(svg.querySelector('.target'), 'struck'); if (then) then(); };
      if (ball.animate) {
        ball.animate(frames, { duration: dur, easing: 'linear' }).onfinish = () => ball.remove();
        setTimeout(atContact, dur * contact);
      } else { ball.remove(); atContact(); }
    }
    function win() {
      over = true; guessFn = null; run++;
      if (run > best) { P.best['max:dunk'] = run; }
      const pts = solvedWords * DUNK_WORD_PTS;
      recordResult(c.id, true, pts);
      showArt();
      throwBall('final', () => { svg.classList.add('dunked'); replay(art, 'shake'); });
      dunks++;
      const up = dunks >= DUNKS_PER_LEVEL;
      if (up) { level++; dunks = 0; }
      saveDailyLevel('dunk', { level, count: dunks });
      s.count(levelLabel());
      msg.replaceChildren(h('b', { class: 'splash-text' }, 'SPLASH! You dunked him!'), ` ${ptsLabel(pts)}. ${run > 1 ? `That's ${run} dunks in a row.` : ''}${run > best && best ? ' New record!' : ''}`,
        up ? h('span', { class: 'level-up' }, `LEVEL UP! Level ${level}: ${level} blanks per card, ${dunkMisses(level)} misses allowed, and he's getting bigger.`) : '');
      actions.replaceChildren(btn('Next card', game, 'primary big'));
      kb.classList.add('done');
    }
    function lose(gaveUp) {
      if (over) return;
      over = true; guessFn = null; run = 0;
      const pts = solvedWords * DUNK_WORD_PTS; // words already solved still count
      recordResult(c.id, false, pts || PTS.tryAgain);
      paintPuzzle();
      showArt();
      svg.classList.add('cheer'); // he stays dry and gloats
      s.count(levelLabel());
      msg.replaceChildren(h('b', { class: 'bad-text' }, 'He stayed dry!'), gaveUp ? ' You gave up this one.' : ' Out of throws.',
        pts ? ` You still earned ${ptsLabel(pts)} for the words you solved.` : '', ' The answer is shown above.');
      actions.replaceChildren(btn('Next card', game, 'primary big'));
      kb.classList.add('done');
    }
    // Make sure the tank is on screen when he cheers or goes in the water.
    function showArt() {
      kb.classList.add('done'); // the keyboard folds away when the round ends
      requestAnimationFrame(() => {
        const r = art.getBoundingClientRect(), dock = kb.parentNode.getBoundingClientRect();
        const limit = Math.min(window.innerHeight, dock.top) - 8;
        if (r.bottom > limit) window.scrollBy({ top: r.bottom - limit, behavior: 'smooth' });
        else if (r.top < 60) window.scrollBy({ top: r.top - 60, behavior: 'smooth' });
      });
    }
    guessFn = guess;
    paintBalls(); paintPuzzle();
    // Question and answer-with-blank share one card above the tank; the keyboard sits below it.
    s.set([
      h('div', { class: 'prompt dunk-clue' }, h('div', { class: 'prompt-top' }, catTag(c), h('span', { class: 'grow' }), speakBtn(pz.clue), starBtn(c.id)),
        h('div', { class: 'prompt-text dunk-clue-text' }, pz.clue),
        puzzle),
      h('div', { class: 'dunk-stage' }, art, balls), msg,
      h('div', { class: 'dunk-dock' }, kb, actions),
      best ? h('p', { class: 'muted center small' }, `Best run: ${best} in a row`) : null]);
  }
  game();
};

/* ---------------- Memorize (scripture and catechism helps) ---------------- */
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tokenize(text) {
  return String(text).split(/(\s+)/).filter(x => x !== '').map(t => {
    if (/^\s+$/.test(t)) return { space: true, t };
    const m = t.match(/^([^a-z0-9]*)([a-z0-9]?)(.*)$/i);
    return { t, lead: m[1], first: m[2], rest: m[3], key: m[2].toLowerCase() };
  });
}
// Phrase number for each token: a phrase ends at , ; : . ? ! (after 3+ words), at a line break
// (after 2+ words), after a lone dash (so "Reference —" is its own phrase), or at 12 words.
function phraseOf(toks) {
  const out = []; let ch = 0, n = 0, brk = false;
  toks.forEach(t => {
    if (t.space) { if (/\n/.test(t.t) && n >= 2) brk = true; out.push(ch); return; }
    if (brk) { ch++; n = 0; brk = false; }
    out.push(ch);
    if (t.key) n++;
    if (n >= 12 || (n >= 3 && /[,;:.?!]["'”’)\]]*$/.test(t.t)) || (n >= 1 && /^[—–-]+$/.test(t.t))) brk = true;
  });
  // fold a last phrase of 0-1 words into the one before it
  if (ch > 0 && toks.filter((t, k) => t.key && out[k] === ch).length < 2) for (let k = 0; k < out.length; k++) if (out[k] === ch) out[k] = ch - 1;
  return out;
}
// Typing ladder, remembered per card on this device: 90%+ on the first try moves up a level, under 70% moves down.
const MEM_MAX_LEVEL = 4, MEM_UP = 90, MEM_DOWN = 70, MEM_BUILD_WINDOW = 4;
const MEM_LEVEL_TEXT = ['', 'a third of the words are hidden', 'two thirds of the words are hidden', 'only the first word of each phrase is shown', 'every word is hidden'];
function memLevels() { return LS.get('ff.mem.' + Session.key, {}); }
function memLevel(id) { return Math.min(MEM_MAX_LEVEL, Math.max(1, +memLevels()[id] || 1)); }
function saveMemLevel(id, v) { const st = memLevels(); st[id] = v; LS.set('ff.mem.' + Session.key, st); }
function maskedWord(tok, showFirst) {
  return h('span', { class: 'mw masked', onclick: e => e.currentTarget.classList.toggle('peek') },
    tok.lead, h('span', { class: showFirst ? 'mw-first' : 'mw-hide' }, tok.first), h('span', { class: 'mw-hide' }, tok.rest));
}

MODES.memorize = function () {
  const base = needCards(1, 'Memorize'); if (!base) return;
  const s = screen({ title: 'Memorize' });
  const LEVELS = [['Read', 0], ['25%', 0.25], ['50%', 0.5], ['75%', 0.75], ['All', 1]];
  let i = 0, level = 0, firstLetters = true, seed = 1;

  function view() {
    s.progress(i, base.length - 1);
    s.count(`${i + 1} / ${base.length}`);
    const c = base[i], { front, back } = sides(c);
    const toks = tokenize(back);
    const wordIdx = toks.map((t, k) => t.key ? k : -1).filter(k => k >= 0);
    const rnd = mulberry(seed * 7919 + i * 131); // same order at every level, so each step only adds blanks
    const hideN = Math.round(wordIdx.length * LEVELS[level][1]);
    const order = wordIdx.slice();
    for (let a = order.length - 1; a > 0; a--) { const b = Math.floor(rnd() * (a + 1)); [order[a], order[b]] = [order[b], order[a]]; }
    const hidden = new Set(order.slice(0, hideN));
    const text = h('div', { class: 'mem-text t-' + textSize(back) },
      toks.map((t, k) => t.space ? ' ' : hidden.has(k) ? maskedWord(t, firstLetters) : h('span', { class: 'mw' }, t.t)));
    const seg = h('div', { class: 'seg' }, LEVELS.map(([l], k) => h('button', { type: 'button', class: 'seg-btn' + (k === level ? ' on' : ''), onclick: () => { level = k; view(); } }, l)));
    const lv = memLevel(c.id);
    s.set([
      promptBlock(c, front, null),
      h('div', { class: 'study-card mem' }, text, level ? h('p', { class: 'muted small center' }, 'Tap a blank to peek at the word.') : null),
      h('p', { class: 'label' }, 'Hide words'), seg,
      h('div', { class: 'options' }, toggleRow('Show first letters', firstLetters, v => { firstLetters = v; view(); })),
      h('div', { class: 'row-btns' },
        level ? btn('New blanks', () => { seed++; view(); }, 'ghost') : null,
        btn('Phrase by phrase', () => typeIt(c, { build: 1 }), 'ghost')),
      // Typing level picker: starts at 1, moves on its own, but anyone who already knows the passage can jump ahead.
      h('p', { class: 'label' }, 'Typing level'),
      h('div', { class: 'seg' }, [1, 2, 3, 4].map(k => h('button', { type: 'button', class: 'seg-btn' + (k === lv ? ' on' : ''), 'aria-label': `Typing level ${k}: ${MEM_LEVEL_TEXT[k]}`, onclick: () => { saveMemLevel(c.id, k); view(); } }, String(k)))),
      h('p', { class: 'muted small center' }, `Level ${lv}: ${MEM_LEVEL_TEXT[lv]}. It moves up or down as you go. Say each word out loud as you type it.`),
      h('div', { class: 'row-btns' }, btn('Type first letters', () => typeIt(c), 'primary')),
      h('div', { class: 'mem-nav' },
        h('button', { class: 'btn ghost', type: 'button', disabled: i === 0, onclick: () => { i--; view(); } }, icon('left'), ' Prev'),
        h('select', { class: 'input select', 'aria-label': 'Choose a card', onchange: e => { i = +e.target.value; view(); } },
          base.map((x, k) => h('option', { value: String(k), selected: k === i }, `${k + 1}. ${sides(x).front.slice(0, 40)}`))),
        h('button', { class: 'btn ghost', type: 'button', disabled: i >= base.length - 1, onclick: () => { i++; view(); } }, 'Next ', icon('right')))]);
  }

  // Type the first letter of each hidden word; the word appears when you get it right.
  // opt.build = N: build-up round with phrases 1..N (the newest phrase half hidden, the
  //   MEM_BUILD_WINDOW - 1 phrases before it fully hidden, older ones shown dimmed).
  // opt.fix = Set of phrase numbers: only those phrases are hidden (practice what was missed).
  // Neither: a ladder round at the card's saved level.
  function typeIt(c, opt) {
    opt = opt || {};
    const { front, back } = sides(c);
    const toks = tokenize(back), ph = phraseOf(toks), nPh = ph.reduce((m, x) => Math.max(m, x), 0) + 1;
    const level = memLevel(c.id), build = opt.build || 0, fix = opt.fix || null;
    const wordK = toks.map((t, k) => t.key ? k : -1).filter(k => k >= 0);
    const hide = new Set(), dim = new Set(); let cutFrom = toks.length;
    if (build) {
      const cur = build - 1, from = cur - MEM_BUILD_WINDOW + 1; let alt = 0;
      toks.forEach((t, k) => {
        if (t.space) return;
        const p = ph[k];
        if (p > cur) { cutFrom = Math.min(cutFrom, k); return; }
        if (p < from) { dim.add(k); return; }
        if (!t.key) return;
        if (p < cur || alt++ % 2) hide.add(k); // newest phrase: every other word, starting with the 2nd
      });
    } else if (fix) toks.forEach((t, k) => { if (t.space) return; if (!fix.has(ph[k])) dim.add(k); else if (t.key) hide.add(k); });
    else if (level >= 4) wordK.forEach(k => hide.add(k));
    else if (level === 3) wordK.forEach((k, j) => { if (j && ph[k] === ph[wordK[j - 1]]) hide.add(k); });
    else shuffle(wordK).slice(0, Math.ceil(wordK.length * level / 3)).forEach(k => hide.add(k));
    if (!build && !fix && !hide.size) wordK.forEach(k => hide.add(k)); // e.g. a one-word answer at level 3
    const words = [];
    const text = h('div', { class: 'mem-text typing t-' + textSize(back) }, toks.map((t, k) => {
      if (k >= cutFrom) return null;
      if (t.space) return ' ';
      if (!hide.has(k)) return h('span', { class: 'mw' + (dim.has(k) ? ' dim' : '') }, t.t);
      const el = h('span', { class: 'mw masked' }, t.lead, h('span', { class: 'mw-hide' }, t.first), h('span', { class: 'mw-hide' }, t.rest));
      words.push({ t, el, p: ph[k], miss: false }); return el;
    }));
    let pos = 0, tries = 0, clean1 = 0, typed = 0, slips = 0, finished = false;
    const stat = h('p', { class: 'muted center small' }, `0 / ${words.length} words`);
    const input = h('input', { class: 'input type-input', type: 'text', placeholder: 'Type the first letter of each blank', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'First letters' });
    const after = h('div', { class: 'stack' });
    const card = h('div', { class: 'study-card mem mem-typing' }, text);
    const mark = () => {
      words.forEach((w, k) => w.el.classList.toggle('cur', k === pos && !finished));
      stat.textContent = `${pos} / ${words.length} words · ${slips} slip${slips === 1 ? '' : 's'}`;
      if (!finished && words[pos]) keepInCard(words[pos].el);
    };
    // Scroll only inside the passage box (never the page), so the typing box stays put
    // and the current blank stays visible above the iPhone keyboard.
    function keepInCard(el) {
      const top = el.offsetTop, bottom = top + el.offsetHeight, pad = 30;
      if (top - pad < card.scrollTop) card.scrollTop = Math.max(0, top - pad);
      else if (bottom + pad > card.scrollTop + card.clientHeight) card.scrollTop = bottom + pad - card.clientHeight;
    }
    function fit() {
      if (!card.isConnected) { cleanupFit(); return; }
      if (finished) card.style.maxHeight = '';
    }
    // Bring the typing box to the top of the screen, with the passage right under it.
    function toTop() {
      if (finished || !card.isConnected) return;
      const vv = window.visualViewport, vh = vv ? vv.height : window.innerHeight;
      const prompt = input.previousElementSibling, inTop = input.getBoundingClientRect().top + window.scrollY;
      const pTop = prompt ? prompt.getBoundingClientRect().top + window.scrollY : inTop;
      // keep the question in view too, if there's still room for a few lines of the passage
      const y = (inTop - pTop) + 230 < vh ? pTop - 8 : inTop - 8;
      card.style.maxHeight = Math.max(120, vh - (inTop - y) - input.offsetHeight - stat.offsetHeight - 40) + 'px';
      if (words[pos]) keepInCard(words[pos].el);
      if (Math.abs(window.scrollY - y) > 4) window.scrollTo(0, y);
    }
    // when the keyboard opens or closes, re-fit the passage box under the typing box
    const onVV = () => { fit(); clearTimeout(onVV.t); onVV.t = setTimeout(toTop, 80); };
    const cleanupFit = () => { if (window.visualViewport) window.visualViewport.removeEventListener('resize', onVV); window.removeEventListener('resize', onVV); };
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onVV);
    window.addEventListener('resize', onVV);
    onCleanup(cleanupFit);
    function reveal(w, cls) { w.el.classList.remove('masked', 'cur'); w.el.classList.add(cls); }
    function handle(ch) {
      if (finished || !/[a-z0-9]/.test(ch)) return;
      const w = words[pos];
      if (ch === w.t.key) { if (tries) w.miss = true; reveal(w, tries ? 'late' : 'good'); if (!tries) clean1++; typed++; tries = 0; pos++; }
      else {
        slips++; tries++;
        w.el.classList.remove('err'); void w.el.offsetWidth; w.el.classList.add('err');
        if (tries >= 3) { w.miss = true; reveal(w, 'bad'); tries = 0; pos++; }
      }
      if (pos >= words.length) complete();
      mark();
    }
    function complete() {
      finished = true; input.disabled = true; input.blur(); hintBtn.remove(); fit();
      const acc = words.length ? Math.round(clean1 / words.length * 100) : 100;
      let pts = typed * PTS.letterWord; // 5 per word typed (not words shown by hints)
      const missed = new Set(words.filter(w => w.miss).map(w => w.p));
      const fixBtn = missed.size ? btn(fix ? 'Practice those again' : 'Practice what I missed', () => typeIt(c, { fix: missed }), 'primary') : null;
      let msg = `${acc}% on the first try. ` + (acc === 100 ? 'Perfect!' : acc >= MEM_UP ? 'Great job!' : 'Keep practicing.'), more;
      if (build || fix) {
        // practice rounds give points but don't count for spaced review or the level
        if (pts) { addXP(pts); touchDay(); saveProgress(); }
        if (build) {
          msg = `Phrase ${build} of ${nPh}: ` + msg;
          const easy = acc >= MEM_DOWN, last = build >= nPh;
          more = [last ? btn('Now type it all', () => typeIt(c), 'primary') : btn('Add the next phrase', () => typeIt(c, { build: build + 1 }), easy ? 'primary' : 'ghost'),
            btn('Same phrases again', () => typeIt(c, { build }), easy || last ? 'ghost' : 'primary')];
        } else more = [fixBtn, btn('Try the whole passage', () => typeIt(c), missed.size ? 'ghost' : 'primary')];
      } else {
        // Ladder round. Levels 3-4 are real recall, so only they count for spaced review.
        if (level >= 3) { if (!typed) pts = PTS.tryAgain; recordResult(c.id, acc >= MEM_UP, pts); }
        else if (pts) { addXP(pts); touchDay(); saveProgress(); }
        const nl = acc >= MEM_UP ? Math.min(MEM_MAX_LEVEL, level + 1) : acc < MEM_DOWN ? Math.max(1, level - 1) : level;
        if (nl !== level) saveMemLevel(c.id, nl);
        if (nl > level) msg += ` Level up! Next time ${MEM_LEVEL_TEXT[nl]}.`;
        else if (nl < level) msg += ` Next time a little easier: ${MEM_LEVEL_TEXT[nl]}.`;
        more = [fixBtn, btn('Try again', () => typeIt(c), missed.size ? 'ghost' : 'primary'),
          i < base.length - 1 ? btn('Next card', () => { i++; typeIt(base[i]); }, 'ghost') : null];
      }
      after.replaceChildren(...clean([
        h('div', { class: 'fb ' + (acc >= MEM_UP ? 'ok' : 'bad') }, msg, pts ? h('span', { class: 'fb-pts' }, ptsLabel(pts)) : null),
        more, btn('Back to Memorize', view, 'ghost')]));
    }
    input.addEventListener('input', () => { const v = input.value; input.value = ''; for (const ch of v) handle(ch.toLowerCase()); });
    const hintBtn = h('button', { class: 'btn ghost', type: 'button', onclick: () => { if (finished) return; slips++; words[pos].miss = true; reveal(words[pos], 'bad'); tries = 0; pos++; if (pos >= words.length) complete(); mark(); input.focus(); } }, icon('bulb'), ' Show word');
    // The typing box sits ABOVE the passage, so the phone keyboard never pushes the blanks out of view.
    input.addEventListener('focus', () => setTimeout(toTop, 350));
    const label = build ? `Phrase by phrase: ${build} of ${nPh}` : fix ? 'Practice what you missed' : `Level ${level} of ${MEM_MAX_LEVEL}: ${MEM_LEVEL_TEXT[level]}`;
    s.set([promptBlock(c, front, label),
      input, h('div', { class: 'mem-bar' }, stat, hintBtn), card,
      h('div', { class: 'row-btns' }, btn('Back', view, 'ghost')), after]);
    if (!words.length) complete();
    mark();
    setTimeout(() => { input.focus(); toTop(); }, 60);
  }
  view();
};

/* ---------------- daily game levels (reset each new day, per device) ---------------- */
function dailyLevel(game) {
  const st = LS.get('ff.levels.' + Session.key, {});
  return st.day === todayStr() && st[game] ? st[game] : { level: 1, count: 0 };
}
function saveDailyLevel(game, v) {
  let st = LS.get('ff.levels.' + Session.key, {});
  if (st.day !== todayStr()) st = { day: todayStr() };
  st[game] = v;
  LS.set('ff.levels.' + Session.key, st);
}

/* ---------------- Hungry Fish (fill in the blanks) ----------------
   Level N: N blanks per card, filled one at a time. The fish grows bigger and
   fiercer each level, and the food dots get a little bigger. */
const FISH_SVG = `
<svg viewBox="0 0 64 40" class="fish-svg" aria-hidden="true">
  <path d="M3 7 L17 20 L3 33 Z" class="fish-tail"/>
  <ellipse cx="32" cy="20" rx="20" ry="14" class="fish-body"/>
  <path d="M22 9 Q25 20 22 31 M30 7 Q33 20 30 33" class="f-stripes"/>
  <path d="M25 8 Q33 2 41 8" class="fish-fin"/>
  <path d="M19 10 L22 1 L27 8 L31 -1 L35 8 L40 1 L43 10" class="f-spikes"/>
  <path d="M26 24 Q31 30 36 25" class="fish-fin2"/>
  <circle cx="42" cy="14" r="3.6" class="f-eye-w"/><circle cx="43" cy="14" r="1.8" class="f-eye-p"/>
  <path d="M37.5 9.5 L46.5 12.5" class="f-brow"/>
  <path d="M49 20 L60 12.5 L60 27.5 Z" class="fish-mouth"/>
  <path d="M51 18.6 L53 15.8 L54.3 19 Z M54.6 17.6 L56.6 14.6 L57.8 18 Z M51 21.4 L53 24.2 L54.3 21 Z M54.6 22.4 L56.6 25.4 L57.8 22 Z" class="f-teeth"/>
</svg>`;

function wordBankFor(cards) {
  const set = new Map();
  cards.forEach(c => sides(c).back.split(/\s+/).forEach(w => {
    const core = w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '');
    if (core.replace(/'/g, '').length >= 3 && !set.has(core.toLowerCase())) set.set(core.toLowerCase(), core);
  }));
  return [...set.values()];
}
function matchCase(w, model) {
  if (/^[A-Z][a-z]/.test(model)) return w[0].toUpperCase() + w.slice(1);
  if (/^[a-z]/.test(model) && /^[A-Z][a-z]/.test(w)) return w[0].toLowerCase() + w.slice(1);
  return w;
}
function wordDistractors(answer, bank) {
  const low = answer.toLowerCase(), isNum = /^\d+$/.test(answer), seen = new Set([low]), ds = [];
  for (const w of shuffle(bank)) {
    const k = w.toLowerCase();
    if (seen.has(k) || /^\d+$/.test(w) !== isNum || Math.abs(w.length - answer.length) > 3) continue;
    seen.add(k); ds.push(matchCase(w, answer));
    if (ds.length >= 3) break;
  }
  return ds;
}
// Picks up to n words of the answer to blank out (spread apart), each with three wrong choices.
// Short answers (3 words or fewer) become a single whole-answer blank.
function pickBlanks(card, bank, n) {
  const { front, back } = sides(card);
  const toks = back.split(/(\s+)/);
  const cands = [];
  toks.forEach((t, i) => {
    const m = t.match(/^([^A-Za-z0-9]*)([A-Za-z0-9](?:[A-Za-z0-9'-]*[A-Za-z0-9])?)([^A-Za-z0-9]*)$/);
    if (m && m[2].replace(/'/g, '').length >= 4 && !STOP.has(m[2].toLowerCase())) cands.push({ i, lead: m[1], word: m[2], tail: m[3] });
  });
  const whole = () => ({ clue: front, whole: true, toks: null, blanks: [{ answer: back, choices: shuffle([back].concat(distractors(card, 3))) }] });
  if (toks.filter(t => t.trim()).length <= 3 || !cands.length) return whole();
  const ordered = shuffle(cands.filter(c => c.word.length >= 5)).concat(shuffle(cands.filter(c => c.word.length < 5)));
  const chosen = [];
  for (const c of ordered) { if (chosen.length >= n) break; if (!chosen.some(x => Math.abs(x.i - c.i) <= 2)) chosen.push(c); }
  for (const c of ordered) { if (chosen.length >= n) break; if (!chosen.includes(c)) chosen.push(c); }
  const blanks = chosen.sort((a, b) => a.i - b.i)
    .map(c => Object.assign({}, c, { answer: c.word, choices: shuffle([c.word].concat(wordDistractors(c.word, bank))) }))
    .filter(b => b.choices.length > 1);
  return blanks.length ? { clue: front, whole: false, toks, blanks } : whole();
}

MODES.chomp = function () {
  const base = needCards(2, 'Hungry Fish'); if (!base) return;
  const s = screen({ title: 'Hungry Fish', noProgress: true, cls: 'compact' });
  const DOTS = 10, LIVES = 3, bank = wordBankFor(Cards.list);
  let level = dailyLevel('chomp').level;
  let order = prioritize(base), idx = 0, eaten = 0, lives = LIVES, score = 0, keyFn = null, dots = [];
  const onKey = e => { if (keyFn && /^[1-4]$/.test(e.key)) keyFn(+e.key - 1); };
  document.addEventListener('keydown', onKey);
  onCleanup(() => document.removeEventListener('keydown', onKey));

  const dotX = i => 15 + i * 9; // percent across the track
  const hud = h('div', { class: 'chomp-hud' });
  const fish = h('div', { class: 'fish', html: FISH_SVG });
  const track = h('div', { class: 'chomp-track' });
  const area = h('div', { class: 'chomp-area' });
  s.set([hud, track, area]);

  // Level 1: a small, pale, weak fish. Each level: bigger, brighter, fiercer (stripes, teeth, spikes, an angry brow).
  const fishW = () => Math.min(34 + (level - 1) * 10, 92);
  function styleFish() {
    const w = fishW(), hgt = Math.round(w * 0.625);
    fish.className = 'fish tier-' + Math.min(level, 6);
    Object.assign(fish.style, { width: w + 'px', height: hgt + 'px', marginTop: -Math.round(hgt / 2) + 'px' });
    track.style.height = Math.max(66, hgt + 20) + 'px';
    track.style.setProperty('--dot', Math.min(7 + (level - 1) * 1.6, 16) + 'px');
  }
  function paintHud() {
    s.count(`Level ${level}`);
    hud.replaceChildren(
      h('span', { class: 'hearts', 'aria-label': `${lives} of ${LIVES} lives left` }, '♥'.repeat(lives), h('span', { class: 'lost' }, '♥'.repeat(LIVES - lives))),
      h('span', null, `Dots ${eaten}/${DOTS}`),
      h('span', null, `Score ${score}`));
  }
  function placeFish() { fish.style.left = eaten === 0 ? '4px' : `calc(${dotX(eaten - 1)}% - ${fishW() - 8}px)`; }
  function resetTrack() {
    eaten = 0;
    styleFish();
    dots = Array.from({ length: DOTS }, (_, i) => h('span', { class: 'dot', style: { left: dotX(i) + '%' } }));
    track.replaceChildren(...dots, fish);
    placeFish(); paintHud();
  }
  function bump(cls) { fish.classList.remove(cls); void fish.offsetWidth; fish.classList.add(cls); }

  function question() {
    if (idx >= order.length) { order = prioritize(base); idx = 0; }
    const c = order[idx++], pz = pickBlanks(c, bank, level);
    const spans = pz.blanks.map(() => h('span', { class: 'blank' }, ' '));
    let sentence;
    if (pz.whole) sentence = h('div', { class: 'chomp-sentence whole' }, spans[0]);
    else {
      const at = new Map(pz.blanks.map((b, j) => [b.i, j]));
      sentence = h('div', { class: 'chomp-sentence' }, pz.toks.map((t, i) => at.has(i)
        ? [pz.blanks[at.get(i)].lead, spans[at.get(i)], pz.blanks[at.get(i)].tail] : t));
    }
    const choicesBox = h('div', { class: 'chomp-choices' + (pz.whole ? ' whole' : '') });
    const fb = h('div', { class: 'feedback' });
    const step = pz.blanks.length > 1 ? h('p', { class: 'muted small center chomp-step' }) : null;
    let k = 0, rightCount = 0, allRight = true, finished = false;

    function showBlank() {
      spans.forEach((sp, j) => sp.classList.toggle('active', j === k));
      if (step) step.textContent = `Blank ${k + 1} of ${pz.blanks.length}`;
      const bl = pz.blanks[k];
      let answered = false;
      const btns = bl.choices.map((ch, i) => {
        const b = h('button', { type: 'button', class: 'choice chomp-choice' + (pz.whole ? ' t-' + textSize(ch) : '') }, ch);
        b.onclick = () => choose(i);
        return b;
      });
      function choose(i) {
        if (answered || i >= btns.length) return;
        answered = true; keyFn = null;
        const ok = bl.choices[i] === bl.answer;
        btns.forEach((b, j) => { b.disabled = true; if (bl.choices[j] === bl.answer) b.classList.add('right'); });
        spans[k].textContent = bl.answer; spans[k].classList.remove('active'); spans[k].classList.add(ok ? 'ok' : 'bad');
        if (ok) { rightCount++; score += PTS.tapRight; paintHud(); setTimeout(nextBlank, 600); }
        else {
          allRight = false; btns[i].classList.add('wrong');
          lives--; paintHud(); bump('hurt');
          fb.replaceChildren(
            h('div', { class: 'fb bad' }, lives ? `Not quite. ${lives} ${lives === 1 ? 'heart' : 'hearts'} left.` : 'Out of hearts!'),
            btn(lives ? 'Continue' : 'See score', lives ? nextBlank : () => { finishCard(false); gameOver(); }));
        }
      }
      keyFn = choose;
      choicesBox.replaceChildren(...btns);
      fb.replaceChildren();
    }
    function nextBlank() { k++; if (k < pz.blanks.length) showBlank(); else finishCard(true); }
    // 5 points per right blank, so level 2 pays double and level 3 triple.
    function finishCard(goOn) {
      if (finished) return;
      finished = true;
      recordResult(c.id, allRight, rightCount ? rightCount * PTS.tapRight : PTS.tryAgain);
      if (!goOn) return;
      if (allRight) {
        eaten++;
        const d = dots[eaten - 1];
        placeFish();
        setTimeout(() => { bump('chomp'); d.classList.add('eaten'); }, 380);
        paintHud();
        setTimeout(eaten >= DOTS ? levelDone : question, 1150);
      } else question();
    }
    area.replaceChildren(...clean([
      h('div', { class: 'prompt dunk-clue' },
        h('div', { class: 'prompt-top' }, catTag(c), h('span', { class: 'grow' }), speakBtn(pz.clue), starBtn(c.id)),
        h('div', { class: 'prompt-text dunk-clue-text' }, pz.clue)),
      sentence, step, choicesBox, fb]));
    showBlank();
  }
  function levelDone() {
    level++;
    saveDailyLevel('chomp', { level, count: 0 });
    if (lives < LIVES) lives++;
    s.count(`Level ${level}`);
    area.replaceChildren(resultPanel({
      big: '★', title: `Level ${level - 1} cleared!`,
      sub: `Your fish grew bigger and fiercer. Level ${level} has ${level} blanks per card, worth ${level}× the points.` + (lives === LIVES ? '' : ' You got a heart back.'),
      buttons: [btn(`Start level ${level}`, () => { resetTrack(); question(); }, 'primary big')],
    }));
  }
  function gameOver() {
    const best = P.best['max:chomp'] || 0, record = score > best;
    if (record) { P.best['max:chomp'] = score; touchDay(); saveProgress(); }
    s.count('');
    area.replaceChildren(resultPanel({
      big: String(score), title: record && best ? 'New high score!' : 'Game over',
      sub: `You're on level ${level} today. Play again to keep going from here.` + (best && !record ? ` Your best score is ${best}.` : ''),
      buttons: [btn('Play again', () => MODES.chomp(), 'primary big'), btn('Back home', () => goHome(), 'ghost')],
    }));
  }
  resetTrack();
  question();
};

/* ---------------- Duel (side-view fight: answer right to strike) ----------------
   A foe marches in (same pace at every level) while you answer. Right: you strike him down.
   Wrong or too slow: he strikes you. After every answer you pause to read the right answer.
   5 foes per level, 12 levels: staff, sword, sword & shield, spear, spear & shield, halberd,
   then the same six again in full plate armor. Higher levels make the wrong answers look
   more and more like the real one (down to about 20% different). */
const DUEL_FOES_PER_LEVEL = 5, DUEL_MAX_LEVEL = 12, DUEL_LIVES = 3;
const DUEL_SCROLL_WAIT = 450; // ms to let the page scroll up before the fight plays out
const DUEL_READ_MS_PER_CHAR = 60, DUEL_READ_MIN = 2000, DUEL_READ_MAX = 10000; // reading pause after each answer
const DUEL_KIT = { 1: 'Staffs', 2: 'Swords', 3: 'Sword & shield', 4: 'Spears', 5: 'Spear & shield', 6: 'Halberds' };
const DUEL_KIT_LONG = { 1: 'staffs', 2: 'swords', 3: 'swords and shields', 4: 'spears', 5: 'spears and shields', 6: 'halberds' };
// How different the wrong answers are, by level (1 = completely different answers from other cards).
const DUEL_DIFF = [1, 1, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3, 0.27, 0.25, 0.22, 0.2, 0.2];
const duelKitNo = level => ((level - 1) % 6) + 1;
const duelPlate = level => level > 6;
const duelKitText = level => DUEL_KIT[duelKitNo(level)] + (duelPlate(level) ? ' · plate' : '');
const duelKitLong = level => DUEL_KIT_LONG[duelKitNo(level)] + (duelPlate(level) ? ' in full plate armor' : '');
const duelDiff = level => DUEL_DIFF[Math.min(level, DUEL_DIFF.length - 1)];
const DUEL_HERO_X = 62, DUEL_FOE_X = 270, DUEL_REACH = 52, DUEL_WALK = DUEL_FOE_X - DUEL_HERO_X - DUEL_REACH;
// Same pace at every level: a base time plus extra time to read longer answers.
const duelSeconds = chars => 20 + Math.min(16, chars / 35);

// Change about `frac` of the letters (for answers of one or two words).
function letterClones(answer, frac, n) {
  const chars = [...answer], spots = [];
  const isNumber = /^\d{2,}$/.test(answer.trim());
  // for numbers like years, keep the first digit so the wrong answers stay believable
  chars.forEach((ch, i) => { if (/[A-Za-z0-9]/.test(ch) && !(isNumber && i === 0)) spots.push(i); });
  const k = Math.max(1, Math.round(spots.length * frac)), out = [], seen = new Set([norm(answer)]);
  const V = 'aeiou', C = 'bcdfghjklmnprstvwy';
  const swap = ch => {
    if (/\d/.test(ch)) { let d; do { d = String(Math.floor(Math.random() * 10)); } while (d === ch); return d; }
    const low = ch.toLowerCase(), set = V.includes(low) ? V : C;
    let r; do { r = set[Math.floor(Math.random() * set.length)]; } while (r === low);
    return ch === low ? r : r.toUpperCase();
  };
  for (let tries = 0; spots.length && tries < 60 && out.length < n; tries++) {
    const c2 = chars.slice();
    shuffle(spots).slice(0, k).forEach(i => { c2[i] = swap(c2[i]); });
    const cand = c2.join(''), key = norm(cand);
    if (!seen.has(key)) { seen.add(key); out.push(cand); }
  }
  return out;
}
// Wrong answers that are about `frac` different from the real one.
function lookalikeChoices(card, frac, n) {
  const back = sides(card).back;
  const words = back.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
  let out = words >= 3 ? cloneChoices(card, Math.max(1, Math.round(words * frac)), n) : letterClones(back, frac, n);
  if (out.length < n) out = out.concat(distractors(card, n - out.length));
  return out;
}

function duelWeapon(kit) {
  const W = '#8A5A34', M = '#D5DBE3', K = '#2A1D14';
  if (kit === 1) return `<path d="M-12 16 L22 -48" stroke="${W}" stroke-width="4.5" stroke-linecap="round"/>`;
  if (kit === 2 || kit === 3) return `<path d="M0 5 V-2" stroke="#5A3A22" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M-6 -2 H6" stroke="#E2B13C" stroke-width="3" stroke-linecap="round"/>
    <path d="M0 -2 V-36" stroke="${M}" stroke-width="4" stroke-linecap="round"/><path d="M0 -4 V-34" stroke="${K}" stroke-width=".8" opacity=".35"/>`;
  if (kit === 4 || kit === 5) return `<path d="M-30 4 L44 -8" stroke="${W}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M42 -13 L57 -10 L44 -3 Z" fill="${M}" stroke="${K}" stroke-width="1"/>`;
  return `<path d="M-4 24 L8 -58" stroke="${W}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M7 -46 Q23 -52 20 -33 Q14 -38 5 -36 Z" fill="${M}" stroke="${K}" stroke-width="1"/>
    <path d="M5 -44 L-3 -40" stroke="${M}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M8 -58 L9.5 -70" stroke="${M}" stroke-width="2.5" stroke-linecap="round"/>`;
}
// A fighter facing right with feet at (0,0); `place` positions (and for the foe, mirrors) it.
function duelFigure(cls, place, tunic, level) {
  const kit = duelKitNo(level), plate = duelPlate(level);
  const K = '#2A1D14', STEEL = '#C9D0DA', STEEL2 = '#8C95A3', SKIN = '#F2C9A0';
  const limb = plate ? STEEL : SKIN, legs = plate ? '#AEB6C2' : '#3A3A44';
  const shield = kit === 3 || kit === 5
    ? `<path d="M7 -48 H23 V-35 Q23 -25 15 -20 Q7 -25 7 -35 Z" fill="${tunic}" stroke="${K}" stroke-width="1.5"/>
       <path d="M15 -46 V-22 M8 -38 H22" stroke="#F4E3B5" stroke-width="2"/>` : '';
  const body = plate
    ? `<path d="M-8 -22 L8 -22 L7.5 -47 L-7.5 -47 Z" fill="${STEEL}" stroke="${K}" stroke-width="1.5" stroke-linejoin="round"/>
       <path d="M-3 -46 H3 V-22 H-3 Z" fill="${tunic}"/>
       <path d="M-8 -35 Q0 -31 8 -35" fill="none" stroke="${STEEL2}" stroke-width="1.2"/>
       <path d="M-8 -28 H8" stroke="#5A3A22" stroke-width="2.5"/>`
    : `<path d="M-8 -22 L8 -22 L7 -47 L-7 -47 Z" fill="${tunic}" stroke="${K}" stroke-width="1.5" stroke-linejoin="round"/>
       <path d="M-8 -28 H8" stroke="#5A3A22" stroke-width="2.5"/>`;
  const head = plate
    ? `<path d="M-1 -67 Q-8 -76 -13 -71" fill="none" stroke="${tunic}" stroke-width="3.2" stroke-linecap="round"/>
       <path d="M-8.5 -49.5 V-60 Q-8.5 -67.5 0 -67.5 Q8.5 -67.5 8.5 -60 V-49.5 Q8.5 -47 5 -47 H-5 Q-8.5 -47 -8.5 -49.5 Z" fill="${STEEL}" stroke="${K}" stroke-width="1.5"/>
       <path d="M1 -58.5 H8" stroke="${K}" stroke-width="2.2" stroke-linecap="round"/>
       <circle cx="4" cy="-53" r=".8" fill="${K}"/><circle cx="6.5" cy="-53" r=".8" fill="${K}"/>`
    : `<circle cx="0" cy="-55" r="7.5" fill="${SKIN}" stroke="${K}" stroke-width="1.5"/>
       <circle cx="3.6" cy="-55" r="1.1" fill="${K}"/>
       <path d="M-8.5 -55 Q-8.5 -66.5 0 -66.5 Q8.5 -66.5 8.5 -55 Z" fill="${STEEL}" stroke="${K}" stroke-width="1.5"/>
       <path d="M1.6 -56 V-49.5" stroke="${STEEL2}" stroke-width="2"/>`;
  return `<g class="${cls}" transform="${place}"><g class="mover"><g class="fig">
    <path d="M-6 0 L-1 -22 L6 0" fill="none" stroke="${legs}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    ${plate ? `<path d="M-6 0 L-1 -22 L6 0" fill="none" stroke="${K}" stroke-width=".8" opacity=".5"/>` : ''}
    <path d="M-2 -43 L-9 -29" stroke="${limb}" stroke-width="4" stroke-linecap="round"/>
    ${body}
    ${head}
    ${shield}
    <g transform="translate(3,-43)"><g class="arm">
      <path d="M0 0 L11 9" stroke="${limb}" stroke-width="4" stroke-linecap="round"/>
      <g transform="translate(11,9)">${duelWeapon(kit)}</g>
    </g></g>
  </g></g></g>`;
}
function duelSvg(level) {
  return `<svg viewBox="0 0 320 160" class="duel-svg" role="img" aria-label="Two fighters face each other">
    <rect width="320" height="160" fill="#CFEAF8"/>
    <circle cx="282" cy="30" r="14" fill="#FFE08A"/>
    <path d="M0 112 Q60 82 120 104 Q190 72 260 100 Q300 88 320 96 V160 H0 Z" fill="#9ED89A"/>
    <path d="M16 100 V74 H21 V70 H25 V74 H29 V70 H33 V74 H37 V70 H41 V74 H46 V100 Z" fill="#C3CFDC"/>
    <path d="M27 100 V92 Q31 87 35 92 V100 Z" fill="#9FAEC0"/>
    <rect y="140" width="320" height="20" fill="#D8B77A"/>
    <path d="M0 140 H320" stroke="#B08E55" stroke-width="2"/>
    ${duelFigure('hero', `translate(${DUEL_HERO_X},140)`, '#3A7BD5', level)}
    ${duelFigure('foe', `translate(${DUEL_FOE_X},140) scale(-1,1)`, '#E8545A', level)}
    <g class="spark-at"><g class="spark">
      <path d="M0 -13 L3 -3 L13 0 L3 3 L0 13 L-3 3 L-13 0 L-3 -3 Z" fill="#FFD23F" stroke="#F08A00" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M-9 -9 L-5 -5 M9 -9 L5 -5 M-9 9 L-5 5 M9 9 L5 5" stroke="#F08A00" stroke-width="2" stroke-linecap="round"/>
    </g></g>
  </svg>`;
}

MODES.duel = function () {
  const base = needCards(2, 'Duel'); if (!base) return;
  const s = screen({ title: 'Duel', noProgress: true, cls: 'compact' });
  let { level, count: foes } = dailyLevel('duel');
  level = Math.min(level, DUEL_MAX_LEVEL);
  let lives = DUEL_LIVES, score = 0, order = prioritize(base), idx = 0, keyFn = null, timer = null, pending = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); pending.push(t); return t; };
  const onKey = e => { if (keyFn && /^[1-4]$/.test(e.key)) keyFn(+e.key - 1); };
  document.addEventListener('keydown', onKey);
  onCleanup(() => { document.removeEventListener('keydown', onKey); clearTimeout(timer); pending.forEach(clearTimeout); });

  const hud = h('div', { class: 'chomp-hud' });
  const art = h('div', { class: 'duel-art' });
  const bar = h('span');
  const timeBar = h('div', { class: 'duel-time' }, bar);
  const area = h('div', { class: 'chomp-area' });
  let hero, foe;
  function drawScene() {
    art.innerHTML = duelSvg(level);
    hero = art.querySelector('.hero'); foe = art.querySelector('.foe');
  }
  const mover = g => g.querySelector('.mover');
  // Move a fighter along the ground (and optionally tip him over).
  function place(g, x, ms, ease, extra) {
    const m = mover(g);
    m.style.transition = ms ? `transform ${ms}ms ${ease || 'ease-out'}, opacity ${ms}ms` : 'none';
    m.style.transform = `translateX(${x}px)${extra ? ' ' + extra : ''}`;
    if (!ms) void m.getBoundingClientRect(); // apply now, so an unfinished walk is really stopped
  }
  // restart one move, dropping any earlier move so its animation can't win
  const replay = (el, cls) => { el.classList.remove('swing', 'thrust', 'parry', 'hurt', 'flash'); void el.getBoundingClientRect(); el.classList.add(cls); };
  const attackCls = () => (duelKitNo(level) === 4 || duelKitNo(level) === 5 ? 'thrust' : 'swing');
  const maxed = () => level >= DUEL_MAX_LEVEL;
  function paintHud() {
    s.count(maxed() ? `Level ${level} · ${foes} defeated` : `Level ${level} · ${foes}/${DUEL_FOES_PER_LEVEL} foes`);
    hud.replaceChildren(
      h('span', { class: 'hearts', 'aria-label': `${lives} of ${DUEL_LIVES} lives left` }, '♥'.repeat(lives), h('span', { class: 'lost' }, '♥'.repeat(DUEL_LIVES - lives))),
      h('span', { class: 'duel-kit' }, duelKitText(level)),
      h('span', null, `Score ${score}`));
  }
  // After every answer: show the right answer and give a few seconds to read it before moving on.
  function readPause(fb, msg, cls, back, label, next) {
    // About 200 words a minute (60 ms per character), at least 2 and at most 10 seconds.
    const readMs = Math.max(DUEL_READ_MIN, Math.min(DUEL_READ_MAX, back.length * DUEL_READ_MS_PER_CHAR));
    const go = h('button', { class: 'btn primary read-go', type: 'button', disabled: true, style: { '--read': readMs + 'ms' } }, h('span', null, label));
    go.onclick = next;
    fb.replaceChildren(
      h('div', { class: 'fb ' + cls }, msg),
      h('div', { class: 'read-box' },
        h('div', { class: 'read-head' }, h('span', { class: 'fb-label' }, 'Read the answer'), speakBtn(back)),
        h('div', { class: 'answer-text t-' + textSize(back) }, back)),
      go);
    requestAnimationFrame(() => go.classList.add('filling'));
    later(() => { go.disabled = false; go.classList.add('ready'); }, readMs);
    // bring the whole "Read the answer" box (and its button) into view
    requestAnimationFrame(() => fb.scrollIntoView({ behavior: 'smooth', block: fb.offsetHeight < window.innerHeight - 80 ? 'end' : 'start' }));
  }

  function question() {
    if (idx >= order.length) { order = prioritize(base); idx = 0; }
    const c = order[idx++], { front, back } = sides(c);
    const diff = duelDiff(level);
    const ds = diff < 1 ? lookalikeChoices(c, diff, 3) : distractors(c, 3);
    if (!ds.length) return question();
    const choices = shuffle([back].concat(ds));
    const ms = duelSeconds(choices.join('').length) * 1000;
    let answered = false, t0 = 0;

    // a fresh foe marches in
    const fm = mover(foe);
    place(foe, 0, 0); fm.style.opacity = '1';
    bar.style.transition = 'none'; bar.style.width = '100%';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      t0 = performance.now();
      place(foe, DUEL_WALK, ms, 'linear');
      bar.style.transition = `width ${ms}ms linear`; bar.style.width = '0%';
      timer = setTimeout(() => resolve(-1), ms);
    }));

    const fb = h('div', { class: 'feedback' });
    const btns = choices.map((ch, i) => { const b = h('button', { type: 'button', class: 'choice t-' + textSize(ch) }, ch); b.onclick = () => resolve(i); return b; });
    function resolve(i) {
      if (answered || !t0) return;
      answered = true; keyFn = null; clearTimeout(timer);
      const frac = Math.min(1, (performance.now() - t0) / ms), d = DUEL_WALK * frac;
      place(foe, d, 0);
      bar.style.transition = 'none'; bar.style.width = (100 - frac * 100) + '%';
      const ok = i >= 0 && choices[i] === back;
      window.scrollTo({ top: 0, behavior: 'smooth' }); // show the fight while it plays out
      btns.forEach((b, j) => { b.disabled = true; if (choices[j] === back) b.classList.add('right'); });
      if (ok) {
        const pts = PTS.tapRight * level; // 5 per level
        score += pts; recordResult(c.id, true, pts);
        // Wait for the scroll to the top, then: the foe charges and swings, the hero parries
        // (sparks fly), the foe staggers back, and the hero lunges and strikes him down.
        const T = DUEL_SCROLL_WAIT;
        const hx = Math.max(0, (DUEL_WALK - d) / 2), fx = DUEL_WALK - hx; // where they meet
        later(() => { place(hero, hx, 320); place(foe, fx, 320, 'ease-in'); }, T);
        later(() => replay(foe, attackCls()), T + 300);
        later(() => replay(hero, 'parry'), T + 330);
        later(() => {
          art.querySelector('.spark-at').setAttribute('transform', `translate(${DUEL_HERO_X + hx + DUEL_REACH / 2},86)`);
          replay(art.querySelector('.spark'), 'flash');
        }, T + 560);
        later(() => place(foe, fx - 26, 300, 'ease-out'), T + 700); // knocked back
        later(() => { place(hero, hx + 14, 200); replay(hero, attackCls()); }, T + 1150);
        later(() => place(foe, fx - 48, 600, 'ease-out', 'rotate(-82deg)'), T + 1380);
        later(() => { mover(foe).style.opacity = '0'; place(hero, 0, 450, 'ease-in-out'); }, T + 2050);
        foes++;
        const up = !maxed() && foes >= DUEL_FOES_PER_LEVEL;
        saveDailyLevel('duel', { level, count: foes });
        paintHud();
        later(() => readPause(fb, `Struck down! ${ptsLabel(pts)}`, 'ok', back, up ? 'Level up!' : 'Next foe', up ? levelUp : question), DUEL_SCROLL_WAIT + 2450);
      } else {
        recordResult(c.id, false);
        if (i >= 0) btns[i].classList.add('wrong');
        // the foe closes in and strikes
        lives--;
        later(() => place(foe, DUEL_WALK, 260, 'ease-in'), DUEL_SCROLL_WAIT);
        later(() => replay(foe, attackCls()), DUEL_SCROLL_WAIT + 250);
        later(() => { replay(hero, 'hurt'); paintHud(); }, DUEL_SCROLL_WAIT + 460);
        later(() => readPause(fb,
          (i < 0 ? 'Too slow! ' : 'Not quite. ') + (lives ? `${lives} ${lives === 1 ? 'heart' : 'hearts'} left.` : 'Out of hearts!'),
          'bad', back, lives ? 'Next foe' : 'See score', lives ? question : gameOver), DUEL_SCROLL_WAIT + 1200);
      }
    }
    keyFn = resolve;
    area.replaceChildren(
      h('div', { class: 'prompt dunk-clue' },
        h('div', { class: 'prompt-top' }, catTag(c), h('span', { class: 'grow' }), speakBtn(front), starBtn(c.id)),
        diff < 1 ? h('div', { class: 'prompt-label' }, `Read carefully: the wrong answers are only about ${Math.round(diff * 100)}% different.`) : null,
        h('div', { class: 'prompt-text dunk-clue-text' }, front)),
      h('div', { class: 'choices' }, btns), fb);
  }
  function levelUp() {
    level++; foes = 0;
    saveDailyLevel('duel', { level, count: 0 });
    if (lives < DUEL_LIVES) lives++;
    drawScene(); paintHud();
    bar.style.transition = 'none'; bar.style.width = '100%';
    const plateNow = level === 7;
    area.replaceChildren(resultPanel({
      big: '⚔', title: `Level ${level}!`,
      sub: (plateNow ? 'You both put on full plate armor! ' : '') + `You fight with ${duelKitLong(level)} now. The wrong answers are only about ${Math.round(duelDiff(level) * 100)}% different, so read carefully.` + (lives === DUEL_LIVES ? '' : ' You got a heart back.'),
      buttons: [btn('Fight on', question, 'primary big')],
    }));
  }
  function gameOver() {
    const best = P.best['max:duel'] || 0, record = score > best;
    if (record) { P.best['max:duel'] = score; touchDay(); saveProgress(); }
    s.count('');
    area.replaceChildren(resultPanel({
      big: String(score), title: record && best ? 'New high score!' : 'Defeated!',
      sub: `You reached level ${level} with ${duelKitLong(level)} today. Play again to keep going from here.` + (best && !record ? ` Your best score is ${best}.` : ''),
      buttons: [btn('Play again', () => MODES.duel(), 'primary big'), btn('Back home', () => goHome(), 'ghost')],
    }));
  }
  drawScene(); paintHud();
  s.set([hud, art, timeBar, area]);
  question();
};

/* ---------------- Listen (audio) ---------------- */
MODES.listen = function () {
  const base = needCards(1, 'Listen'); if (!base) return;
  if (!('speechSynthesis' in window)) return toast('Audio is not available on this device');
  const s = screen({ title: 'Listen' });
  const L = Object.assign({ rate: 1, pause: 4, order: 'sheet', twice: false, answerOnly: false }, LS.get('ff.listen', {}));
  const saveL = () => LS.set('ff.listen', L);
  let list = makeList(), i = 0, playing = false, token = 0, timer = null, lock = null, counted = false;
  function makeList() { return L.order === 'shuffle' ? shuffle(base) : L.order === 'hard' ? prioritize(base) : base.slice(); }

  function voice() {
    const vs = speechSynthesis.getVoices().filter(v => /^en[-_]US/i.test(v.lang));
    return vs.find(v => /samantha|ava|allison|aaron|google us english/i.test(v.name)) || vs.find(v => v.localService) || vs[0] || null;
  }
  function say(text) {
    return new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = L.rate; u.lang = 'en-US';
      const v = voice(); if (v) u.voice = v;
      let done = false;
      const fin = () => { if (!done) { done = true; clearTimeout(t); res(); } };
      const t = setTimeout(fin, 5000 + text.length * 120 / L.rate); // in case the end event never arrives
      u.onend = fin; u.onerror = fin;
      speechSynthesis.speak(u);
    });
  }
  const wait = ms => new Promise(r => { timer = setTimeout(r, ms); });
  async function keepAwake(on) {
    try {
      if (on && !lock && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen');
      if (!on && lock) { await lock.release(); lock = null; }
    } catch (e) { /* not supported */ }
  }

  const tag = h('div', { class: 'prompt-top' });
  const qText = h('div', { class: 'prompt-text' });
  const aText = h('div', { class: 'answer-text listen-answer' });
  const card = h('div', { class: 'study-card listen-card' }, tag, h('div', { class: 'prompt-label' }, 'Question'), qText, h('div', { class: 'divider' }), h('div', { class: 'prompt-label' }, 'Answer'), aText);
  const playBtn = h('button', { class: 'round-btn play', type: 'button', 'aria-label': 'Play', onclick: () => (playing ? stop() : run()) });
  const prevBtn = h('button', { class: 'round-btn ghost', type: 'button', 'aria-label': 'Previous card', onclick: () => jump(-1) }, icon('left'));
  const nextBtn = h('button', { class: 'round-btn ghost', type: 'button', 'aria-label': 'Next card', onclick: () => jump(1) }, icon('right'));

  function showCard(revealed) {
    const c = list[i], sd = sides(c);
    s.progress(i, Math.max(1, list.length - 1)); s.count(`${i + 1} / ${list.length}`);
    tag.replaceChildren(catTag(c), h('span', { class: 'grow' }), starBtn(c.id));
    qText.className = 'prompt-text t-' + textSize(sd.front); qText.textContent = sd.front;
    aText.className = 'answer-text listen-answer t-' + textSize(sd.back) + (revealed ? '' : ' veiled');
    aText.textContent = sd.back;
  }
  function paintControls() {
    playBtn.replaceChildren(icon(playing ? 'pause' : 'play'));
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    prevBtn.disabled = i === 0; nextBtn.disabled = i >= list.length - 1;
  }
  async function run() {
    const my = ++token;
    playing = true; paintControls(); keepAwake(true);
    if (!counted) { counted = true; touchDay(); saveProgress(); }
    while (my === token) {
      const sd = sides(list[i]);
      showCard(L.answerOnly);
      for (let r = 0; r < (L.twice ? 2 : 1); r++) {
        if (!L.answerOnly) {
          if (r) showCard(false);
          await say(sd.front); if (my !== token) return;
          await wait(L.pause * 1000); if (my !== token) return;
        }
        showCard(true);
        await say(sd.back); if (my !== token) return;
        if (r === 0) { addXP(PTS.listen); touchDay(); saveProgress(); }
        await wait(1500); if (my !== token) return;
      }
      if (i >= list.length - 1) { stop(); toast('Finished the list'); return; }
      i++;
    }
  }
  function stop() {
    token++; playing = false;
    clearTimeout(timer);
    try { speechSynthesis.cancel(); } catch (e) { }
    keepAwake(false); paintControls();
  }
  function jump(d) {
    const was = playing;
    stop();
    i = Math.max(0, Math.min(list.length - 1, i + d));
    showCard(false); paintControls();
    if (was) setTimeout(run, 150);
  }
  function seg(label, key, opts, after) {
    const box = h('div', { class: 'seg' });
    const draw = () => box.replaceChildren(...opts.map(([v, t]) => h('button', {
      type: 'button', class: 'seg-btn' + (L[key] === v ? ' on' : ''),
      onclick: () => { L[key] = v; saveL(); draw(); if (after) after(); },
    }, t)));
    draw();
    return [h('p', { class: 'label' }, label), box];
  }
  const restart = () => { stop(); list = makeList(); i = 0; showCard(false); paintControls(); };

  onCleanup(stop);
  s.set([
    card,
    h('div', { class: 'fc-controls' }, prevBtn, playBtn, nextBtn),
    seg('Speed', 'rate', [[0.75, 'Slow'], [1, 'Normal'], [1.25, 'Fast']]),
    seg('Pause before the answer', 'pause', [[2, '2 sec'], [4, '4 sec'], [7, '7 sec']]),
    seg('Order', 'order', [['sheet', 'In order'], ['shuffle', 'Shuffle'], ['hard', 'Hardest first']], restart),
    h('div', { class: 'options' },
      toggleRow('Read each card twice', L.twice, v => { L.twice = v; saveL(); }),
      toggleRow('Read answers only', L.answerOnly, v => { L.answerOnly = v; saveL(); }, 'Good for listening to verses or the catechism straight through')),
    h('p', { class: 'muted small center' }, 'Tip: keep this screen open. iPhone stops reading aloud if you lock the phone or switch apps.')]);
  showCard(false); paintControls();
};
