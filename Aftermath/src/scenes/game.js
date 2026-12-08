/* Main gameplay scene: builds a level from ASCII, runs physics, combat, FX. */
var AM = window.AM || (window.AM = {});

AM.GameScene = class extends Phaser.Scene {
  constructor() { super('Game'); }

  init(data) {
    this.run = data.run;
    this.level = AM.LEVELS[this.run.level];
    this.levelTime = 0;
    this.finished = false;
    this.bossLocked = false;
    this.boss = null;
    this.banner = null; // message queued for the HUD
  }

  create() {
    var T = AM.TILE, self = this, run = this.run, level = this.level;
    var grid = AM.buildGrid(level);
    var rows = grid.length, cols = grid[0].length;
    this.mapW = cols * T;
    this.mapH = rows * T;

    this.physics.world.gravity.y = AM.PLAYER_TUNING.gravity;
    this.physics.world.setBounds(0, 0, this.mapW, this.mapH + 200);
    this.physics.world.setBoundsCollision(true, true, false, false);

    /* ---- parallax backdrop (fixed to camera; scrolled via tilePosition) ---- */
    this.add.image(0, 0, 'sky_' + level.theme).setOrigin(0).setScrollFactor(0);
    this.far = this.add.tileSprite(0, 0, AM.W, AM.H, 'far_' + level.theme).setOrigin(0).setScrollFactor(0);
    this.mid = this.add.tileSprite(0, 0, AM.W, AM.H, 'mid_' + level.theme).setOrigin(0).setScrollFactor(0);

    /* ---- tilemap ---- */
    var TL = AM.TILES;
    var data = [];
    var spawns = [];
    this.solid = [];
    var hash = AM.rng(cols * 31 + rows);
    for (var r = 0; r < rows; r++) {
      var line = [], solidLine = [];
      for (var c = 0; c < cols; c++) {
        var ch = grid[r][c];
        var idx = -1;
        if (ch === '#') {
          var above = r > 0 ? grid[r - 1][c] : '#';
          idx = above === '#' || above === 'X' ? (hash() < 0.15 ? TL.FILL2 : TL.FILL) : TL.TOP;
        } else if (ch === 'X') idx = TL.CRATE;
        else if (ch === '=') idx = TL.PLATFORM;
        else if (ch === '^') idx = TL.SPIKES;
        else if (ch !== '.') spawns.push({ ch: ch, x: c * T + T / 2, y: (r + 1) * T, row: r, col: c });
        line.push(idx);
        solidLine.push(idx >= 0 && idx !== TL.SPIKES);
      }
      data.push(line);
      this.solid.push(solidLine);
    }
    var map = this.make.tilemap({ data: data, tileWidth: T, tileHeight: T });
    var tiles = map.addTilesetImage('tiles', 'tiles_' + level.theme, T, T, 1, 2);
    this.layer = map.createLayer(0, tiles, 0, 0).setDepth(5);
    this.layer.setCollision([TL.TOP, TL.FILL, TL.FILL2, TL.CRATE]);
    // Ceilings: a solid tile with open air below shows the surface edge flipped.
    this.layer.forEachTile(function (t) {
      if ((t.index === TL.FILL || t.index === TL.FILL2) && t.y < rows - 1 && grid[t.y + 1][t.x] !== '#' && grid[t.y + 1][t.x] !== 'X') {
        t.index = TL.TOP;
        t.flipY = true;
      }
    });
    this.layer.forEachTile(function (t) {
      if (t.index === TL.PLATFORM) t.setCollision(false, false, true, false, false);
    });
    this.map = map;

    /* ---- groups ---- */
    this.enemies = this.physics.add.group();
    this.bullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 64, allowGravity: false });
    this.acid = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 24 });
    this.grenades = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 6 });
    this.shocks = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 6, allowGravity: false });
    this.pickups = this.physics.add.group({ allowGravity: false });
    this.flags = [];

    /* ---- FX ---- */
    this.createFx();

    /* ---- spawn entities ---- */
    var start = { x: 32, y: this.mapH - 3 * T };
    spawns.forEach(function (s) {
      switch (s.ch) {
        case 'P': start = { x: s.x, y: s.y }; break;
        case 'E':
          self.door = self.physics.add.staticSprite(s.x, s.y, 'door', 0).setOrigin(0.5, 1).setDepth(4);
          self.door.refreshBody();
          break;
        case 'K':
          var f = self.add.sprite(s.x, s.y, 'flag', 0).setOrigin(0.5, 1).setDepth(4);
          f.reached = false;
          self.flags.push(f);
          break;
        case 'w': AM.Enemy(self, 'walker', s.x, s.y); break;
        case 'r': AM.Enemy(self, 'runner', s.x, s.y); break;
        case 's': AM.Enemy(self, 'spitter', s.x, s.y); break;
        case 'b': AM.Enemy(self, 'brute', s.x, s.y); break;
        case 'Z': self.boss = AM.Boss(self, s.x, s.y); self.arenaX = (cols - level.arenaCols) * T; break;
        case 'c': self.addPickup('coin', s.x, s.y - 8); break;
        case 'h': self.addPickup('medkit', s.x, s.y - 6); break;
        case 'a': self.addPickup('ammo', s.x, s.y - 5); break;
        case 'g': self.addPickup('nade_pickup', s.x, s.y - 5); break;
      }
    });
    this.respawnPoint = start;

    /* ---- player ---- */
    this.player = AM.Player(this, start.x, start.y, run);
    this.player.body.setCollideWorldBounds(true);
    this.safe = { x: start.x, y: start.y };
    this.controls = new AM.Controls(this);

    /* ---- colliders ---- */
    var platformCheck = function (obj, tile) {
      if (tile.index !== TL.PLATFORM) return true;
      if (obj === self.player && self.player.dropTimer > 0) return false;
      var b = obj.body;
      return b.velocity.y >= 0 && b.prev.y + b.height <= tile.pixelY + 2;
    };
    this.physics.add.collider(this.player, this.layer, function (p, tile) {
      p.onPlatform = tile.index === TL.PLATFORM;
    }, platformCheck);
    this.physics.add.collider(this.enemies, this.layer, null, platformCheck);
    this.physics.add.collider(this.pickups, this.layer, null, platformCheck);
    this.physics.add.collider(this.grenades, this.layer, function (g) {
      if (Math.abs(g.body.velocity.y) > 40) AM.sfx('land');
    }, platformCheck);
    this.physics.add.collider(this.bullets, this.layer, function (b) {
      self.fx.sparks.explode(3, b.x, b.y);
      AM.sfx('wall');
      self.killProjectile(b);
    }, function (b, tile) { return tile.index !== TL.PLATFORM; });
    this.physics.add.collider(this.acid, this.layer, function (a) {
      self.splat(a);
    }, function (a, tile) { return tile.index !== TL.PLATFORM || a.body.velocity.y > 0; });

    this.physics.add.overlap(this.bullets, this.enemies, function (b, e) {
      if (!b.active || e.dying || !e.awake) return;
      self.damageEnemy(e, b.dmg, b.body.velocity.x > 0 ? 1 : -1, b.x, b.y);
      self.killProjectile(b);
    });
    this.physics.add.overlap(this.player, this.enemies, function (p, e) {
      if (e.dying || !e.awake) return;
      self.hurtPlayer(e.cfg.dmg, e.x);
    });
    this.physics.add.overlap(this.player, this.acid, function (p, a) {
      if (!a.active) return;
      self.splat(a);
      self.hurtPlayer(1, a.x);
    });
    this.physics.add.overlap(this.player, this.shocks, function (p, s) {
      if (s.active && p.body.bottom > s.y - 6) self.hurtPlayer(2, s.x);
    });
    this.physics.add.overlap(this.player, this.pickups, function (p, item) { self.collect(item); });
    if (this.door) {
      this.physics.add.overlap(this.player, this.door, function () { self.reachExit(); });
    }

    /* ---- camera ---- */
    var cam = this.cameras.main;
    cam.setBounds(0, 0, this.mapW, this.mapH);
    cam.startFollow(this.player, true, 0.12, 0.1);
    cam.setDeadzone(24, 48);
    cam.setRoundPixels(true);
    this.lookAhead = 0;

    /* ---- weather ---- */
    if (level.rain) {
      this.add.particles(0, 0, 'rain', {
        x: { min: 0, max: AM.W + 80 }, y: -8, lifespan: 750, speedY: { min: 380, max: 440 }, speedX: { min: -70, max: -50 },
        quantity: 2, frequency: 28, alpha: { min: 0.4, max: 0.9 },
      }).setScrollFactor(0).setDepth(20);
    }
    if (level.theme === 'roof') {
      this.add.particles(0, 0, 'px1', {
        x: { min: 0, max: AM.W }, y: AM.H + 2, lifespan: 4000, speedY: { min: -40, max: -15 }, speedX: { min: -10, max: 10 },
        alpha: { start: 1, end: 0 }, tint: [0xff7a3a, 0xffd36a, 0xd8463a], frequency: 90,
      }).setScrollFactor(0).setDepth(3);
    }

    /* ---- HUD & state ---- */
    AM.checkpoint(run);
    if (this.scene.isActive('HUD') || this.scene.isPaused('HUD')) this.scene.get('HUD').scene.restart();
    else this.scene.launch('HUD');
    this.hudMsg(level.day.toUpperCase() + ' — ' + level.title.toUpperCase(), level.intro, 3600);

    AM.playMusic(level.music);
    cam.fadeIn(500, 13, 11, 20);

    // Pause automatically when the window loses focus.
    this.onBlur = function () { if (!self.finished && !self.player.dead) self.pauseGame(); };
    this.game.events.on('blur', this.onBlur);
    this.input.keyboard.on('keydown-ESC', function () { self.pauseGame(); });
    this.input.keyboard.on('keydown-P', function () { self.pauseGame(); });
    this.input.keyboard.on('keydown-M', function () { AM.setMuted(!AM.save.muted); });
    this.events.once('shutdown', function () { self.game.events.off('blur', self.onBlur); });
    this.events.on('resume', function () {
      self.input.keyboard.resetKeys();
      self.controls.prev = {};
      self.controls.mouseFire = false;
    });
  }

  /* -------------------- helpers -------------------- */
  hudMsg(title, sub, ms) { this.banner = { title: title, sub: sub || '', ms: ms || 2200, id: Math.random() }; }

  pauseGame() {
    if (this.finished || this.scene.isPaused()) return;
    this.scene.pause();
    var hud = this.scene.get('HUD');
    if (hud && hud.showPause) hud.showPause();
  }

  solidAt(x, y) {
    var c = Math.floor(x / AM.TILE), r = Math.floor(y / AM.TILE);
    if (r < 0 || c < 0 || r >= this.solid.length || c >= this.solid[0].length) return false;
    return this.solid[r][c];
  }

  tileAt(x, y) {
    var t = this.layer.getTileAtWorldXY(x, y);
    return t ? t.index : -1;
  }

  createFx() {
    var self = this;
    var base = { lifespan: { min: 250, max: 550 }, emitting: false };
    function em(key, cfg, depth) {
      var c = {};
      for (var k in base) c[k] = base[k];
      for (var k2 in cfg) c[k2] = cfg[k2];
      return self.add.particles(0, 0, key, c).setDepth(depth || 12);
    }
    this.fx = {
      blood: em('px', { speed: { min: 30, max: 120 }, angle: { min: 200, max: 340 }, gravityY: 500, scale: { start: 1, end: 0.5 }, tint: [0x5a8a3a, 0x7a1e24, 0x3e6a2a] }),
      sparks: em('px1', { speed: { min: 40, max: 110 }, lifespan: { min: 120, max: 260 }, gravityY: 200, tint: [0xffe38a, 0xffb84a, 0xffffff] }),
      dustEm: em('px', { speed: { min: 10, max: 40 }, angle: { min: 190, max: 350 }, lifespan: { min: 250, max: 450 }, gravityY: -20, alpha: { start: 0.7, end: 0 }, tint: 0xb9b0c8 }, 9),
      fire: em('px', { speed: { min: 40, max: 200 }, lifespan: { min: 200, max: 600 }, scale: { start: 2, end: 0 }, tint: [0xffe38a, 0xff7a3a, 0xd8463a], blendMode: 'ADD' }, 14),
      smoke: em('px', { speed: { min: 10, max: 60 }, lifespan: { min: 500, max: 1100 }, scale: { start: 2.5, end: 4 }, alpha: { start: 0.5, end: 0 }, gravityY: -60, tint: [0x3b3552, 0x4a4060] }, 13),
      acid: em('px', { speed: { min: 20, max: 80 }, angle: { min: 200, max: 340 }, gravityY: 400, tint: [0x7bff4a, 0xb8c44a] }),
      dust: function (x, y, n) { self.fx.dustEm.explode(n, x, y - 1); },
    };
    this.muzzle = this.add.image(0, 0, 'muzzle').setDepth(12).setVisible(false).setBlendMode('ADD');
  }

  addPickup(kind, x, y, dropped) {
    var item = this.pickups.create(x, y, kind === 'coin' ? 'coin' : kind, 0);
    item.kind = kind;
    item.setDepth(7);
    if (kind === 'coin') item.play('coin_spin'), item.anims.setProgress(Math.random());
    if (dropped) {
      item.body.setAllowGravity(true);
      item.body.setBounce(0.45);
      item.body.setDragX(60);
      item.body.setVelocity(Phaser.Math.Between(-60, 60), Phaser.Math.Between(-200, -120));
      item.ttl = 14000;
    } else {
      item.baseY = y;
    }
    return item;
  }

  /* -------------------- combat -------------------- */
  fire(p) {
    var run = this.run;
    var key = run.current;
    if (run.ammo[key] <= 0) {
      AM.sfx('empty');
      AM.selectWeapon(this, p, 'pistol');
      return;
    }
    var w = AM.WEAPONS[key];
    p.fireCd = w.rate;
    var dir = p.facing;
    var mx = p.gun.x + dir * w.muzzle, my = p.gun.y;

    // Point-blank against a wall: just sparks.
    if (this.solidAt(mx, my) && this.tileAt(mx, my) !== AM.TILES.PLATFORM) {
      this.fx.sparks.explode(3, mx - dir * 3, my);
      AM.sfx('wall');
      return;
    }
    if (isFinite(run.ammo[key])) run.ammo[key]--;

    var dmg = w.dmg * AM.damageMult(run);
    for (var i = 0; i < w.pellets; i++) {
      var b = this.bullets.get(p.x, my);
      if (!b) break;
      b.setTexture(w.pellets > 1 ? 'pellet' : 'bullet');
      var spread = w.pellets > 1 ? ((i / (w.pellets - 1)) - 0.5) * 2 * w.spread + (Math.random() - 0.5) * 0.05 : (Math.random() - 0.5) * 2 * w.spread;
      var ang = (dir < 0 ? Math.PI : 0) + spread;
      var sp = w.speed * (w.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
      // Spawn at the body (not the muzzle) so point-blank shots still
      // register on enemies overlapping the player; hidden until clear of the barrel.
      var sx = p.x + dir * 2;
      b.setActive(true).setVisible(false).setDepth(11);
      b.body.enable = true;
      b.body.reset(sx, my);
      b.revealAt = Math.abs(mx - sx);
      b.startX = sx;
      b.body.setAllowGravity(false);
      b.body.setSize(b.width, b.height);
      b.body.setVelocity(Math.cos(ang) * sp, Math.sin(ang) * sp);
      b.setRotation(ang);
      b.life = w.life * (w.pellets > 1 ? 0.8 + Math.random() * 0.4 : 1);
      b.dmg = dmg;
    }

    this.muzzle.setPosition(mx, my).setVisible(true).setScale(w.pellets > 1 ? 1.3 : 1).setRotation(Math.random() * 6);
    this.muzzleT = 50;
    AM.sfx(w.sound);
    if (w.shake) this.cameras.main.shake(90, w.shake);
    if (w.kick > 50 && p.body.blocked.down) p.body.setVelocityX(p.body.velocity.x - dir * w.kick);
    if (run.ammo[key] <= 0) AM.selectWeapon(this, p, 'pistol');
  }

  killProjectile(b) {
    b.setActive(false).setVisible(false);
    b.body.enable = false;
    b.body.stop();
  }

  throwGrenade(p) {
    if (this.run.grenades <= 0) { AM.sfx('empty'); return; }
    var g = this.grenades.get(p.x + p.facing * 6, p.y - 14, 'grenade');
    if (!g) return;
    this.run.grenades--;
    g.setActive(true).setVisible(true).setDepth(11);
    g.body.enable = true;
    g.body.reset(p.x + p.facing * 6, p.y - 14);
    g.body.setAllowGravity(true);
    g.body.setBounce(0.45, 0.45);
    g.body.setDrag(40, 0);
    g.body.setVelocity(p.facing * 170 + p.body.velocity.x * 0.4, -210);
    g.body.setAngularVelocity(p.facing * 600);
    g.fuse = 1100;
    AM.sfx('throw');
  }

  explode(x, y, radius, dmg) {
    var self = this;
    AM.sfx('explode');
    this.cameras.main.shake(260, 0.014);
    this.fx.fire.explode(30, x, y);
    this.fx.smoke.explode(14, x, y);
    this.fx.sparks.explode(16, x, y);
    var ring = this.add.image(x, y, 'ring').setDepth(14).setBlendMode('ADD').setTint(0xffd36a).setScale(0.2);
    var glow = this.add.image(x, y, 'glow').setDepth(4).setBlendMode('ADD').setTint(0xff9a4a).setScale(3).setAlpha(0.8);
    this.tweens.add({ targets: ring, scale: radius / 13, alpha: 0, duration: 320, ease: 'Cubic.out', onComplete: function () { ring.destroy(); } });
    this.tweens.add({ targets: glow, alpha: 0, scale: 4, duration: 400, onComplete: function () { glow.destroy(); } });
    this.enemies.getChildren().slice().forEach(function (e) {
      if (!e.awake || e.dying) return;
      var d = Phaser.Math.Distance.Between(x, y, e.x, e.y - e.height / 2);
      if (d < radius + e.width / 2) self.damageEnemy(e, dmg * (1 - (d / (radius * 2))), e.x < x ? -1 : 1, e.x, e.y - e.height / 2, true);
    });
  }

  spitAcid(x, y, tx, ty, speedMul) {
    var a = this.acid.get(x, y, 'acid');
    if (a) a.setTexture('acid');
    if (!a) return;
    var g = this.physics.world.gravity.y;
    var dx = tx - x, dy = ty - y;
    var t = Phaser.Math.Clamp(Math.abs(dx) / (150 * (speedMul || 1)), 0.45, 1.1);
    a.setActive(true).setVisible(true).setDepth(11);
    a.body.enable = true;
    a.body.reset(x, y);
    a.body.setAllowGravity(true);
    a.body.setSize(4, 4);
    a.body.setVelocity(dx / t, (dy - 0.5 * g * t * t) / t);
    a.life = 3000;
    AM.sfx('spit');
  }

  splat(a) {
    this.fx.acid.explode(8, a.x, a.y);
    AM.sfx('splat');
    this.killProjectile(a);
  }

  shockwave(x, y, dir) {
    var s = this.shocks.get(x, y - 4, 'shock');
    if (!s) return;
    s.setActive(true).setVisible(true).setDepth(11).setFlipX(dir < 0);
    s.body.enable = true;
    s.body.reset(x, y - 4);
    s.body.setSize(14, 7);
    s.body.setVelocity(dir * 175, 0);
    s.life = 1500;
  }

  spawnEnemy(type, x, y, dropIn) {
    var e = AM.Enemy(this, type, x, y);
    if (dropIn) {
      this.wake(e);
      e.state = 'chase';
      this.fx.dust(x, y, 6);
    }
    return e;
  }

  wake(e) {
    e.awake = true;
    e.setVisible(true);
    e.body.enable = true;
    e.body.reset(e.x, e.y);
  }

  damageEnemy(e, dmg, dir, hx, hy, explosive) {
    e.hp -= dmg;
    e.flash = 70;
    e.setTintFill(0xffffff);
    this.fx.blood.explode(explosive ? 10 : 4, hx, hy);
    AM.sfx('hit');
    if (!e.isBoss) {
      var knock = e.type === 'brute' ? 30 : explosive ? 160 : 70;
      e.body.setVelocityX(dir * knock);
      if (explosive) e.body.setVelocityY(-160);
      e.hitKnock = explosive ? 250 : 90;
      if (e.state === 'patrol') e.state = 'chase';
    }
    if (e.hp <= 0) this.killEnemy(e, dir);
  }

  killEnemy(e, dir) {
    e.dying = true;
    e.body.enable = false;
    e.anims.stop();
    this.run.kills++;
    this.run.score += e.cfg.score;
    AM.sfx('zdie');
    this.fx.blood.explode(e.isBoss ? 60 : 14, e.x, e.y - e.height / 2);
    var n = e.cfg.coins;
    for (var i = 0; i < n; i++) this.addPickup('coin', e.x, e.y - e.height / 2, true);
    if (Math.random() < (e.type === 'brute' ? 0.5 : 0.06)) this.addPickup(Math.random() < 0.5 ? 'ammo' : 'medkit', e.x, e.y - 10, true).ttl = 20000;

    if (e.isBoss) { this.bossDefeated(e); return; }
    this.tweens.add({
      targets: e, angle: -90 * dir * (e.flipX ? -1 : 1), y: e.y + 2, alpha: 0, duration: 650, ease: 'Quad.in',
      onComplete: function () { e.destroy(); },
    });
    e.clearTint();
    e.setTint(0x8a8a8a);
  }

  hurtPlayer(dmg, fromX, force) {
    var p = this.player;
    if (p.dead || this.finished || (!force && p.invuln > 0)) return;
    this.run.hp = Math.max(0, this.run.hp - dmg);
    p.invuln = 1100;
    p.hurtTimer = 260;
    var dir = p.x < fromX ? -1 : 1;
    p.body.setVelocity(dir * 150, -190);
    this.cameras.main.shake(150, 0.008);
    this.cameras.main.flash(120, 120, 20, 20);
    this.fx.blood.explode(6, p.x, p.y - 12);
    AM.sfx('hurt');
    if (this.run.hp <= 0) this.playerDied();
  }

  playerDied() {
    var self = this, p = this.player, run = this.run;
    p.dead = true;
    p.gun.setVisible(false);
    p.body.setVelocity(0, -160);
    p.anims.stop();
    p.setFrame(10);
    p.setTint(0xd85a5a);
    this.tweens.add({ targets: p, angle: p.facing * -90, duration: 500 });
    var lost = Math.floor(run.coins * 0.2);
    run.coins -= lost;
    run.score = Math.max(0, run.score - 100);
    run.deaths = (run.deaths || 0) + 1;
    this.hudMsg('YOU DIED', lost ? 'Dropped ' + lost + ' coins. Back to the last checkpoint.' : 'Back to the last checkpoint.', 1800);
    this.time.delayedCall(1900, function () {
      p.dead = false;
      p.setAngle(0).clearTint().setAlpha(1);
      p.body.reset(self.respawnPoint.x, self.respawnPoint.y);
      run.hp = run.maxHp;
      p.invuln = 1500;
      if (run.ammo[run.current] <= 0) AM.selectWeapon(self, p, 'pistol');
      self.cameras.main.flash(300, 13, 11, 20);
    });
  }

  collect(item) {
    var run = this.run, p = this.player;
    if (!item.active || p.dead) return;
    switch (item.kind) {
      case 'coin':
        run.coins++;
        run.score += 5;
        AM.sfx('coin');
        break;
      case 'medkit':
        if (run.hp >= run.maxHp) return; // leave it for later
        run.hp = Math.min(run.maxHp, run.hp + 2);
        AM.sfx('pickup');
        break;
      case 'ammo':
        var got = false;
        if (run.owned.shotgun) { run.ammo.shotgun = Math.min(AM.WEAPONS.shotgun.ammoMax, run.ammo.shotgun + 12); got = true; }
        if (run.owned.rifle) { run.ammo.rifle = Math.min(AM.WEAPONS.rifle.ammoMax, run.ammo.rifle + 60); got = true; }
        if (!got) { run.coins += 5; run.score += 25; }
        AM.sfx('pickup');
        break;
      case 'nade_pickup':
        run.grenades = Math.min(9, run.grenades + 2);
        AM.sfx('pickup');
        break;
    }
    this.fx.sparks.explode(5, item.x, item.y);
    item.destroy();
  }

  /* -------------------- progression -------------------- */
  reachExit() {
    if (this.finished || this.player.dead) return;
    if (this.boss && !this.boss.dying) {
      if (!this.doorHintT || this.time.now > this.doorHintT) {
        this.hudMsg('SEALED', 'Patient Zero must fall first.', 1500);
        this.doorHintT = this.time.now + 2500;
      }
      return;
    }
    var self = this, run = this.run;
    this.finished = true;
    this.door.setFrame(1);
    AM.sfx('door');
    this.player.body.setVelocity(0, 0);
    this.player.body.setAllowGravity(false);
    this.player.anims.play('p_idle');
    this.player.gun.setVisible(false);
    this.tweens.add({ targets: this.player, alpha: 0, x: this.door.x, duration: 500 });

    var bonus = Math.max(0, 600 - Math.floor(this.levelTime) * 2);
    run.score += bonus;
    this.clearStats = { time: this.levelTime, bonus: bonus };
    this.hudMsg('AREA CLEARED', 'Time ' + AM.fmtTime(this.levelTime) + '  ·  Bonus +' + bonus, 2400);

    this.time.delayedCall(2300, function () {
      self.cameras.main.fadeOut(500, 13, 11, 20);
      self.cameras.main.once('camerafadeoutcomplete', function () {
        self.scene.stop('HUD');
        if (run.level >= AM.LEVELS.length - 1) {
          self.scene.start('End', { run: run, won: true });
        } else {
          run.level++;
          run.hp = run.maxHp;
          AM.checkpoint(run);
          self.scene.start('Shop', { run: run });
        }
      });
    });
  }

  bossDefeated(b) {
    var self = this;
    this.bossLocked = false;
    this.physics.world.setBounds(0, 0, this.mapW, this.mapH + 200);
    this.time.timeScale = 0.5;
    this.tweens.timeScale = 0.5;
    var n = 0;
    this.time.addEvent({
      delay: 120, repeat: 7, callback: function () {
        n++;
        self.explode(b.x + Phaser.Math.Between(-20, 20), b.y - Phaser.Math.Between(6, 40), 20, 0);
        if (n === 8) {
          self.time.timeScale = 1;
          self.tweens.timeScale = 1;
          b.setVisible(false);
          self.door.setFrame(1);
          AM.sfx('door');
          self.hudMsg('PATIENT ZERO IS DOWN', 'Get to the evac door!', 2600);
        }
      },
    });
    this.tweens.add({ targets: b, alpha: 0.2, duration: 900 });
  }

  /* -------------------- main loop -------------------- */
  update(time, delta) {
    var dt = Math.min(delta, 50) / 1000;
    var p = this.player, run = this.run, self = this, T = AM.TILE, cam = this.cameras.main;
    if (!this.finished) this.levelTime += dt;
    run.time += dt;

    this.controls.update();
    if (!this.finished) AM.updatePlayer(this, p, this.controls, dt);

    if (!p.dead && !this.finished) {
      // hazards: spikes & pits
      if (this.tileAt(p.x, p.y - 3) === AM.TILES.SPIKES) {
        this.hurtPlayer(1, p.x - p.facing);
        p.body.setVelocityY(-280);
      }
      if (p.body.blocked.down && this.solidAt(p.x - 4, p.y + 2) && this.solidAt(p.x + 4, p.y + 2) && this.tileAt(p.x, p.y - 3) !== AM.TILES.SPIKES) {
        this.safe.x = p.x; this.safe.y = p.y;
      }
      if (p.y > this.mapH + 40) {
        this.hurtPlayer(1, p.x, true);
        if (!p.dead) {
          p.body.reset(this.safe.x, this.safe.y - 2);
          p.invuln = 1200;
        }
      }
      // checkpoints
      for (var i = 0; i < this.flags.length; i++) {
        var f = this.flags[i];
        if (!f.reached && Math.abs(p.x - f.x) < 12 && Math.abs(p.y - f.y) < 32) {
          f.reached = true;
          f.setFrame(1);
          this.respawnPoint = { x: f.x, y: f.y };
          run.hp = Math.min(run.maxHp, run.hp + 1);
          AM.sfx('checkpoint');
          this.hudMsg('CHECKPOINT', '', 1200);
        }
      }
    }

    // look-ahead in facing direction
    this.lookAhead += ((p.facing * 28) - this.lookAhead) * Math.min(1, dt * 3);
    cam.setFollowOffset(-this.lookAhead, 16);

    // parallax
    this.far.tilePositionX = cam.scrollX * 0.15;
    this.mid.tilePositionX = cam.scrollX * 0.4;
    this.mid.tilePositionY = Math.max(0, (cam.scrollY - (this.mapH - AM.H)) * 0.2);

    // muzzle flash
    if (this.muzzleT > 0) { this.muzzleT -= delta; if (this.muzzleT <= 0) this.muzzle.setVisible(false); }

    // enemies: wake when close to the view, sleep when far (saves physics work)
    var cx = cam.scrollX + AM.W / 2;
    this.enemies.getChildren().slice().forEach(function (e) {
      if (e.dying) return;
      var d = Math.abs(e.x - cx);
      if (!e.awake) {
        if (d < AM.W / 2 + 48 && !e.isBoss) self.wake(e);
        return;
      }
      if (e.isBoss) { AM.updateBoss(self, e, p, dt); return; }
      if (d > AM.W * 1.5) { e.body.enable = false; e.setVisible(false); e.awake = false; return; }
      AM.updateEnemy(self, e, p, dt);
      if (e.y > self.mapH + 40) e.destroy();
    });

    // boss arena
    if (this.boss && !this.boss.dying && !this.bossLocked && p.x > this.arenaX + 3 * T) {
      this.bossLocked = true;
      var aw = this.mapW - this.arenaX;
      this.physics.world.setBounds(this.arenaX, 0, aw, this.mapH + 200);
      cam.setBounds(this.arenaX, 0, aw, this.mapH);
      this.wake(this.boss);
      this.boss.state = 'intro';
      this.boss.timer = 1600;
      this.boss.setFrame(4);
      AM.sfx('roar');
      cam.shake(900, 0.008);
      this.hudMsg('PATIENT ZERO', 'The source of the infection.', 2200);
    }

    // projectiles
    var ms = delta;
    this.bullets.getChildren().forEach(function (b) {
      if (!b.active) return;
      b.life -= ms;
      if (!b.visible && Math.abs(b.x - b.startX) >= b.revealAt) b.setVisible(true);
      if (b.life <= 0) self.killProjectile(b);
    });
    this.acid.getChildren().forEach(function (a) {
      if (!a.active) return;
      a.life -= ms;
      a.rotation += dt * 8;
      if (a.life <= 0 || a.y > self.mapH) self.killProjectile(a);
    });
    this.shocks.getChildren().forEach(function (s) {
      if (!s.active) return;
      s.life -= ms;
      if (Math.random() < 0.3) self.fx.dust(s.x, s.y + 4, 1);
      if (s.life <= 0 || s.x < self.arenaX || s.x > self.mapW) self.killProjectile(s);
    });
    this.grenades.getChildren().forEach(function (g) {
      if (!g.active) return;
      g.fuse -= ms;
      if (g.body.blocked.down) g.body.setAngularVelocity(g.body.angularVelocity * 0.9);
      if (g.fuse <= 0) {
        self.killProjectile(g);
        self.explode(g.x, g.y, 44, 7 * AM.damageMult(run));
      }
    });

    // pickups: gentle bob, magnet, expiry for dropped coins
    var t = time / 1000;
    this.pickups.getChildren().slice().forEach(function (it) {
      var dx = p.x - it.x, dy = (p.y - 10) - it.y;
      var d2 = dx * dx + dy * dy;
      if (it.kind === 'coin' && d2 < 40 * 40 && !p.dead) {
        it.magnet = true;
        it.body.setAllowGravity(false);
        var d = Math.sqrt(d2) || 1;
        it.body.setVelocity(dx / d * 220, dy / d * 220);
      } else if (it.baseY !== undefined && !it.magnet) {
        it.y = it.baseY + Math.round(Math.sin(t * 3 + it.x * 0.1));
      }
      if (it.ttl !== undefined) {
        it.ttl -= ms;
        if (it.ttl < 2500) it.setVisible(Math.floor(it.ttl / 120) % 2 === 0);
        if (it.ttl <= 0) it.destroy();
      }
    });
  }
};
