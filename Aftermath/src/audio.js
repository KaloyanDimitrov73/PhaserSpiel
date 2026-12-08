/* Tiny WebAudio synthesiser: every sound effect and the ambient score are
 * generated at runtime, so the game ships zero audio files. */
var AM = window.AM || (window.AM = {});

(function () {
  var ctx = null;
  var master, sfxBus, musicBus, noiseBuf;
  var last = {};
  var music = { timer: null, theme: null, step: 0, nextAt: 0, pad: null };

  function init() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = AM.save.muted ? 0 : 0.8;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.55;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = AM.save.music ? 0.32 : 0;
    musicBus.connect(master);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Don't burn CPU on audio while the tab is in the background.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) ctx.suspend();
      else if (AM.audioUnlocked) ctx.resume();
    });
    return ctx;
  }

  AM.audioUnlocked = false;
  AM.unlockAudio = function () {
    if (!init()) return;
    if (ctx.state !== 'running') ctx.resume();
    AM.audioUnlocked = true;
    if (music.pending) { var th = music.pending; music.pending = null; AM.playMusic(th); }
  };

  AM.setMuted = function (m) {
    AM.save.muted = m;
    AM.persist();
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.02);
  };
  AM.setMusic = function (on) {
    AM.save.music = on;
    AM.persist();
    if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.1);
  };

  function ready() {
    return ctx && ctx.state === 'running' && !AM.save.muted;
  }

  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function tone(type, f0, f1, dur, vol, t, out) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, 0.004, vol, dur);
    o.connect(g);
    g.connect(out || sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterType, f0, f1, t, q) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = ctx.createGain();
    env(g, t, 0.003, vol, dur);
    s.connect(f);
    f.connect(g);
    g.connect(sfxBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  var SOUNDS = {
    pistol: function (t) { noise(0.08, 0.5, 'bandpass', 2200, 700, t, 1.2); tone('square', 420, 90, 0.06, 0.18, t); },
    rifle: function (t) { noise(0.06, 0.45, 'bandpass', 1800, 600, t, 1); tone('square', 300, 80, 0.05, 0.16, t); },
    shotgun: function (t) { noise(0.25, 0.8, 'lowpass', 2400, 200, t); tone('sine', 140, 40, 0.18, 0.5, t); },
    empty: function (t) { tone('square', 1800, 1700, 0.02, 0.08, t); },
    hit: function (t) { noise(0.06, 0.35, 'lowpass', 900, 300, t); tone('sine', 220, 70, 0.06, 0.25, t); },
    wall: function (t) { noise(0.03, 0.12, 'highpass', 3000, 3000, t); },
    zdie: function (t) { tone('sawtooth', 170, 40, 0.35, 0.14, t); noise(0.2, 0.3, 'lowpass', 700, 150, t); },
    groan: function (t) {
      var o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      var f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 70 + Math.random() * 40;
      lfo.frequency.value = 5 + Math.random() * 3;
      lg.gain.value = 8;
      lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 4;
      env(g, t, 0.15, 0.09, 0.8);
      o.connect(f); f.connect(g); g.connect(sfxBus);
      o.start(t); lfo.start(t); o.stop(t + 0.85); lfo.stop(t + 0.85);
    },
    jump: function (t) { tone('square', 200, 420, 0.09, 0.07, t); },
    land: function (t) { noise(0.05, 0.12, 'lowpass', 400, 200, t); },
    coin: function (t) { tone('square', 988, 988, 0.06, 0.07, t); tone('square', 1319, 1319, 0.12, 0.07, t + 0.06); },
    pickup: function (t) { [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, f, 0.09, 0.14, t + i * 0.05); }); },
    hurt: function (t) { tone('square', 320, 90, 0.22, 0.16, t); noise(0.12, 0.25, 'lowpass', 1200, 300, t); },
    explode: function (t) { noise(0.7, 0.9, 'lowpass', 1800, 60, t); tone('sine', 90, 28, 0.5, 0.6, t); },
    throw: function (t) { noise(0.15, 0.15, 'bandpass', 600, 2000, t, 2); },
    spit: function (t) { noise(0.15, 0.22, 'bandpass', 700, 350, t, 3); tone('sine', 300, 150, 0.1, 0.08, t); },
    splat: function (t) { noise(0.1, 0.2, 'lowpass', 600, 200, t); },
    roar: function (t) { tone('sawtooth', 75, 38, 1.3, 0.3, t); tone('sawtooth', 79, 40, 1.3, 0.2, t); noise(1.0, 0.25, 'lowpass', 500, 100, t); },
    stomp: function (t) { tone('sine', 70, 25, 0.4, 0.7, t); noise(0.3, 0.4, 'lowpass', 300, 60, t); },
    door: function (t) { [392, 523, 659, 784].forEach(function (f, i) { tone('triangle', f, f, 0.18, 0.12, t + i * 0.08); }); },
    buy: function (t) { tone('square', 660, 660, 0.05, 0.07, t); tone('square', 990, 990, 0.1, 0.07, t + 0.05); },
    deny: function (t) { tone('square', 180, 140, 0.16, 0.1, t); },
    tick: function (t) { tone('square', 660, 660, 0.025, 0.04, t); },
    select: function (t) { tone('square', 880, 1320, 0.08, 0.07, t); },
    checkpoint: function (t) { [659, 784, 988].forEach(function (f, i) { tone('square', f, f, 0.08, 0.06, t + i * 0.07); }); },
  };

  // Minimum spacing per sound so rapid fire / mass hits don't stack into noise.
  var GAP = { hit: 0.03, wall: 0.04, zdie: 0.05, groan: 0.9, coin: 0.04, land: 0.08, splat: 0.05, empty: 0.15 };

  AM.sfx = function (name) {
    if (!ready() || !SOUNDS[name]) return;
    var t = ctx.currentTime;
    if (last[name] && t - last[name] < (GAP[name] || 0.015)) return;
    last[name] = t;
    SOUNDS[name](t + 0.005);
  };

  /* ---------- ambient music: slow minor arpeggio over a filtered drone ---------- */
  var THEMES = {
    menu:   { root: 110.0, scale: [0, 3, 7, 10, 12, 15], bpm: 70, filter: 600 },
    forest: { root: 98.0,  scale: [0, 3, 5, 7, 10, 12], bpm: 76, filter: 700 },
    city:   { root: 87.31, scale: [0, 1, 5, 7, 8, 12], bpm: 84, filter: 800 },
    lab:    { root: 92.5,  scale: [0, 2, 3, 7, 8, 14], bpm: 92, filter: 900 },
    boss:   { root: 73.42, scale: [0, 1, 6, 7, 12, 13], bpm: 120, filter: 1100 },
  };

  function startPad(th) {
    var t = ctx.currentTime;
    var out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.18, t + 2);
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = th.filter * 0.5;
    f.connect(out);
    out.connect(musicBus);
    var oscs = [0, 7, -12].map(function (semi, i) {
      var o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = th.root * Math.pow(2, semi / 12);
      o.detune.value = (i - 1) * 7;
      o.connect(f);
      o.start(t);
      return o;
    });
    return { out: out, oscs: oscs };
  }

  function stopPad(pad) {
    if (!pad) return;
    var t = ctx.currentTime;
    pad.out.gain.cancelScheduledValues(t);
    pad.out.gain.setTargetAtTime(0.0001, t, 0.4);
    pad.oscs.forEach(function (o) { o.stop(t + 2); });
  }

  function schedule() {
    var th = THEMES[music.theme];
    if (!th) return;
    var spb = 60 / th.bpm / 2; // eighth notes
    // After a suspend (tab hidden / not yet unlocked) skip ahead instead of
    // bursting all the missed notes at once.
    if (music.nextAt < ctx.currentTime) music.nextAt = ctx.currentTime + 0.05;
    while (music.nextAt < ctx.currentTime + 0.4) {
      var s = music.step;
      // Sparse, slightly random pattern keeps it from looping audibly.
      if (s % 2 === 0 || Math.random() < 0.25) {
        var deg = th.scale[(s * 3 + (Math.random() < 0.3 ? 1 : 0)) % th.scale.length];
        var f = th.root * 4 * Math.pow(2, deg / 12);
        var vol = s % 8 === 0 ? 0.11 : 0.06;
        tone('triangle', f, f, spb * 1.6, vol, music.nextAt, musicBus);
        // soft echo
        tone('sine', f, f, spb * 1.6, vol * 0.35, music.nextAt + spb * 1.5, musicBus);
      }
      if (music.theme === 'boss' && s % 4 === 0) {
        tone('sine', th.root, th.root * 0.6, 0.25, 0.35, music.nextAt, musicBus);
      }
      music.step++;
      music.nextAt += spb;
    }
  }

  AM.playMusic = function (theme) {
    // Browsers block audio until a user gesture; remember the request.
    if (!AM.audioUnlocked) { music.pending = theme; return; }
    if (!init() || music.theme === theme) return;
    AM.stopMusic();
    music.theme = theme;
    music.step = 0;
    music.nextAt = ctx.currentTime + 0.1;
    music.pad = startPad(THEMES[theme]);
    music.timer = setInterval(function () {
      if (ctx.state === 'running') schedule();
    }, 150);
  };

  AM.stopMusic = function () {
    if (music.timer) clearInterval(music.timer);
    music.timer = null;
    if (ctx) stopPad(music.pad);
    music.pad = null;
    music.theme = null;
  };
})();
