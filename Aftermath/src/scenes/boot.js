/* Boot: generate all art, register animations, then go to the menu. */
var AM = window.AM || (window.AM = {});

AM.BootScene = class extends Phaser.Scene {
  constructor() { super('Boot'); }

  create() {
    AM.buildTextures(this);

    var a = this.anims;
    a.create({ key: 'p_idle', frames: a.generateFrameNumbers('player', { frames: [0, 1] }), frameRate: 2, repeat: -1 });
    a.create({ key: 'p_run', frames: a.generateFrameNumbers('player', { start: 2, end: 7 }), frameRate: 14, repeat: -1 });
    ['walker', 'runner', 'spitter', 'brute'].forEach(function (k) {
      var cfg = AM.ENEMY_TYPES[k];
      a.create({ key: k + '_walk', frames: a.generateFrameNumbers(k, { start: 0, end: cfg.frames - 1 }), frameRate: cfg.fps, repeat: -1 });
    });
    a.create({ key: 'boss_walk', frames: a.generateFrameNumbers('boss', { start: 0, end: 3 }), frameRate: 5, repeat: -1 });
    a.create({ key: 'coin_spin', frames: a.generateFrameNumbers('coin', { start: 0, end: 3 }), frameRate: 8, repeat: -1 });

    var loading = document.getElementById('loading');
    if (loading) loading.remove();

    // Unlock WebAudio on the first user gesture (browser autoplay policy).
    var unlock = function () {
      AM.unlockAudio();
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('pointerdown', unlock);
    };
    window.addEventListener('keydown', unlock);
    window.addEventListener('pointerdown', unlock);

    this.scene.start('Menu');
  }
};
