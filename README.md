# Thaalam: Malayalam typing tutor

Open `index.html` in a browser. No install or build step. Fonts load from Google Fonts; offline, Windows' own Nirmala UI is used.

- `js/layout-ml.js`: keyboard layout (same as the built-in Windows "Malayalam" InScript keyboard)
- `js/course-ml.js`: levels, tips, words and sentences. **Edit this to change lessons.**
- `js/engine.js`: typing logic, scoring and exercise building (no DOM)
- `js/store.js`: progress, saved in the browser's localStorage
- `js/app.js`, `css/style.css`: screens and design

`npm test` (Node 20+) checks that every word can be typed with the keys taught so far. Run it after editing lessons.
`npm start` serves the app at http://localhost:5173.

To add English: write `layout-en.js` and `course-en.js` in the same shape, then add a language choice in `app.js`
(which currently uses the Malayalam pair) and keep progress per language in `store.js`.
