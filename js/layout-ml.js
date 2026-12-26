/* Malayalam InScript layout, matching the built-in Windows "Malayalam" keyboard (KBDINMAL).
   Keys are identified by physical position (KeyboardEvent.code), so the learner does not
   need to install or switch to a Malayalam keyboard. */
(function (root) {
  'use strict';

  // [code, latin label, base, shift, finger]
  // finger: L/R hand + P(inky) R(ing) M(iddle) I(ndex)
  const ROWS = [
    [
      ['Backquote', '`', 'ൊ', 'ഒ', 'LP'], ['Digit1', '1', '1', '', 'LP'], ['Digit2', '2', '2', '', 'LR'],
      ['Digit3', '3', '3', '്ര', 'LM'], ['Digit4', '4', '4', '', 'LI'], ['Digit5', '5', '5', '', 'LI'],
      ['Digit6', '6', '6', 'ൿ', 'RI'], ['Digit7', '7', '7', 'ക്ഷ', 'RI'], ['Digit8', '8', '8', 'ൾ', 'RM'],
      ['Digit9', '9', '9', '(', 'RR'], ['Digit0', '0', '0', ')', 'RP'], ['Minus', '-', '-', 'ഃ', 'RP'],
      ['Equal', '=', 'ൃ', 'ഋ', 'RP'],
    ],
    [
      ['KeyQ', 'Q', 'ൌ', 'ഔ', 'LP'], ['KeyW', 'W', 'ൈ', 'ഐ', 'LR'], ['KeyE', 'E', 'ാ', 'ആ', 'LM'],
      ['KeyR', 'R', 'ീ', 'ഈ', 'LI'], ['KeyT', 'T', 'ൂ', 'ഊ', 'LI'], ['KeyY', 'Y', 'ബ', 'ഭ', 'RI'],
      ['KeyU', 'U', 'ഹ', 'ങ', 'RI'], ['KeyI', 'I', 'ഗ', 'ഘ', 'RM'], ['KeyO', 'O', 'ദ', 'ധ', 'RR'],
      ['KeyP', 'P', 'ജ', 'ഝ', 'RP'], ['BracketLeft', '[', 'ഡ', 'ഢ', 'RP'], ['BracketRight', ']', 'ർ', 'ഞ', 'RP'],
    ],
    [
      ['KeyA', 'A', 'ോ', 'ഓ', 'LP'], ['KeyS', 'S', 'േ', 'ഏ', 'LR'], ['KeyD', 'D', '്', 'അ', 'LM'],
      ['KeyF', 'F', 'ി', 'ഇ', 'LI'], ['KeyG', 'G', 'ു', 'ഉ', 'LI'], ['KeyH', 'H', 'പ', 'ഫ', 'RI'],
      ['KeyJ', 'J', 'ര', 'റ', 'RI'], ['KeyK', 'K', 'ക', 'ഖ', 'RM'], ['KeyL', 'L', 'ത', 'ഥ', 'RR'],
      ['Semicolon', ';', 'ച', 'ഛ', 'RP'], ['Quote', "'", 'ട', 'ഠ', 'RP'],
    ],
    [
      ['KeyZ', 'Z', 'െ', 'എ', 'LP'], ['KeyX', 'X', 'ം', 'ൺ', 'LR'], ['KeyC', 'C', 'മ', 'ണ', 'LM'],
      ['KeyV', 'V', 'ന', 'ൻ', 'LI'], ['KeyB', 'B', 'വ', 'ഴ', 'LI'], ['KeyN', 'N', 'ല', 'ള', 'RI'],
      ['KeyM', 'M', 'സ', 'ശ', 'RI'], ['Comma', ',', ',', 'ഷ', 'RM'], ['Period', '.', '.', 'ൽ', 'RR'],
      ['Slash', '/', 'യ', '', 'RP'],
    ],
  ].map((row) => row.map(([code, en, base, shift, finger]) => ({ code, en, base, shift, finger })));

  // Rough sound of each letter, shown on the Learn cards.
  const SOUNDS = {
    'അ': 'a', 'ആ': 'aa', 'ഇ': 'i', 'ഈ': 'ee', 'ഉ': 'u', 'ഊ': 'oo', 'ഋ': 'ru', 'എ': 'e', 'ഏ': 'ae', 'ഐ': 'ai',
    'ഒ': 'o', 'ഓ': 'oh', 'ഔ': 'au', 'ാ': 'aa', 'ി': 'i', 'ീ': 'ee', 'ു': 'u', 'ൂ': 'oo', 'ൃ': 'ru', 'െ': 'e',
    'േ': 'ae', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'oh', 'ൌ': 'au', '്': 'chandrakkala', 'ം': 'am', 'ഃ': 'aha',
    'ക': 'ka', 'ഖ': 'kha', 'ഗ': 'ga', 'ഘ': 'gha', 'ങ': 'nga', 'ച': 'cha', 'ഛ': 'chha', 'ജ': 'ja', 'ഝ': 'jha',
    'ഞ': 'nja', 'ട': 'ta', 'ഠ': 'tta', 'ഡ': 'da', 'ഢ': 'dda', 'ണ': 'na', 'ത': 'tha', 'ഥ': 'thha', 'ദ': 'dha',
    'ധ': 'dhha', 'ന': 'na', 'പ': 'pa', 'ഫ': 'pha', 'ബ': 'ba', 'ഭ': 'bha', 'മ': 'ma', 'യ': 'ya', 'ര': 'ra',
    'റ': 'rra', 'ല': 'la', 'ള': 'lla', 'ഴ': 'zha', 'വ': 'va', 'ശ': 'sha', 'ഷ': 'ssha', 'സ': 'sa', 'ഹ': 'ha',
    'ൻ': 'n', 'ൽ': 'l', 'ൾ': 'll', 'ൺ': 'nn', 'ർ': 'r', 'ൿ': 'k', 'ക്ഷ': 'ksha', '്ര': 'ra sign',
    ',': 'comma', '.': 'full stop',
  };

  root.TT = root.TT || {};
  root.TT.layoutMl = { id: 'ml-inscript', name: 'Malayalam InScript', rows: ROWS, sounds: SOUNDS };
})(globalThis);
