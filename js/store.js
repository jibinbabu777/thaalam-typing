/* Progress and settings, kept only in this browser (localStorage). */
(function (root) {
  'use strict';
  const TT = (root.TT = root.TT || {});
  const KEY = 'thaalam.v1';
  const TESTING_UNLOCK_ALL = true; // TESTING: opens every level. Set to false before giving the app to learners.
  const blank = () => ({ levels: {}, keys: {}, bestWpm: 0, activeMs: 0, settings: { sound: true, unlockAll: false } });

  let data = blank();
  try {
    const saved = JSON.parse(root.localStorage.getItem(KEY) || 'null');
    if (saved) data = { ...blank(), ...saved, settings: { ...blank().settings, ...saved.settings } };
  } catch (e) { /* storage blocked or damaged: start fresh */ }

  const save = () => { try { root.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode: keep in memory */ } };

  TT.store = {
    get data() { return data; },
    level: (id) => data.levels[id] || { steps: {}, stars: 0 },
    isUnlocked(id) { return TESTING_UNLOCK_ALL || id === 1 || data.settings.unlockAll || this.level(id - 1).stars > 0 || this.level(id).stars > 0; },
    set(name, value) { data.settings[name] = value; save(); },
    finishStep(id, step) {
      const l = (data.levels[id] = this.level(id));
      l.steps[step] = true;
      save();
    },
    record(session, id, step, stars) {
      Object.entries(session.keys).forEach(([k, s]) => {
        const t = (data.keys[k] = data.keys[k] || { ok: 0, bad: 0 });
        t.ok += s.ok; t.bad += s.bad;
        if (t.ok + t.bad > 60) { t.ok /= 2; t.bad /= 2; } // recent practice matters more
      });
      data.activeMs += session.activeMs;
      if (session.accuracy >= 80) data.bestWpm = Math.max(data.bestWpm, session.wpm);
      if (id) {
        const l = (data.levels[id] = this.level(id));
        if (step !== 'test' || stars) l.steps[step] = true;
        if (step === 'test') l.stars = Math.max(l.stars, stars);
      }
      save();
    },
    reset() { const settings = data.settings; data = { ...blank(), settings }; save(); },
  };
})(globalThis);
