/* Screens, on-screen keyboard and input handling. */
(function () {
  'use strict';
  const { engine: E, store, courseMl: course, layoutMl: layout } = globalThis.TT;
  const index = E.indexLayout(layout);
  const app = document.getElementById('app');
  const live = document.getElementById('live');
  const $ = (sel, el = app) => el.querySelector(sel);
  const $$ = (sel, el = app) => [...el.querySelectorAll(sel)];

  const FINGERS = {
    LP: ['Left little finger', 'ഇടതു ചെറുവിരൽ'], LR: ['Left ring finger', 'ഇടതു മോതിരവിരൽ'],
    LM: ['Left middle finger', 'ഇടതു നടുവിരൽ'], LI: ['Left index finger', 'ഇടതു ചൂണ്ടുവിരൽ'],
    RI: ['Right index finger', 'വലതു ചൂണ്ടുവിരൽ'], RM: ['Right middle finger', 'വലതു നടുവിരൽ'],
    RR: ['Right ring finger', 'വലതു മോതിരവിരൽ'], RP: ['Right little finger', 'വലതു ചെറുവിരൽ'],
    T: ['Thumb', 'തള്ളവിരൽ'],
  };
  const HOME = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];

  let onKey = null;      // current screen's key handler: (code, shift) => void
  let stickyShift = false; // Shift tapped on the on-screen keyboard

  /** Show a sign that cannot stand alone on a dotted circle. */
  const glyph = (t) => (E.DEPENDENT.test(t) ? '◌' + t : t);
  const ml = (t, cls = '') => `<span lang="ml"${cls ? ` class="${cls}"` : ''}>${t}</span>`;
  const starRow = (n) => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= n ? 'on' : ''}"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>`).join('')}</span>`;

  /* ---------- Sound ---------- */
  let audio;
  function beep(kind) {
    if (!store.data.settings.sound) return;
    try {
      audio = audio || new AudioContext();
      const [freq, len, vol] = { ok: [620, 0.035, 0.03], wrong: [170, 0.13, 0.08], done: [880, 0.25, 0.06] }[kind];
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = kind === 'wrong' ? 'triangle' : 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + len);
      o.connect(g).connect(audio.destination);
      o.start(); o.stop(audio.currentTime + len);
    } catch (e) { /* no audio device */ }
  }

  /* ---------- On-screen keyboard ---------- */
  function keyboardHtml(learned) {
    const cap = (k) => {
      const dim = learned && !learned.has(k.base) && !learned.has(k.shift) && !/^\d$/.test(k.base);
      const bump = k.code === 'KeyF' || k.code === 'KeyJ' ? ' bump' : '';
      return `<button type="button" tabindex="-1" class="key f-${k.finger}${dim ? ' dim' : ''}${bump}" data-code="${k.code}">
        <span class="en">${k.en}</span><span class="sh" lang="ml">${k.shift ? glyph(k.shift) : ''}</span><span class="ba" lang="ml">${k.base === k.en ? '' : glyph(k.base)}</span></button>`;
    };
    const mod = (label, cls, attr = '') => `<button type="button" tabindex="-1" class="key mod ${cls}" ${attr}>${label}</button>`;
    const [r0, r1, r2, r3] = layout.rows.map((r) => r.map(cap).join(''));
    return `<div class="kb" aria-hidden="true">
      <div class="kr">${r0}${mod('⌫', 'w20', 'disabled')}</div>
      <div class="kr">${mod('Tab', 'w15', 'disabled')}${r1}${mod('\\', 'w15', 'disabled')}</div>
      <div class="kr">${mod('Caps', 'w18', 'disabled')}${r2}${mod('Enter', 'w22', 'disabled')}</div>
      <div class="kr">${mod('Shift', 'w23', 'data-shift="L"')}${r3}${mod('Shift', 'w27', 'data-shift="R"')}</div>
      <div class="kr"><button type="button" tabindex="-1" class="key space" data-code="Space">Space</button></div>
    </div>`;
  }

  /** Mark the key to press next, plus Shift on the opposite hand. */
  function highlight(stroke) {
    $$('.key.next').forEach((k) => k.classList.remove('next'));
    if (!stroke) return;
    $(`.key[data-code="${stroke.key.code}"]`)?.classList.add('next');
    if (stroke.shift) $(`.key[data-shift="${stroke.key.finger[0] === 'L' ? 'R' : 'L'}"]`)?.classList.add('next');
  }
  function flash(code, cls) {
    const k = $(`.key[data-code="${code}"]`);
    if (!k) return;
    k.classList.add(cls);
    setTimeout(() => k.classList.remove(cls), cls === 'bad' ? 260 : 110);
  }
  function setSticky(on) {
    stickyShift = on;
    $$('.key[data-shift]').forEach((k) => k.classList.toggle('held', on));
  }

  const keyName = (s) => (s.shift ? '<kbd>Shift</kbd> + ' : '') + `<kbd>${s.key.en}</kbd>`;
  const fingerLine = (s) => {
    const [en, m] = FINGERS[s.key.finger];
    return `<span class="finger f-${s.key.finger}"><i></i>${en} · ${ml(m)}</span>`;
  };

  /* ---------- Home ---------- */
  function home() {
    const levels = course.levels;
    const passed = levels.filter((l) => store.level(l.id).stars).length;
    const current = levels.find((l) => !store.level(l.id).stars) || levels[levels.length - 1];
    const d = store.data;
    const started = d.activeMs > 0 || Object.keys(d.levels).length > 0;
    const weak = E.weakKeys(d.keys);
    const mins = Math.round(d.activeMs / 60000);

    app.innerHTML = `<div class="home">
      <section class="hero">
        <div>
          <h1 lang="ml">${passed === levels.length ? 'എല്ലാ ലെവലും കഴിഞ്ഞു!' : started ? 'തുടരാം, നന്നായി പോകുന്നു' : 'മലയാളം ടൈപ്പ് ചെയ്യാൻ പഠിക്കാം'}</h1>
          <p>${started ? `Next up is level ${current.id}, ${current.title.toLowerCase()}.` : 'Start with six keys. Each level adds a few more, until you can type anything in Malayalam.'}</p>
          <a class="btn main big" href="#/level/${current.id}">${started ? `Continue level ${current.id}` : 'Start level 1'}</a>
        </div>
        <div class="hero-keys" aria-hidden="true">${(current.keys.length ? current.keys : ['അ', 'മ്മ', 'ആ', 'ന']).slice(0, 6).map((k) => {
          const s = index.byText[k];
          return `<span class="bigkey f-${s ? s.key.finger : 'LI'}">${s ? `<small>${s.shift ? '⇧ ' : ''}${s.key.en}</small>` : ''}${ml(glyph(k))}</span>`;
        }).join('')}</div>
      </section>
      ${started ? `<dl class="facts">
        <div><dt>Levels passed</dt><dd>${passed} <small>of ${levels.length}</small></dd></div>
        <div><dt>Best speed</dt><dd>${Math.round(d.bestWpm)} <small>words a minute</small></dd></div>
        <div><dt>Time practised</dt><dd>${mins} <small>min</small></dd></div>
      </dl>` : ''}
      ${weak.length ? `<section class="weak"><div><h2>Letters to work on</h2><p lang="ml">ഈ അക്ഷരങ്ങളിലാണ് കൂടുതൽ തെറ്റുന്നത്.</p></div>
        <div class="weak-keys">${weak.map((k) => ml(glyph(k))).join('')}</div><a class="btn" href="#/weak">Practise these</a></section>` : ''}
      ${course.stages.map((st, i) => `<section class="stage"><h2>${st.title} ${ml(st.ml)}</h2><ol class="levels">
        ${levels.filter((l) => l.stage === i).map(levelRow).join('')}</ol></section>`).join('')}
    </div>`;

    function levelRow(l) {
      const open = store.isUnlocked(l.id);
      const s = store.level(l.id).stars;
      const body = `<span class="num">${l.id}</span>
        <span class="lt"><b>${l.title}</b>${ml(l.ml)}</span>
        ${l.keys.length ? `<span class="lk" lang="ml">${l.keys.map(glyph).join('  ')}</span>` : ''}
        ${open ? starRow(s) : '<span class="lock">Locked</span>'}`;
      const cls = `level${l === current ? ' current' : ''}${open ? '' : ' shut'}`;
      return `<li>${open ? `<a class="${cls}" href="#/level/${l.id}">${body}</a>` : `<div class="${cls}">${body}</div>`}</li>`;
    }
  }

  /* ---------- Level overview ---------- */
  function levelPage(level) {
    const saved = store.level(level.id);
    const steps = E.levelSteps(level);
    const next = steps.find((s) => !saved.steps[s.id]) || steps[steps.length - 1];
    app.innerHTML = `<div class="narrow">
      <a class="back" href="#/">All levels</a>
      <h1>Level ${level.id}: ${level.title}</h1><p class="sub" lang="ml">${level.ml}</p>
      ${level.keys.length ? `<div class="chips">${level.keys.map((k) => ml(glyph(k), `chip f-${index.byText[k].key.finger}`)).join('')}</div>` : ''}
      <ol class="steps">${steps.map((s, i) => `<li><a class="step${s === next ? ' next' : ''}" href="#/level/${level.id}/${s.id}">
        <span class="tick${saved.steps[s.id] ? ' on' : ''}">${saved.steps[s.id] ? '✓' : i + 1}</span>
        <span class="lt"><b>${s.title}</b>${ml(s.ml)}</span>
        ${s.id === 'test' ? starRow(saved.stars) : ''}<span class="go">${s === next ? 'Start' : saved.steps[s.id] ? 'Again' : 'Open'}</span></a></li>`).join('')}</ol>
      <p class="goal">To pass the test, reach <b>${level.accuracy}% accuracy</b>. Type <b>${level.wpm} words a minute</b> as well for a second star.</p>
    </div>`;
  }

  /* ---------- Learn ---------- */
  function learn(level) {
    const REPEAT = 3;
    const learned = E.learnedKeys(course, level.id);
    let i = -1, hits = 0;

    function finish() {
      store.finishStep(level.id, 'learn');
      const next = E.levelSteps(level)[1];
      location.hash = `#/level/${level.id}/${next.id}`;
    }
    function advance() {
      i++; hits = 0;
      if (i >= level.keys.length) finish(); else card();
    }
    function tips() {
      app.innerHTML = `<div class="work">
        ${workHead(level, level.keys.length ? 'Learn the keys' : 'Read the tips')}
        <div class="tipbox"><h1 lang="ml">തുടങ്ങും മുൻപ്</h1><ul lang="ml">${level.tip.map((t) => `<li>${t}</li>`).join('')}</ul>
        <button class="btn main big" id="go" type="button">${level.keys.length ? `Meet the ${level.keys.length} new keys` : 'Start practising'}</button></div>
        ${keyboardHtml(learned)}</div>`;
      if (level.id === 1) HOME.forEach((c) => $(`.key[data-code="${c}"]`).classList.add('homekey'));
      $('#go').onclick = advance;
      $('#go').focus({ preventScroll: true });
      onKey = null;
    }
    function card() {
      const k = level.keys[i], s = index.byText[k];
      const example = level.words.concat(level.lines).find((w) => w.includes(k));
      app.innerHTML = `<div class="work">
        ${workHead(level, `Key ${i + 1} of ${level.keys.length}`, i / level.keys.length)}
        <div class="card">
          <div class="card-letter f-${s.key.finger}">${ml(glyph(k))}</div>
          <div class="card-info">
            <p class="sound">${layout.sounds[k] ? `Sounds like <b>${layout.sounds[k]}</b>` : `Number <b>${k}</b>`}${example ? `, as in ${ml(example, 'ex')}` : ''}</p>
            <p class="press">Press ${keyName(s)}</p>
            <p>${fingerLine(s)}</p>
            <p class="dots">${'<i></i>'.repeat(REPEAT)}<span id="msg" lang="ml">${REPEAT} തവണ അമർത്തുക</span></p>
          </div>
          <button class="btn quiet" id="skip" type="button">Skip</button>
        </div>
        ${keyboardHtml(learned)}</div>`;
      highlight(s);
      live.textContent = `Press ${s.shift ? 'Shift ' : ''}${s.key.en}`;
      $('#skip').onclick = advance;
      onKey = (code, shift) => {
        if (hits >= REPEAT) return;
        const key = index.byCode[code];
        if ((shift ? key.shift : key.base) === k) {
          $$('.dots i')[hits++].classList.add('on');
          flash(code, 'good'); beep('ok');
          $('#msg').textContent = hits === REPEAT ? 'നന്നായി!' : `ഇനി ${REPEAT - hits} തവണ കൂടി`;
          if (hits === REPEAT) { const at = i; setTimeout(() => { if (at === i && $('.card')) advance(); }, 450); }
        } else {
          flash(code, 'bad'); beep('wrong');
          $('#msg').innerHTML = code === s.key.code
            ? (s.shift ? 'Shift കൂടി അമർത്തിപ്പിടിക്കുക' : 'Shift ഇല്ലാതെ അമർത്തുക')
            : `അത് ${key.en} ആണ്. മഞ്ഞ നിറമുള്ള കീ അമർത്തൂ`;
        }
      };
    }
    tips();
  }

  const workHead = (level, title, progress) => `<div class="whead">
    <a class="back" href="#/${level ? `level/${level.id}` : ''}">${level ? `Level ${level.id}` : 'All levels'}</a><b>${title}</b>
    <div class="stats"></div>${progress === undefined ? '' : `<div class="bar"><i style="width:${progress * 100}%"></i></div>`}</div>`;

  /* ---------- Typing (practice, test, weak letters) ---------- */
  function typing({ level, step, title, lines, learned }) {
    const isTest = step === 'test';
    const session = new E.Session(lines, index, learned);
    let help = !isTest; // tests hide the hints until a mistake

    app.innerHTML = `<div class="work">
      ${workHead(level, title, 0)}
      <div class="sheet"><p class="now" lang="ml"></p><p class="then" lang="ml"></p></div>
      <div class="guide"></div>
      ${keyboardHtml(learned)}</div>`;
    const stats = $('.stats'), now = $('.now'), then = $('.then'), guide = $('.guide'), bar = $('.bar i');

    function drawText() {
      let at = 0;
      const unit = (a) => {
        const from = at, to = (at += a.length);
        const cls = to <= session.pos ? 'done' : from <= session.pos ? 'cur' : '';
        return a === ' ' ? `<span class="sp ${cls}"> </span>` : `<span class="${cls}">${a}</span>`;
      };
      // keep each word on one row, but let rows break at spaces
      now.innerHTML = session.text.split(/( )/).filter(Boolean)
        .map((word) => (word === ' ' ? unit(' ') : `<span class="word">${E.splitAksharas(word).map(unit).join('')}</span>`)).join('');
      then.textContent = lines[session.line + 1] || '';
    }
    /** The strokes that make up the current akshara, so joined letters are never a mystery. */
    function drawGuide() {
      const expected = session.expected;
      highlight(help ? expected : null);
      if (!help) { guide.innerHTML = `<p class="quiet-note">${ml('നോക്കാതെ ശ്രമിക്കൂ. തെറ്റിയാൽ സഹായം വരും.')}</p>`; return; }
      let at = 0, unit = '';
      for (const a of E.splitAksharas(session.text)) { if (at + a.length > session.pos) { unit = a; break; } at += a.length; }
      let p = at;
      let parts = '';
      // letters already typed, then the strokes still to come
      const todo = E.strokes(index, session.text.slice(session.pos, at + unit.length), learned);
      if (session.pos > p) parts += E.strokes(index, session.text.slice(p, session.pos), learned).map((s) => cap(s, 'did')).join('');
      parts += todo.map((s, i) => cap(s, i ? '' : 'now-cap')).join('');
      guide.innerHTML = `<div class="caps">${parts}</div>${fingerLine(expected)}`;
    }
    const cap = (s, cls) => `<span class="cap ${cls}">${s.text === ' ' ? '<b>Space</b>' : `${ml(glyph(s.text))}<small>${s.shift ? 'Shift ' : ''}${s.key.en}</small>`}</span>`;
    function drawStats() {
      stats.innerHTML = `<span><b>${Math.round(session.accuracy)}%</b> accuracy</span><span><b>${Math.round(session.wpm)}</b> words/min</span>`;
      bar.style.width = `${session.progress * 100}%`;
    }
    const draw = () => { drawText(); drawGuide(); drawStats(); };

    onKey = (code, shift) => {
      const result = session.press(code, shift, performance.now());
      if (result === 'ignored') return;
      if (result === 'wrong') {
        flash(code, 'bad'); beep('wrong');
        help = true;
        const cur = $('.cur');
        if (cur) { cur.classList.remove('slip'); void cur.offsetWidth; cur.classList.add('slip'); }
        drawGuide(); drawStats();
        return;
      }
      flash(code, 'good'); beep(result === 'done' ? 'done' : 'ok');
      help = !isTest;
      if (result === 'done') {
        const stars = isTest ? E.stars(level, session.accuracy, session.wpm) : 0;
        store.record(session, level && level.id, step, stars);
        results({ level, step, session, stars });
      } else draw();
    };
    draw();
  }

  /* ---------- Results ---------- */
  function results({ level, step, session, stars }) {
    onKey = null;
    const isTest = step === 'test';
    const acc = Math.round(session.accuracy * 10) / 10;
    const wpm = Math.round(session.wpm);
    const missed = Object.entries(session.keys).filter(([k, s]) => s.bad && k !== ' ').sort((a, b) => b[1].bad - a[1].bad).slice(0, 6).map(([k]) => k);
    let head, note, primary, second;
    const again = '<button class="btn" id="again" type="button">Do it again</button>';

    if (isTest) {
      const last = level.id === course.levels.length;
      if (stars) {
        head = last ? 'അഭിനന്ദനങ്ങൾ! കോഴ്സ് പൂർത്തിയായി' : 'ലെവൽ ജയിച്ചു!';
        note = stars === 1 ? `Accuracy is there. Reach ${level.wpm} words a minute for the second star.`
          : stars === 2 ? `Speed and accuracy both reached. For three stars, aim for 96% and ${Math.ceil(level.wpm * 1.4)} words a minute.` : 'Three stars. That was excellent typing.';
        primary = last ? '<a class="btn main big" href="#/">See all levels</a>' : `<a class="btn main big" href="#/level/${level.id + 1}">Go to level ${level.id + 1}</a>`;
        second = again;
      } else {
        head = 'കുറച്ചുകൂടി പരിശീലിക്കാം';
        note = `You need ${level.accuracy}% accuracy to pass. Go slower and look for the right key first; speed comes later.`;
        primary = '<button class="btn main big" id="again" type="button">Try the test again</button>';
        second = `<a class="btn" href="#/level/${level.id}">Back to practice</a>`;
      }
    } else if (level) {
      const steps = E.levelSteps(level);
      const next = steps[steps.findIndex((s) => s.id === step) + 1];
      const shaky = session.accuracy < level.accuracy;
      head = shaky ? 'പതുക്കെ ഒന്നുകൂടി നോക്കാം' : 'നന്നായി ചെയ്തു!';
      note = shaky ? `Try for ${level.accuracy}% accuracy before moving on. Slow and correct is the fastest way to learn.` : `Next is ${next.title.toLowerCase()}.`;
      const nextA = (cls) => `<a class="btn ${cls}" href="#/level/${level.id}/${next.id}">${next.title}</a>`;
      primary = shaky ? '<button class="btn main big" id="again" type="button">Do it again</button>' : nextA('main big');
      second = shaky ? nextA('') : again;
    } else {
      head = 'നന്നായി ചെയ്തു!'; note = 'Practise these letters a little every day and they will stop slowing you down.';
      primary = '<a class="btn main big" href="#/">Back to levels</a>'; second = again;
    }

    app.innerHTML = `<div class="narrow result">
      ${isTest ? starRow(stars) : ''}
      <h1 lang="ml">${head}</h1><p class="sub">${note}</p>
      <dl class="facts"><div><dt>Accuracy</dt><dd>${acc}<small>%</small></dd></div><div><dt>Speed</dt><dd>${wpm} <small>words a minute</small></dd></div>
        <div><dt>Mistakes</dt><dd>${session.wrong}</dd></div></dl>
      ${missed.length ? `<p class="missed">Letters you missed</p><div class="chips">${missed.map((k) => ml(glyph(k), `chip f-${index.byText[k].key.finger}`)).join('')}</div>` : ''}
      <div class="actions">${primary}${second}</div></div>`;
    $('#again')?.addEventListener('click', route);
    live.textContent = `Accuracy ${acc} percent, ${wpm} words a minute`;
    // Focus late, so a key still being typed does not press the button.
    const main = $('.btn.main');
    setTimeout(() => { if (main.isConnected) main.focus({ preventScroll: true }); }, 900);
  }

  /* ---------- Routing ---------- */
  function route() {
    onKey = null; setSticky(false); live.textContent = '';
    window.scrollTo(0, 0);
    const [, page, id, step] = location.hash.split('/');
    if (page === 'level') {
      const level = course.levels[id - 1];
      if (level && store.isUnlocked(level.id)) {
        const s = E.levelSteps(level).find((x) => x.id === step);
        if (!s) return levelPage(level);
        if (s.id === 'learn') return learn(level);
        return typing({ level, step: s.id, title: s.title, learned: E.learnedKeys(course, level.id), lines: E.buildLines(course, level, s.id, Math.random) });
      }
    }
    if (page === 'weak') {
      const weak = E.weakKeys(store.data.keys);
      // everything up to the level where the last of these letters is taught
      const upTo = Math.max(...course.levels.filter((l) => l.keys.some((k) => store.data.keys[k])).map((l) => l.id), 1);
      if (weak.length) return typing({ level: null, step: 'weak', title: 'Letters to work on', learned: E.learnedKeys(course, upTo), lines: E.weakLines(course, upTo, weak, Math.random) });
    }
    if (location.hash && location.hash !== '#/') { location.replace('#/'); return undefined; }
    return home();
  }

  /* ---------- Input ---------- */
  document.addEventListener('keydown', (e) => {
    if (!onKey || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.key === 'Shift') { $$('.key[data-shift]').forEach((k) => k.classList.add('held')); return; }
    if (!index.byCode[e.code]) return;
    e.preventDefault(); // also stops Space from scrolling or pressing a focused button
    if (!e.repeat) onKey(e.code, e.shiftKey);
  });
  document.addEventListener('keyup', (e) => { if (e.key === 'Shift' && !stickyShift) setSticky(false); });
  window.addEventListener('blur', () => setSticky(false));
  app.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.key');
    if (!k || !onKey) return;
    e.preventDefault();
    if (k.dataset.shift) setSticky(!stickyShift);
    else if (k.dataset.code) { const s = stickyShift; setSticky(false); onKey(k.dataset.code, s); }
  });

  /* ---------- Settings ---------- */
  const dialog = document.getElementById('settings');
  document.getElementById('open-settings').onclick = (e) => {
    dialog.querySelectorAll('[data-setting]').forEach((c) => { c.checked = store.data.settings[c.dataset.setting]; });
    e.currentTarget.blur();
    dialog.showModal();
  };
  dialog.addEventListener('change', (e) => {
    store.set(e.target.dataset.setting, e.target.checked);
    if (e.target.dataset.setting === 'unlockAll' && !location.hash.slice(2)) home();
  });
  document.getElementById('close-settings').onclick = () => dialog.close();
  document.getElementById('reset').onclick = () => {
    if (!confirm('Erase all your levels, stars and practice history? This cannot be undone.')) return;
    store.reset(); dialog.close();
    if (location.hash.slice(2)) location.hash = '#/'; else home();
  };

  window.addEventListener('hashchange', route);
  route();
})();
