'use strict';
const test = require('node:test');
const assert = require('node:assert');
['layout-ml', 'course-ml', 'engine'].forEach((f) => require(`../js/${f}.js`));
const { engine: E, courseMl: course, layoutMl } = globalThis.TT;
const index = E.indexLayout(layoutMl);

test('each level only uses keys taught so far, and uses every new key', () => {
  const problems = [];
  for (const level of course.levels) {
    const known = E.learnedKeys(course, level.id).add(' ');
    const seen = new Set();
    for (const text of [...level.words, ...level.lines]) {
      for (const s of E.strokes(index, text, known)) {
        seen.add(s.text);
        if (!known.has(s.text)) problems.push(`L${level.id} "${text}": ${s.text} not taught yet`);
      }
    }
    level.keys.filter((k) => !seen.has(k)).forEach((k) => problems.push(`L${level.id}: ${k} never practised`));
  }
  assert.deepEqual(problems, []);
});

test('no key is taught twice, no duplicate words in a level', () => {
  const keys = course.levels.flatMap((l) => l.keys);
  assert.equal(new Set(keys).size, keys.length);
  course.levels.forEach((l) => assert.equal(new Set(l.words).size, l.words.length, `L${l.id}`));
});

test('goals never get easier', () => {
  course.levels.slice(1).forEach((l, i) => {
    assert.ok(l.accuracy >= course.levels[i].accuracy && l.wpm >= course.levels[i].wpm, `L${l.id}`);
  });
});

test('every generated exercise can be typed to the end with learned keys', () => {
  for (const level of course.levels) {
    const known = E.learnedKeys(course, level.id).add(' ');
    for (const step of E.levelSteps(level).slice(1)) {
      for (let run = 0; run < 20; run++) {
        const lines = E.buildLines(course, level, step.id, Math.random);
        assert.ok(lines.length >= 2, `L${level.id} ${step.id}`);
        const s = new E.Session(lines, index, known);
        let t = 0;
        while (!s.done) {
          const x = s.expected;
          assert.ok(known.has(x.text), `L${level.id} ${step.id}: ${x.text}`);
          assert.notEqual(s.press(x.key.code, x.shift, (t += 300)), 'wrong');
        }
        assert.equal(s.accuracy, 100);
        assert.equal(s.progress, 1);
      }
    }
  }
});

test('aksharas keep joined letters together and lose nothing', () => {
  assert.deepEqual(E.splitAksharas('ക്ഷേത്രം പാട്ട്'), ['ക്ഷേ', 'ത്രം', ' ', 'പാ', 'ട്ട്']);
  course.levels.flatMap((l) => l.lines).forEach((l) => assert.equal(E.splitAksharas(l).join(''), l));
});

test('session: wrong keys do not advance, and both ways of typing ക്ഷ work', () => {
  const s = new E.Session(['ക്ഷമ', 'ക'], index, new Set(['ക്ഷ']));
  assert.equal(s.press('KeyL', false, 0), 'wrong');
  assert.equal(s.pos, 0);
  assert.equal(s.press('KeyK', false, 100), 'ok');
  assert.equal(s.press('KeyD', false, 200), 'ok');
  assert.equal(s.press('Comma', true, 300), 'ok');
  assert.equal(s.press('KeyC', false, 400), 'line');
  assert.equal(s.press('Space', false, 500), 'ignored');
  assert.equal(s.press('KeyK', false, 600), 'done');
  assert.equal(Math.round(s.accuracy), 83);
  const t = new E.Session(['ക്ഷമ'], index, new Set(['ക്ഷ']));
  assert.equal(t.expected.text, 'ക്ഷ');
  assert.equal(t.press('Digit7', true, 0), 'ok');
  assert.equal(t.pos, 3);
});

test('idle time is capped; speed is characters / 5 per minute', () => {
  const s = new E.Session(['കകകകകക'], index);
  s.press('KeyK', false, 0);
  s.press('KeyK', false, 600000);
  assert.equal(s.activeMs, 8000);
  for (let i = 0; i < 4; i++) s.press('KeyK', false, 600000 + (i + 1) * 1000);
  assert.ok(Math.abs(s.wpm - 6 / 5 / (12 / 60)) < 1e-9);
});

test('stars', () => {
  const l = { accuracy: 85, wpm: 10 };
  assert.deepEqual([[84, 50], [85, 5], [90, 10], [97, 14]].map(([a, w]) => E.stars(l, a, w)), [0, 1, 2, 3]);
});

test('weak keys drill', () => {
  const weak = E.weakKeys({ 'ക': { ok: 5, bad: 5 }, 'ി': { ok: 8, bad: 2 }, 'ത': { ok: 50, bad: 1 } });
  assert.deepEqual(weak, ['ക', 'ി']);
  assert.ok(E.weakLines(course, 2, weak, Math.random).length >= 3);
});
