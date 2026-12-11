/* pm-setup.js – bindet die gemeinsame peppigminze-Leiste (pm-kit.js) an BLACKOUT an:
   Rück-Link zum Hub, Ton, Anleitung, Einstellungen und im Spiel Pause + Ton. */
(function () {
  'use strict';
  if (!window.PMKit) return;

  function activeScreen() {
    var el = document.querySelector('.screen.active');
    return el ? el.id : '';
  }

  window.pmKit = PMKit.mount({
    id: 'blackout',
    name: 'BLACKOUT',
    theme: {
      bg: '#05070d',
      surface: '#0d1424',
      text: '#e7eefc',
      muted: '#8090b0',
      accent: '#3fe0ff',
      onAccent: '#05070d',
      line: '#1e2b47',
      lineStrong: 'rgba(63, 224, 255, 0.35)',
      font: '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif',
      radius: 14,
    },
    mode: function () {
      if (game.state === 'playing') return 'play';
      var s = activeScreen();
      if (s === 'scr-menu') return 'home';
      if (s === 'scr-pause' || s === 'scr-result') return 'menu';
      // Unterseiten haben eine eigene Kopfzeile (Zurück links, Inhalte rechts) → dort nichts überlagern
      return 'off';
    },
    // Im Pause-Screen keine Einstellungen: deren «Zurück» führt ins Hauptmenü und der Lauf wäre weg
    buttons: { home: ['sound', 'info', 'settings'], menu: ['sound', 'info'], play: ['pause', 'sound'] },
    // Im Spiel unter Punktestand und Kills, wo vorher der alte Pause-Knopf sass
    play: { offset: { top: 62 } },
    sound: {
      get: function () {
        return !save.muted;
      },
      set: function (on) {
        // Über den bestehenden Schalter, damit Speicherung, Beschriftung und Ambient-Ton mitziehen
        if (save.muted === on) document.getElementById('btnMute').click();
      },
    },
    pause: function () {
      pauseGame();
    },
    settings: function () {
      document.getElementById('btnSettings').click();
    },
    info: {
      title: 'So spielst du BLACKOUT',
      intro: 'Unten im Undergrid ist es stockdunkel. Kurze Schallimpulse zeigen dir für einen Moment, was um dich herum ist – aber sie verraten dich auch.',
      sections: [
        {
          h: 'Ziel',
          p: 'Schalte in jedem Level die geforderte Zahl an Gegnern aus (oder den Boss) und arbeite dich durch die Welten.',
        },
        {
          h: 'Tastatur & Maus',
          keys: [
            ['WASD / Pfeile', 'Bewegen'],
            ['Leertaste', 'Ping – Schallimpuls'],
            ['Shift', 'Dash'],
            ['Maustaste halten', 'Schiessen (wenn «Automatisch schiessen» aus ist)'],
            ['Esc', 'Pause'],
          ],
        },
        {
          h: 'Touch',
          keys: [
            ['Linke Bildschirmhälfte', 'Ziehen zum Bewegen'],
            ['PING · DASH · SHOOT', 'Knöpfe unten rechts'],
          ],
        },
        {
          h: 'Tipps',
          list: [
            'Bewegen ist leise. Pingen und Schiessen sind laut und locken Gegner an.',
            'In den Einstellungen kannst du die Touch-Knöpfe anordnen und das automatische Schiessen umstellen.',
            'In späteren Welten fällt das Licht zeitweise ganz aus.',
          ],
        },
      ],
    },
  });
})();
