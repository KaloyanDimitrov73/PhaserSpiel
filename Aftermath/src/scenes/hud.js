/* HUD overlay: health, weapon/ammo, coins, boss bar, banners, pause menu and
 * touch controls. Texts are only re-rendered when their value changes. */
var AM = window.AM || (window.AM = {});

AM.HUDScene = class extends Phaser.Scene {
  constructor() { super('HUD'); }

  create() {
    var W = AM.W, H = AM.H, C = AM.COLORS, self = this;
    this.gameScene = this.scene.get('Game');
    this.cache = {};

    this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.55);

    // top bar backdrop for legibility
    var bar = this.add.graphics();
    bar.fillStyle(0x0d0b14, 0.55).fillRect(0, 0, W, 20);
    bar.fillStyle(0x0d0b14, 0.35).fillRect(0, 20, W, 1);

    this.hearts = [];
    for (var i = 0; i < 10; i++) this.hearts.push(this.add.image(6 + i * 10, 6, 'heart').setOrigin(0).setVisible(false));

    this.weaponIcon = this.add.image(128, 10, 'gun_pistol').setOrigin(0, 0.5).setScale(1);
    this.ammoText = this.add.text(148, 6, '', AM.text(8, C.text));
    this.nadeIcon = this.add.image(212, 10, 'grenade').setOrigin(0.5);
    this.nadeText = this.add.text(219, 6, '', AM.text(8, C.text));

    this.coinIcon = this.add.sprite(W - 108, 10, 'coin', 0).setOrigin(0.5);
    this.coinIcon.play('coin_spin');
    this.coinText = this.add.text(W - 101, 6, '', AM.text(8, C.accent));
    this.scoreText = this.add.text(W - 6, 6, '', AM.text(8, C.text)).setOrigin(1, 0);

    // boss health bar
    this.bossBar = this.add.container(W / 2, H - 18).setVisible(false);
    var bb = this.add.rectangle(0, 0, 202, 8, 0x0d0b14).setStrokeStyle(1, 0x4a4060);
    this.bossFill = this.add.rectangle(-100, 0, 200, 6, 0xc24a6a).setOrigin(0, 0.5);
    var bt = this.add.text(0, -12, 'PATIENT ZERO', AM.text(8, '#ff8aa8')).setOrigin(0.5);
    this.bossBar.add([bb, this.bossFill, bt]);

    // banner
    this.bannerTitle = this.add.text(W / 2, 78, '', AM.text(16, C.text, { fontStyle: 'bold' })).setOrigin(0.5).setAlpha(0);
    this.bannerTitle.setShadow(1, 1, '#0d0b14', 0, false, true);
    this.bannerSub = this.add.text(W / 2, 98, '', AM.text(8, C.dim, { align: 'center', wordWrap: { width: 360 } })).setOrigin(0.5, 0).setAlpha(0);
    this.bannerSub.setShadow(1, 1, '#0d0b14', 0, false, true);
    this.bannerId = null;

    // low-health pulse
    this.lowHp = this.add.rectangle(0, 0, W, H, 0xe04848, 0).setOrigin(0);

    if (AM.isTouch()) this.createTouch();
    this.pauseLayer = null;

    this.events.once('shutdown', function () { AM.touch = {}; self.pauseLayer = null; });
  }

  set(key, value, fn) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    fn(value);
  }

  update(time) {
    var g = this.gameScene, run = g && g.run;
    if (!run) return;
    var self = this;

    this.set('hp', run.hp + '/' + run.maxHp, function () {
      self.hearts.forEach(function (h, i) {
        h.setVisible(i < run.maxHp).setTexture(i < run.hp ? 'heart' : 'heart_empty');
      });
    });
    var ammo = run.ammo[run.current];
    this.set('wpn', run.current + ':' + ammo, function () {
      self.weaponIcon.setTexture(AM.WEAPONS[run.current].key);
      self.ammoText.setText(isFinite(ammo) ? String(ammo) : '∞');
      self.ammoText.setColor(isFinite(ammo) && ammo <= AM.WEAPONS[run.current].ammoMax * 0.15 ? AM.COLORS.danger : AM.COLORS.text);
    });
    this.set('nade', run.grenades, function (v) { self.nadeText.setText('×' + v); self.nadeText.setColor(v ? AM.COLORS.text : AM.COLORS.dim); });
    this.set('coins', run.coins, function (v) { self.coinText.setText(String(v)); });
    this.set('score', run.score, function (v) { self.scoreText.setText(String(v).padStart(6, '0')); });

    // boss bar
    var boss = g.boss;
    var showBoss = !!(boss && g.bossLocked && !boss.dying);
    this.bossBar.setVisible(showBoss);
    if (showBoss) this.bossFill.width = Math.max(0, 200 * boss.hp / AM.BOSS_HP);

    // banner messages from the game scene
    if (g.banner && g.banner.id !== this.bannerId) this.showBanner(g.banner);

    // low health warning pulse
    var low = run.hp === 1 && !g.player.dead;
    this.lowHp.fillAlpha = low ? 0.08 + 0.06 * Math.sin(time / 180) : 0;
  }

  showBanner(b) {
    this.bannerId = b.id;
    this.tweens.killTweensOf([this.bannerTitle, this.bannerSub]);
    this.bannerTitle.setText(b.title).setAlpha(0).setY(70);
    this.bannerSub.setText(b.sub).setAlpha(0);
    this.tweens.add({ targets: this.bannerTitle, alpha: 1, y: 78, duration: 260, ease: 'Back.out' });
    this.tweens.add({ targets: this.bannerSub, alpha: 1, duration: 260, delay: 120 });
    this.tweens.add({ targets: [this.bannerTitle, this.bannerSub], alpha: 0, duration: 400, delay: b.ms });
  }

  /* ---------------- pause ---------------- */
  showPause() {
    if (this.pauseLayer) return;
    var W = AM.W, H = AM.H, C = AM.COLORS, self = this, g = this.gameScene;
    this.tweens.killTweensOf([this.bannerTitle, this.bannerSub]);
    this.bannerTitle.setAlpha(0);
    this.bannerSub.setAlpha(0);
    var L = this.add.container(0, 0).setDepth(100);
    L.add(this.add.rectangle(0, 0, W, H, 0x0d0b14, 0.82).setOrigin(0).setInteractive());
    L.add(this.add.text(W / 2, 56, 'PAUSED', AM.text(16, C.text, { fontStyle: 'bold' })).setOrigin(0.5));
    var lvl = g.level;
    L.add(this.add.text(W / 2, 76, lvl.day.toUpperCase() + ' — ' + lvl.title.toUpperCase() + '   ·   ' + AM.fmtTime(g.levelTime), AM.text(8, C.dim)).setOrigin(0.5));
    var soundLabel = function () { return AM.save.muted ? 'SOUND: OFF' : AM.save.music ? 'SOUND: ON' : 'SOUND: SFX ONLY'; };
    var bResume = AM.button(this, W / 2, 110, 'RESUME', function () { self.hidePause(); });
    var bRestart = AM.button(this, W / 2, 134, 'RESTART AREA', function () {
      var snap = AM.save.checkpoint ? AM.cloneRun(AM.save.checkpoint) : g.run;
      self.hidePause(true);
      g.scene.restart({ run: snap });
    });
    var bSound = AM.button(this, W / 2, 158, soundLabel(), function () {
      if (AM.save.muted) { AM.setMuted(false); AM.setMusic(true); }
      else if (AM.save.music) AM.setMusic(false);
      else AM.setMuted(true);
      bSound.label.setText(soundLabel());
    });
    var bQuit = AM.button(this, W / 2, 182, 'QUIT TO MENU', function () {
      self.hidePause(true);
      g.scene.stop();
      self.scene.start('Menu');
    });
    [bResume, bRestart, bSound, bQuit].forEach(function (b) { L.add(b); });
    this.pauseMenu = new AM.Menu(this, [bResume, bRestart, bSound, bQuit], function () { self.hidePause(); });
    this.pauseLayer = L;
    // The key that opened the menu is still being dispatched this frame;
    // ignore input briefly so it doesn't immediately close it again.
    this.pauseMenu.locked = true;
    this.pauseKey = function (ev) { if (ev.code === 'KeyP' && !self.pauseMenu.locked) self.hidePause(); };
    this.input.keyboard.on('keydown', this.pauseKey);
    this.time.delayedCall(150, function () { if (self.pauseMenu) self.pauseMenu.locked = false; });
  }

  hidePause(noResume) {
    if (!this.pauseLayer) return;
    this.input.keyboard.off('keydown', this.pauseKey);
    this.input.keyboard.off('keydown', this.pauseMenu.handler);
    this.pauseLayer.destroy();
    this.pauseLayer = null;
    if (!noResume) this.gameScene.scene.resume();
  }

  /* ---------------- touch controls ---------------- */
  createTouch() {
    var self = this, H = AM.H, W = AM.W;
    this.input.addPointer(3);
    AM.touch = {};
    var defs = [
      { k: 'left', x: 26, y: H - 30, label: '◀' },
      { k: 'right', x: 66, y: H - 30, label: '▶' },
      { k: 'nade', x: W - 106, y: H - 26, label: 'G' },
      { k: 'swap', x: W - 106, y: H - 62, label: '⇄' },
      { k: 'fire', x: W - 66, y: H - 36, label: '✦' },
      { k: 'jump', x: W - 28, y: H - 60, label: '▲' },
    ];
    defs.forEach(function (d) {
      var img = self.add.image(d.x, d.y, 'ui_btn').setAlpha(0.8).setScrollFactor(0).setDepth(50);
      self.add.text(d.x, d.y, d.label, AM.text(8, '#f2ecf7')).setOrigin(0.5).setDepth(51).setAlpha(0.8);
      img.setInteractive(new Phaser.Geom.Circle(14, 14, 18), Phaser.Geom.Circle.Contains);
      var on = function () { AM.touch[d.k] = true; img.setAlpha(1); };
      var off = function () { AM.touch[d.k] = false; img.setAlpha(0.8); };
      img.on('pointerdown', on);
      img.on('pointerover', function (p) { if (p.isDown) on(); });
      img.on('pointerup', off);
      img.on('pointerout', off);
    });
    var pause = this.add.text(W / 2, 6, 'II', AM.text(8, AM.COLORS.text)).setOrigin(0.5, 0).setInteractive();
    pause.on('pointerup', function () { self.gameScene.pauseGame(); });
  }
};
