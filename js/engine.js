/* Typing engine: pure logic, no DOM. Works for any language whose layout follows layout-ml.js. */
(function (root) {
  'use strict';
  const TT = (root.TT = root.TT || {});

  const IDLE_CAP_MS = 8000; // a pause longer than this does not count against speed
  const CONSONANT = /[ക-ഹ]/;
  const DEPENDENT = /^[ഃംാ-്ൗ]/; // signs that need a consonant before them
  // One written unit: consonants joined by ്, then any vowel signs. Splitting anywhere else breaks shaping.
  const AKSHARA = /[ക-ഹ](?:്[ക-ഹ])*[ംഃാ-്ൗ]*|[\s\S][ംഃാ-്ൗ]*/g;

  /** Index a layout: by physical key, and by the text each stroke produces. */
  function indexLayout(layout) {
    const byCode = {}, byText = {};
    layout.rows.flat().forEach((k) => {
      byCode[k.code] = k;
      if (k.base) byText[k.base] = { key: k, shift: false, text: k.base };
      if (k.shift) byText[k.shift] = { key: k, shift: true, text: k.shift };
    });
    const space = { code: 'Space', en: 'Space', base: ' ', shift: ' ', finger: 'T' };
    byCode.Space = space;
    byText[' '] = { key: space, shift: false, text: ' ' };
    return { byCode, byText, longest: Math.max(...Object.keys(byText).map((t) => t.length)) };
  }

  /** The stroke to suggest at `pos`. Multi-letter keys (ക്ഷ, ്ര) are suggested only once learned. */
  function nextStroke(index, text, pos, learned) {
    for (let n = index.longest; n >= 1; n--) {
      const part = text.substr(pos, n);
      if (part.length === n && index.byText[part] && (n === 1 || !learned || learned.has(part))) return index.byText[part];
    }
    return null;
  }

  function strokes(index, text, learned) {
    const out = [];
    for (let pos = 0; pos < text.length; ) {
      const s = nextStroke(index, text, pos, learned);
      if (!s) throw new Error(`No key for "${text[pos]}" in "${text}"`);
      out.push(s);
      pos += s.text.length;
    }
    return out;
  }

  const splitAksharas = (text) => text.match(AKSHARA) || [];

  class Session {
    constructor(lines, index, learned) {
      Object.assign(this, { lines, index, learned, line: 0, pos: 0, correct: 0, wrong: 0, chars: 0, activeMs: 0, last: null, done: false, keys: {}, missed: false });
      this.total = lines.reduce((n, l) => n + l.length, 0);
    }
    get text() { return this.lines[this.line]; }
    get expected() { return this.done ? null : nextStroke(this.index, this.text, this.pos, this.learned); }
    get accuracy() { const n = this.correct + this.wrong; return n ? (this.correct / n) * 100 : 100; }
    /** Standard measure: 5 typed characters count as one word. */
    get wpm() { return this.activeMs > 1500 ? this.chars / 5 / (this.activeMs / 60000) : 0; }
    get progress() { return this.chars / this.total; }

    /** Feed one key press. Returns 'ok' | 'wrong' | 'line' | 'done' | 'ignored'. */
    press(code, shift, now) {
      const key = this.index.byCode[code];
      if (this.done || !key) return 'ignored';
      if (code === 'Space' && this.pos === 0) return 'ignored'; // habitual space after a finished line
      if (this.last !== null) this.activeMs += Math.min(now - this.last, IDLE_CAP_MS);
      this.last = now;

      const typed = shift ? key.shift : key.base;
      const want = this.expected.text;
      const stat = (this.keys[want] = this.keys[want] || { ok: 0, bad: 0 });
      if (!typed || !this.text.startsWith(typed, this.pos)) {
        this.wrong++;
        if (!this.missed) stat.bad++; // one slip per letter in the weak-key stats
        this.missed = true;
        return 'wrong';
      }
      this.correct++;
      if (!this.missed) stat.ok++;
      this.missed = false;
      this.pos += typed.length;
      this.chars += typed.length;
      if (this.pos < this.text.length) return 'ok';
      if (this.line === this.lines.length - 1) { this.done = true; return 'done'; }
      this.line++;
      this.pos = 0;
      return 'line';
    }
  }

  /** 0 = below the accuracy goal, 1 = passed, 2 = also reached the speed goal, 3 = excellent. */
  function stars(level, accuracy, wpm) {
    if (accuracy < level.accuracy) return 0;
    if (wpm < level.wpm) return 1;
    return accuracy >= 96 && wpm >= level.wpm * 1.4 ? 3 : 2;
  }

  /* ---------- Exercise building ---------- */
  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const pick = (list, rng) => list[Math.floor(rng() * list.length)];

  const learnedKeys = (course, id) => new Set(course.levels.filter((l) => l.id <= id).flatMap((l) => l.keys));

  /** Turn a key into something readable: vowel signs get a consonant to sit on, punctuation a letter before it. */
  function syllable(key, consonants, rng) {
    if (DEPENDENT.test(key) || key === ',' || key === '.') return pick(consonants, rng) + key;
    return key;
  }

  function packLines(words, maxChars) {
    const lines = [];
    let cur = '';
    words.forEach((word) => {
      if (cur && cur.length + 1 + word.length > maxChars) { lines.push(cur); cur = ''; }
      cur = cur ? cur + ' ' + word : word;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function drill(keys, known, rng) {
    const consonants = [...known].filter((k) => k.length === 1 && CONSONANT.test(k));
    const alone = keys.every((k) => /\d/.test(k)) ? keys : [...known].filter((k) => !/\d/.test(k));
    const groups = keys.map((k) => { const s = syllable(k, consonants, rng); return s + s; });
    for (let i = 0; i < 18; i++) {
      let g = '';
      const size = i < 9 ? 2 : 3;
      for (let j = 0; j < size; j++) g += syllable(pick(j === 0 || rng() < 0.6 ? keys : alone, rng), consonants, rng);
      groups.push(g);
    }
    return packLines(groups, 26);
  }

  /** The sessions of a level, in learning order. */
  function levelSteps(level) {
    const steps = [{ id: 'learn', title: level.keys.length ? 'Learn the keys' : 'Read the tips', ml: level.keys.length ? 'കീകൾ പരിചയപ്പെടാം' : 'തുടങ്ങും മുൻപ്' }];
    if (level.keys.length) steps.push({ id: 'keys', title: 'Key practice', ml: 'അക്ഷരങ്ങൾ പരിശീലിക്കാം' });
    if (level.words.length) steps.push({ id: 'words', title: 'Word practice', ml: 'വാക്കുകൾ പരിശീലിക്കാം' });
    steps.push(level.lines.length
      ? { id: 'mix', title: 'Sentence practice', ml: 'വാചകങ്ങൾ പരിശീലിക്കാം' }
      : { id: 'mix', title: 'Mixed practice', ml: 'എല്ലാം ചേർത്ത് പരിശീലിക്കാം' });
    steps.push({ id: 'test', title: 'Level test', ml: 'ലെവൽ ടെസ്റ്റ്' });
    return steps;
  }

  function buildLines(course, level, step, rng) {
    const earlier = course.levels.filter((l) => l.id < level.id).flatMap((l) => l.words);
    let own = shuffle(level.words, rng);
    if (own.length && own.length < 14) own = own.concat(shuffle(own, rng)); // short lists go round twice
    const some = (list, n) => shuffle(list, rng).slice(0, n);
    const sentences = (n) => (level.ordered ? level.lines.slice(0, n) : some(level.lines, n));
    if (step === 'keys') return drill(level.keys, learnedKeys(course, level.id), rng);
    if (step === 'words') return packLines(own.slice(0, 22), 32);
    if (step === 'mix') {
      return level.lines.length ? sentences(level.ordered ? 5 : 6)
        : packLines(shuffle(own.slice(0, 14).concat(some(earlier, 10)), rng), 32);
    }
    // test
    if (level.ordered) return level.lines.slice(5);
    if (!level.words.length) return sentences(6);
    return packLines(shuffle(own.slice(0, level.lines.length ? 8 : 16).concat(some(earlier, 4)), rng), 32).concat(sentences(3));
  }

  /** Letters the learner misses most, worst first. */
  function weakKeys(stats) {
    return Object.entries(stats)
      .map(([key, s]) => ({ key, rate: s.bad / (s.ok + s.bad), n: s.ok + s.bad }))
      .filter((k) => k.n >= 6 && k.rate >= 0.1 && k.key !== ' ')
      .sort((a, b) => b.rate - a.rate).slice(0, 6).map((k) => k.key);
  }

  function weakLines(course, upTo, keys, rng) {
    const known = learnedKeys(course, upTo);
    const words = course.levels.filter((l) => l.id <= upTo).flatMap((l) => l.words).filter((w) => keys.some((k) => w.includes(k)));
    return drill(keys, known, rng).slice(0, 3).concat(packLines(shuffle(words, rng).slice(0, 14), 32));
  }

  TT.engine = { indexLayout, nextStroke, strokes, splitAksharas, Session, stars, levelSteps, buildLines, learnedKeys, weakKeys, weakLines, DEPENDENT };
})(globalThis);
