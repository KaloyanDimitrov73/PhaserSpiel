/* Shared namespace, constants, persistence and small helpers. */
var AM = window.AM || (window.AM = {});

AM.W = 480; // internal resolution — upscaled with nearest-neighbour filtering
AM.H = 270;
AM.TILE = 16;

AM.FONT = 'Silkscreen, monospace';

AM.COLORS = {
  ink: '#0d0b14',
  text: '#f2ecf7',
  dim: '#8a8199',
  accent: '#e8c547',   // warm yellow — interactive / coins
  danger: '#e04848',   // red — health, damage
  toxic: '#7bd34f',    // zombie green
  cool: '#5fb4e8',     // info / ammo
};

/* Text style factory. Silkscreen is designed on an 8px grid, so sizes are
 * kept to multiples of 8 to stay razor sharp after upscaling. */
AM.text = function (size, color, extra) {
  var style = {
    fontFamily: AM.FONT,
    fontSize: (size || 8) + 'px',
    color: color || AM.COLORS.text,
    resolution: 1,
  };
  if (extra) for (var k in extra) style[k] = extra[k];
  return style;
};

/* ---------- weapons ---------- */
AM.WEAPONS = {
  pistol: {
    name: 'Pistol', key: 'gun_pistol', dmg: 1, rate: 260, speed: 360, pellets: 1, spread: 0.02,
    life: 900, ammoMax: Infinity, kick: 30, shake: 0, sound: 'pistol', muzzle: 11,
  },
  shotgun: {
    name: 'Shotgun', key: 'gun_shotgun', dmg: 1, rate: 720, speed: 330, pellets: 6, spread: 0.24,
    life: 420, ammoMax: 36, kick: 120, shake: 0.006, sound: 'shotgun', muzzle: 13,
  },
  rifle: {
    name: 'AK-47', key: 'gun_rifle', dmg: 1, rate: 105, speed: 430, pellets: 1, spread: 0.06,
    life: 900, ammoMax: 180, kick: 20, shake: 0.0015, sound: 'rifle', muzzle: 14,
  },
};
AM.WEAPON_ORDER = ['pistol', 'shotgun', 'rifle'];

/* ---------- campaign / run state ---------- */
AM.newRun = function () {
  return {
    level: 0,
    coins: 0,
    score: 0,
    maxHp: 5,
    hp: 5,
    owned: { pistol: true, shotgun: false, rifle: false },
    ammo: { pistol: Infinity, shotgun: 0, rifle: 0 },
    current: 'pistol',
    grenades: 2,
    dmgLvl: 0,
    kills: 0,
    time: 0,
  };
};

AM.cloneRun = function (run) {
  var c = JSON.parse(JSON.stringify(run));
  c.ammo.pistol = Infinity; // JSON drops Infinity
  return c;
};

AM.damageMult = function (run) {
  return 1 + run.dmgLvl * 0.5;
};

/* ---------- persistence ---------- */
AM.SAVE_KEY = 'aftermath.save.v1';
AM.save = (function () {
  var data = { best: 0, checkpoint: null, muted: false, music: true, cleared: false };
  try {
    var raw = localStorage.getItem(AM.SAVE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      for (var k in parsed) data[k] = parsed[k];
    }
  } catch (e) { /* storage unavailable — keep defaults in memory */ }
  return data;
})();

AM.persist = function () {
  try { localStorage.setItem(AM.SAVE_KEY, JSON.stringify(AM.save)); } catch (e) { /* ignore */ }
};

/* Store a snapshot at the start of each level so "Continue" resumes there. */
AM.checkpoint = function (run) {
  var snap = AM.cloneRun(run);
  AM.save.checkpoint = snap;
  AM.persist();
};

AM.fmtTime = function (sec) {
  sec = Math.max(0, Math.floor(sec));
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
};

/* Deterministic PRNG (mulberry32) so generated art is identical every load. */
AM.rng = function (seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

AM.isTouch = function () {
  return ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
};

/* Simple pixel-styled button used by menus. Returns a container. */
AM.button = function (scene, x, y, label, onClick, opts) {
  opts = opts || {};
  var w = opts.width || 160;
  var h = opts.height || 20;
  var c = scene.add.container(x, y);
  var bg = scene.add.rectangle(0, 0, w, h, 0x1d1828).setStrokeStyle(1, 0x4a4060);
  var txt = scene.add.text(0, 0, label, AM.text(8, AM.COLORS.text)).setOrigin(0.5);
  c.add([bg, txt]);
  c.setSize(w, h);
  c.bg = bg;
  c.label = txt;
  c.enabled = true;
  c.setFocus = function (on) {
    bg.setFillStyle(on ? 0x3a2f52 : 0x1d1828);
    bg.setStrokeStyle(1, on ? 0xe8c547 : 0x4a4060);
    txt.setColor(!c.enabled ? AM.COLORS.dim : on ? AM.COLORS.accent : AM.COLORS.text);
  };
  c.setEnabled = function (on) {
    c.enabled = on;
    c.setFocus(false);
  };
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerover', function () { if (opts.onHover) opts.onHover(c); });
  bg.on('pointerup', function () { if (c.enabled) onClick(); });
  return c;
};

/* Keyboard/mouse navigable vertical menu. */
AM.Menu = function (scene, buttons, onBack) {
  this.scene = scene;
  this.buttons = buttons;
  this.index = 0;
  var self = this;
  buttons.forEach(function (b, i) {
    b.bg.on('pointerover', function () { self.focus(i); });
  });
  var kb = scene.input.keyboard;
  this.handler = function (ev) {
    if (self.locked) return;
    var k = ev.code;
    if (k === 'ArrowDown' || k === 'KeyS') { self.move(1); }
    else if (k === 'ArrowUp' || k === 'KeyW') { self.move(-1); }
    else if (k === 'Enter' || k === 'Space' || k === 'KeyJ' || k === 'KeyX') {
      var b = self.buttons[self.index];
      if (b && b.enabled) { AM.sfx('select'); b.bg.emit('pointerup'); }
    } else if ((k === 'Escape' || k === 'Backspace') && onBack) { onBack(); }
  };
  kb.on('keydown', this.handler);
  scene.events.once('shutdown', function () { kb.off('keydown', self.handler); });
  this.focus(0);
};
AM.Menu.prototype.focus = function (i) {
  if (this.index !== i) AM.sfx('tick');
  this.index = i;
  this.buttons.forEach(function (b, j) { b.setFocus(j === i); });
  if (this.onFocus) this.onFocus(i);
};
AM.Menu.prototype.move = function (d) {
  var n = this.buttons.length;
  var i = this.index;
  for (var tries = 0; tries < n; tries++) {
    i = (i + d + n) % n;
    if (this.buttons[i].enabled) break;
  }
  this.focus(i);
};
