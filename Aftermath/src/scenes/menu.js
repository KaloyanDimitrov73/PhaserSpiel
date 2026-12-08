/* Title screen with new game / continue / controls / settings. */
var AM = window.AM || (window.AM = {});

AM.MenuScene = class extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    var W = AM.W, H = AM.H, C = AM.COLORS, self = this;
    this.add.image(0, 0, 'title_bg').setOrigin(0);

    // drifting embers for atmosphere (single low-count emitter)
    this.add.particles(0, 0, 'px1', {
      x: { min: 0, max: W }, y: H + 4, lifespan: 6000, speedY: { min: -30, max: -12 }, speedX: { min: -6, max: 6 },
      alpha: { start: 0.9, end: 0 }, tint: [0xe8a547, 0xd8463a, 0xffd36a], frequency: 220, quantity: 1,
    });

    // shambling silhouettes on the horizon
    var zs = this.add.group();
    for (var i = 0; i < 4; i++) {
      var z = this.add.sprite(-20 - i * 70, 229, i % 3 === 2 ? 'runner' : 'walker', 0).setOrigin(0.5, 1).setTint(0x14070c);
      z.play(z.texture.key + '_walk');
      z.speed = 8 + Math.random() * 6;
      zs.add(z);
    }
    this.zombies = zs;

    var title = this.add.text(W / 2, 46, 'AFTERMATH', AM.text(32, C.text, { fontStyle: 'bold' })).setOrigin(0.5);
    title.setShadow(2, 2, '#5a1e24', 0, false, true);
    this.add.text(W / 2, 72, 'A ZOMBIE APOCALYPSE PLATFORMER', AM.text(8, C.dim)).setOrigin(0.5);
    this.tweens.add({ targets: title, alpha: 0.85, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    var cp = AM.save.checkpoint;
    var buttons = [];
    if (cp) {
      var lv = AM.LEVELS[cp.level];
      buttons.push(AM.button(this, W / 2, 112, 'CONTINUE  ·  ' + lv.day.toUpperCase(), function () { self.startRun(AM.cloneRun(cp), false); }));
    }
    buttons.push(AM.button(this, W / 2, cp ? 136 : 118, 'NEW GAME', function () { self.startRun(AM.newRun(), true); }));
    buttons.push(AM.button(this, W / 2, cp ? 160 : 142, 'CONTROLS', function () { self.showControls(); }));
    this.soundBtn = AM.button(this, W / 2, cp ? 184 : 166, '', function () { self.toggleSound(); });
    buttons.push(this.soundBtn);
    this.updateSoundLabel();
    this.menu = new AM.Menu(this, buttons);

    if (AM.save.best) {
      this.add.text(W / 2, 212, 'BEST SCORE  ' + AM.save.best.toLocaleString() + (AM.save.cleared ? '  ·  SURVIVED' : ''), AM.text(8, C.accent)).setOrigin(0.5);
    }
    this.add.text(W - 6, H - 6, 'v1.0', AM.text(8, '#4a4060')).setOrigin(1, 1);
    this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.6);

    this.controlsLayer = null;
    AM.playMusic('menu');
    this.cameras.main.fadeIn(400, 13, 11, 20);
  }

  updateSoundLabel() {
    var label = AM.save.muted ? 'SOUND: OFF' : AM.save.music ? 'SOUND: ON' : 'SOUND: SFX ONLY';
    this.soundBtn.label.setText(label);
  }

  toggleSound() {
    // cycle: on -> sfx only -> off -> on
    if (AM.save.muted) { AM.setMuted(false); AM.setMusic(true); }
    else if (AM.save.music) { AM.setMusic(false); }
    else { AM.setMuted(true); }
    this.updateSoundLabel();
  }

  showControls() {
    if (this.controlsLayer) return;
    var W = AM.W, H = AM.H, C = AM.COLORS, self = this;
    var layer = this.add.container(0, 0).setDepth(50);
    layer.add(this.add.rectangle(0, 0, W, H, 0x0d0b14, 0.92).setOrigin(0).setInteractive());
    layer.add(this.add.text(W / 2, 30, 'CONTROLS', AM.text(16, C.text, { fontStyle: 'bold' })).setOrigin(0.5));
    var rows = [
      ['MOVE', 'A D  /  ARROWS'],
      ['JUMP', 'W  /  UP  /  SPACE  /  Z'],
      ['DROP THROUGH', 'DOWN + JUMP'],
      ['SHOOT', 'X  /  J  /  LEFT CLICK'],
      ['GRENADE', 'C  /  K  /  RIGHT CLICK'],
      ['SWITCH WEAPON', 'Q  /  1 2 3  /  WHEEL'],
      ['PAUSE', 'ESC  /  P'],
      ['GAMEPAD', 'A JUMP  X SHOOT  B GRENADE  Y SWAP'],
    ];
    rows.forEach(function (r, i) {
      layer.add(self.add.text(110, 62 + i * 18, r[0], AM.text(8, C.dim)));
      layer.add(self.add.text(220, 62 + i * 18, r[1], AM.text(8, C.text)));
    });
    layer.add(this.add.text(W / 2, H - 28, 'PRESS ANY KEY OR CLICK TO CLOSE', AM.text(8, C.accent)).setOrigin(0.5));
    this.controlsLayer = layer;
    this.menu.locked = true;
    var close = function () {
      layer.destroy();
      self.controlsLayer = null;
      self.menu.locked = false;
      self.input.keyboard.off('keydown', close);
    };
    this.time.delayedCall(150, function () {
      self.input.keyboard.once('keydown', close);
      layer.list[0].once('pointerup', close);
    });
  }

  startRun(run, fresh) {
    if (this.starting || this.controlsLayer) return;
    this.starting = true;
    AM.unlockAudio();
    if (fresh) AM.checkpoint(run);
    this.cameras.main.fadeOut(350, 13, 11, 20);
    this.cameras.main.once('camerafadeoutcomplete', function () {
      this.scene.start('Game', { run: run });
    }, this);
  }

  update(time, delta) {
    var dt = delta / 1000;
    this.zombies.getChildren().forEach(function (z) {
      z.x += z.speed * dt;
      if (z.x > AM.W + 20) z.x = -20 - Math.random() * 120;
    });
  }
};
