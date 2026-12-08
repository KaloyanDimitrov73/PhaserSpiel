/* Game objects: input abstraction, player, enemies, boss. */
var AM = window.AM || (window.AM = {});

/* ---------------- input: keyboard + gamepad + touch merged ---------------- */
AM.Controls = function (scene) {
  var K = Phaser.Input.Keyboard.KeyCodes;
  var kb = scene.input.keyboard;
  function keys(list) { return list.map(function (c) { return kb.addKey(c, true, false); }); }
  this.scene = scene;
  this.k = {
    left: keys([K.LEFT, K.A]),
    right: keys([K.RIGHT, K.D]),
    down: keys([K.DOWN, K.S]),
    jump: keys([K.UP, K.W, K.SPACE, K.Z]),
    fire: keys([K.X, K.J]),
    nade: keys([K.C, K.K]),
    swap: keys([K.Q, K.L]),
    w1: keys([K.ONE]), w2: keys([K.TWO]), w3: keys([K.THREE]),
  };
  this.prev = {};
  this.state = {};
  this.mouseFire = false;
  this.mouseNade = false;
  var self = this;
  if (!AM.isTouch()) {
    scene.input.mouse.disableContextMenu();
    scene.input.on('pointerdown', function (p) {
      if (p.rightButtonDown()) self.mouseNade = true; else self.mouseFire = true;
    });
    scene.input.on('pointerup', function () { self.mouseFire = false; });
    scene.input.on('wheel', function () { self.wheelSwap = true; });
  }
};
AM.Controls.prototype.update = function () {
  var any = function (arr) { for (var i = 0; i < arr.length; i++) if (arr[i].isDown) return true; return false; };
  var t = AM.touch || {};
  var pad = this.scene.input.gamepad && this.scene.input.gamepad.total ? this.scene.input.gamepad.getPad(0) : null;
  var ax = pad ? pad.leftStick.x : 0;
  var s = {
    left: any(this.k.left) || t.left || (pad && (pad.left || ax < -0.4)),
    right: any(this.k.right) || t.right || (pad && (pad.right || ax > 0.4)),
    down: any(this.k.down) || (pad && (pad.down || pad.leftStick.y > 0.6)),
    jump: any(this.k.jump) || t.jump || (pad && pad.A),
    fire: any(this.k.fire) || t.fire || this.mouseFire || (pad && (pad.X || pad.R2 > 0.3)),
    nade: any(this.k.nade) || t.nade || this.mouseNade || (pad && (pad.B || pad.L2 > 0.3)),
    swap: any(this.k.swap) || t.swap || this.wheelSwap || (pad && (pad.Y || pad.R1)),
    w1: any(this.k.w1), w2: any(this.k.w2), w3: any(this.k.w3),
  };
  this.mouseNade = false;
  this.wheelSwap = false;
  this.pressed = {};
  for (var k in s) { s[k] = !!s[k]; this.pressed[k] = s[k] && !this.prev[k]; }
  this.prev = s;
  this.state = s;
};

/* ---------------- player ---------------- */
AM.Player = function (scene, x, y, run) {
  var s = scene.physics.add.sprite(x, y, 'player', 0);
  s.setOrigin(0.5, 1);
  s.body.setSize(8, 18).setOffset(4, 5);
  s.body.setMaxVelocity(140, 420);
  s.setDepth(10);
  s.run = run;
  s.facing = 1;
  s.coyote = 0;
  s.jumpBuffer = 0;
  s.fireCd = 0;
  s.invuln = 0;
  s.hurtTimer = 0;
  s.dropTimer = 0;
  s.wasOnGround = true;
  s.dead = false;
  s.gun = scene.add.image(x, y, AM.WEAPONS[run.current].key).setOrigin(0.15, 0.5).setDepth(11);
  return s;
};

AM.PLAYER_TUNING = { speed: 112, accel: 1100, airAccel: 750, friction: 1400, jump: 300, gravity: 820 };

AM.updatePlayer = function (scene, p, c, dt) {
  var T = AM.PLAYER_TUNING;
  var body = p.body;
  var onGround = body.blocked.down || body.touching.down;
  var ms = dt * 1000;

  if (p.dead) return;

  // horizontal: accelerate toward target speed, snappy turn-around
  var dir = (c.state.right ? 1 : 0) - (c.state.left ? 1 : 0);
  var target = dir * T.speed;
  var accel = onGround ? (dir ? T.accel : T.friction) : T.airAccel;
  if (dir && Math.sign(body.velocity.x) === -dir) accel *= 1.8;
  var vx = body.velocity.x;
  if (vx < target) vx = Math.min(target, vx + accel * dt);
  else if (vx > target) vx = Math.max(target, vx - accel * dt);
  if (p.hurtTimer > 0) vx = body.velocity.x; // knockback takes over briefly
  body.setVelocityX(vx);
  if (dir) p.facing = dir;

  // jump with coyote time + input buffer + variable height
  p.coyote = onGround ? 100 : p.coyote - ms;
  p.jumpBuffer = c.pressed.jump ? 120 : p.jumpBuffer - ms;
  if (p.jumpBuffer > 0 && p.coyote > 0) {
    if (c.state.down && p.onPlatform) {
      p.dropTimer = 220; // drop through one-way platform
      body.setVelocityY(40);
    } else {
      body.setVelocityY(-T.jump);
      AM.sfx('jump');
      scene.fx.dust(p.x, p.y, 4);
    }
    p.jumpBuffer = 0;
    p.coyote = 0;
  }
  if (!c.state.jump && body.velocity.y < -120) body.setVelocityY(body.velocity.y * 0.55);
  p.dropTimer -= ms;

  if (onGround && !p.wasOnGround && p.lastAirVy > 200) {
    AM.sfx('land');
    scene.fx.dust(p.x, p.y, 5);
  }
  p.lastAirVy = body.velocity.y;
  p.wasOnGround = onGround;

  // weapon switching
  var run = p.run;
  if (c.pressed.w1) AM.selectWeapon(scene, p, 'pistol');
  if (c.pressed.w2) AM.selectWeapon(scene, p, 'shotgun');
  if (c.pressed.w3) AM.selectWeapon(scene, p, 'rifle');
  if (c.pressed.swap) {
    var i = AM.WEAPON_ORDER.indexOf(run.current);
    for (var n = 1; n <= 3; n++) {
      var w = AM.WEAPON_ORDER[(i + n) % 3];
      if (run.owned[w] && run.ammo[w] > 0) { AM.selectWeapon(scene, p, w); break; }
    }
  }

  // shooting
  p.fireCd -= ms;
  if (c.state.fire && p.fireCd <= 0 && p.hurtTimer <= 0) scene.fire(p);
  if (c.pressed.nade) scene.throwGrenade(p);

  // timers & animation
  p.invuln -= ms;
  p.hurtTimer -= ms;
  p.setAlpha(p.invuln > 0 && Math.floor(p.invuln / 70) % 2 ? 0.35 : 1);
  p.setFlipX(p.facing < 0);

  var anim;
  if (p.hurtTimer > 0) anim = null, p.anims.stop(), p.setFrame(10);
  else if (!onGround) anim = null, p.anims.stop(), p.setFrame(body.velocity.y < 0 ? 8 : 9);
  else if (Math.abs(body.velocity.x) > 12) anim = 'p_run';
  else anim = 'p_idle';
  if (anim && p.anims.getName() !== anim) p.play(anim);
  p.anims.timeScale = anim === 'p_run' ? Math.max(0.5, Math.abs(body.velocity.x) / T.speed) : 1;

  // gun follows the hand
  var fr = +p.frame.name || 0;
  var hand = AM.PLAYER_HAND[fr] || AM.PLAYER_HAND[0];
  var recoil = Math.max(0, p.fireCd - AM.WEAPONS[run.current].rate + 60) / 60;
  p.gun.setPosition(Math.round(p.x + p.facing * (hand.x - recoil * 2)), Math.round(p.y + hand.y));
  p.gun.setFlipX(p.facing < 0).setOrigin(p.facing < 0 ? 0.85 : 0.15, 0.5);
  p.gun.setVisible(p.hurtTimer <= 0);
  p.gun.setAlpha(p.alpha);
};

AM.selectWeapon = function (scene, p, w) {
  var run = p.run;
  if (!run.owned[w] || run.current === w) return;
  if (run.ammo[w] <= 0) { AM.sfx('empty'); return; }
  run.current = w;
  p.gun.setTexture(AM.WEAPONS[w].key);
  p.fireCd = Math.max(p.fireCd, 120);
  AM.sfx('tick');
};

/* ---------------- enemies ---------------- */
AM.ENEMY_TYPES = {
  walker:  { hp: 3,  speed: 20, chase: 36,  sense: 150, dmg: 1, coins: 2, score: 10, body: [8, 18, 4, 5],  frames: 4, fps: 5 },
  runner:  { hp: 2,  speed: 38, chase: 100, sense: 190, dmg: 1, coins: 3, score: 15, body: [8, 18, 4, 5],  frames: 4, fps: 12 },
  spitter: { hp: 4,  speed: 16, chase: 26,  sense: 210, dmg: 1, coins: 4, score: 20, body: [10, 17, 3, 6], frames: 4, fps: 5, ranged: true },
  brute:   { hp: 16, speed: 18, chase: 30,  sense: 170, dmg: 2, coins: 10, score: 50, body: [14, 25, 5, 6], frames: 4, fps: 4, charger: true },
};

AM.Enemy = function (scene, type, x, y) {
  var cfg = AM.ENEMY_TYPES[type];
  var e = scene.enemies.create(x, y, type, 0);
  e.setOrigin(0.5, 1);
  e.body.setSize(cfg.body[0], cfg.body[1]).setOffset(cfg.body[2], cfg.body[3]);
  e.type = type;
  e.cfg = cfg;
  e.hp = cfg.hp;
  e.dir = Math.random() < 0.5 ? -1 : 1;
  e.state = 'patrol';
  e.timer = 0;
  e.attackCd = 1000 + Math.random() * 1000;
  e.groanCd = 2000 + Math.random() * 4000;
  e.flash = 0;
  e.awake = false;
  e.setDepth(8);
  e.body.enable = false;
  e.setVisible(false);
  e.play(type + '_walk');
  e.anims.setProgress(Math.random());
  return e;
};

AM.updateEnemy = function (scene, e, p, dt) {
  var cfg = e.cfg, body = e.body, ms = dt * 1000;
  var dx = p.x - e.x, dy = p.y - e.y;
  var adx = Math.abs(dx);
  var onGround = body.blocked.down;
  e.timer -= ms;
  e.attackCd -= ms;

  if (e.flash > 0) { e.flash -= ms; if (e.flash <= 0) e.clearTint(); }

  var sensed = !p.dead && adx < cfg.sense && Math.abs(dy) < 56;
  if (sensed && e.state === 'patrol') e.state = 'chase';
  if (!sensed && e.state === 'chase' && adx > cfg.sense * 1.4) e.state = 'patrol';

  // occasional groan when close to the player
  e.groanCd -= ms;
  if (e.groanCd <= 0 && adx < 220) { AM.sfx('groan'); e.groanCd = 4000 + Math.random() * 5000; }

  var speed = cfg.speed;
  if (e.state === 'chase') {
    e.dir = dx < 0 ? -1 : 1;
    speed = cfg.chase;
    if (cfg.ranged) {
      // keep distance and lob acid
      if (adx < 80) { e.dir = -e.dir; speed = cfg.chase; }
      else if (adx < 150) speed = 0;
      if (e.attackCd <= 0 && adx < 200) {
        e.attackCd = 2200 + Math.random() * 800;
        e.state = 'spit';
        e.timer = 380;
        e.anims.stop();
        e.setFrame(4);
        e.setFlipX(dx < 0);
      }
    }
    if (cfg.charger && e.attackCd <= 0 && adx < 130 && Math.abs(dy) < 20) {
      e.state = 'windup';
      e.timer = 550;
      e.attackCd = 3000;
    }
  }

  if (e.state === 'spit') {
    body.setVelocityX(0);
    if (e.timer <= 0) {
      scene.spitAcid(e.x + (dx < 0 ? -6 : 6), e.y - 16, p.x, p.y - 10);
      e.state = 'chase';
      e.play(e.type + '_walk');
    }
    return;
  }
  if (e.state === 'windup') {
    body.setVelocityX(0);
    e.x += Math.sin(e.timer * 0.12) * 0.4; // shudder before charging
    if (e.timer <= 0) { e.state = 'charge'; e.timer = 900; e.dir = dx < 0 ? -1 : 1; AM.sfx('groan'); }
    return;
  }
  if (e.state === 'charge') {
    speed = 150;
    if (e.timer <= 0 || body.blocked.left || body.blocked.right) {
      if (body.blocked.left || body.blocked.right) { scene.cameras.main.shake(120, 0.004); AM.sfx('stomp'); }
      e.state = 'chase';
    }
  }

  // don't walk off ledges or into walls (unless chasing a player below)
  if (onGround && speed > 0) {
    var ahead = e.x + e.dir * (body.width / 2 + 3);
    var below = scene.solidAt(ahead, e.y + 4);
    var wall = (e.dir < 0 && body.blocked.left) || (e.dir > 0 && body.blocked.right);
    if (wall || (!below && !(e.state === 'chase' && dy > 20))) {
      if (e.state === 'patrol' || e.state === 'charge') e.dir = -e.dir;
      else speed = 0;
      if (e.state === 'charge') e.state = 'chase';
    }
  }
  if (e.state === 'patrol' && e.timer <= 0) {
    e.timer = 1500 + Math.random() * 2500;
    if (Math.random() < 0.3) e.dir = -e.dir;
  }

  if (e.hitKnock > 0) { e.hitKnock -= ms; return; }
  body.setVelocityX(e.dir * speed);
  e.setFlipX(e.dir < 0);
  if (speed === 0) e.anims.pause(); else if (e.anims.isPaused) e.anims.resume();
  if (e.anims.isPlaying || e.anims.isPaused) e.anims.timeScale = e.state === 'charge' ? 3 : e.state === 'chase' ? 1.4 : 1;
};

/* ---------------- boss: Patient Zero ---------------- */
AM.BOSS_HP = 160;

AM.Boss = function (scene, x, y) {
  var b = scene.enemies.create(x, y, 'boss', 0);
  b.setOrigin(0.5, 1);
  b.body.setSize(26, 40).setOffset(11, 7);
  b.type = 'boss';
  b.isBoss = true;
  b.cfg = { dmg: 2, coins: 40, score: 1000 };
  b.hp = AM.BOSS_HP;
  b.dir = -1;
  b.state = 'dormant';
  b.timer = 0;
  b.attackCd = 1500;
  b.flash = 0;
  b.awake = false;
  b.setDepth(9);
  b.body.enable = false;
  b.setVisible(false);
  return b;
};

AM.updateBoss = function (scene, b, p, dt) {
  var body = b.body, ms = dt * 1000;
  var dx = p.x - b.x;
  var hpFrac = b.hp / AM.BOSS_HP;
  var enraged = hpFrac < 0.35;
  b.timer -= ms;
  if (b.flash > 0) { b.flash -= ms; if (b.flash <= 0) { if (enraged) b.setTint(0xff9a9a); else b.clearTint(); } }

  switch (b.state) {
    case 'dormant':
      return;
    case 'intro':
      body.setVelocityX(0);
      if (b.timer <= 0) { b.state = 'walk'; b.play('boss_walk'); }
      return;
    case 'walk':
      b.dir = dx < 0 ? -1 : 1;
      body.setVelocityX(b.dir * (enraged ? 46 : 32));
      b.setFlipX(b.dir < 0);
      b.attackCd -= ms * (enraged ? 1.6 : 1);
      if (b.attackCd <= 0) {
        var r = Math.random();
        var summon = hpFrac < 0.7 && scene.enemies.countActive() < 6;
        if (summon && r < 0.25) b.state = 'summon';
        else if (r < 0.6) b.state = 'leapPrep';
        else b.state = 'spitPrep';
        b.timer = 500;
        b.anims.stop();
        b.setFrame(4);
        body.setVelocityX(0);
        AM.sfx('roar');
        b.attackCd = enraged ? 1500 : 2400;
      }
      return;
    case 'leapPrep':
      if (b.timer <= 0) {
        var dist = Phaser.Math.Clamp(dx, -200, 200);
        body.setVelocity(dist * 1.35, -330);
        b.state = 'leap';
        b.timer = 300;
        b.setFrame(5);
      }
      return;
    case 'leap':
      if (b.timer <= 0 && body.blocked.down) {
        body.setVelocityX(0);
        scene.cameras.main.shake(260, 0.012);
        AM.sfx('stomp');
        scene.fx.dust(b.x, b.y, 14);
        scene.shockwave(b.x - 14, b.y, -1);
        scene.shockwave(b.x + 14, b.y, 1);
        b.state = 'recover';
        b.timer = enraged ? 400 : 800;
      }
      return;
    case 'spitPrep':
      if (b.timer <= 0) {
        var n = enraged ? 5 : 3;
        for (var i = 0; i < n; i++) {
          var tx = p.x + (i - (n - 1) / 2) * 34;
          scene.spitAcid(b.x + (dx < 0 ? -16 : 16), b.y - 34, tx, p.y - 8, 1.1);
        }
        b.state = 'recover';
        b.timer = 600;
      }
      return;
    case 'summon':
      if (b.timer <= 0) {
        var cam = scene.cameras.main;
        scene.spawnEnemy('walker', cam.scrollX + 30, 80, true);
        scene.spawnEnemy(enraged ? 'runner' : 'walker', cam.scrollX + cam.width - 30, 80, true);
        b.state = 'recover';
        b.timer = 500;
      }
      return;
    case 'recover':
      if (b.timer <= 0) { b.state = 'walk'; b.play('boss_walk'); }
      return;
  }
};
