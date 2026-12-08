/* Ending: evacuation + final stats. */
var AM = window.AM || (window.AM = {});

AM.EndScene = class extends Phaser.Scene {
  constructor() { super('End'); }

  init(data) { this.run = data.run; }

  create() {
    var W = AM.W, H = AM.H, C = AM.COLORS, self = this, run = this.run;
    var record = run.score > (AM.save.best || 0);
    if (record) AM.save.best = run.score;
    AM.save.cleared = true;
    AM.save.checkpoint = null; // campaign finished — next start is fresh
    AM.persist();

    this.add.image(0, 0, 'sky_roof').setOrigin(0);
    this.add.tileSprite(0, 0, W, H, 'far_roof').setOrigin(0);

    // helicopter flying off into the dawn
    var heli = this.add.graphics();
    heli.fillStyle(0x14070c);
    heli.fillRect(-14, -4, 26, 9).fillRect(10, -2, 18, 3).fillRect(26, -6, 3, 7).fillRect(-6, 5, 14, 1).fillRect(-18, -8, 40, 1).fillRect(-1, -8, 2, 4);
    heli.setPosition(140, 150);
    this.tweens.add({ targets: heli, x: W + 60, y: 40, duration: 9000, ease: 'Sine.in' });

    this.add.rectangle(0, 0, W, H, 0x0d0b14, 0.55).setOrigin(0);
    this.add.text(W / 2, 40, 'YOU SURVIVED', AM.text(24, C.text, { fontStyle: 'bold' })).setOrigin(0.5).setShadow(2, 2, '#5a1e24', 0, false, true);
    this.add.text(W / 2, 62, 'The chopper lifts off as the sun rises over a silent city.', AM.text(8, C.dim)).setOrigin(0.5);

    var stats = [
      ['SCORE', run.score.toLocaleString() + (record ? '  NEW BEST' : '')],
      ['ZOMBIES PUT DOWN', String(run.kills)],
      ['COINS LEFT', String(run.coins)],
      ['DEATHS', String(run.deaths || 0)],
      ['TOTAL TIME', AM.fmtTime(run.time)],
    ];
    stats.forEach(function (s, i) {
      self.add.text(140, 92 + i * 16, s[0], AM.text(8, C.dim));
      self.add.text(340, 92 + i * 16, s[1], AM.text(8, i === 0 ? C.accent : C.text)).setOrigin(1, 0);
    });

    var again = AM.button(this, W / 2, 196, 'PLAY AGAIN', function () { self.go('again'); });
    var menu = AM.button(this, W / 2, 220, 'MAIN MENU', function () { self.go('menu'); });
    this.menu = new AM.Menu(this, [again, menu]);

    AM.playMusic('menu');
    AM.sfx('door');
    this.cameras.main.fadeIn(800, 13, 11, 20);
  }

  go(where) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(350, 13, 11, 20);
    this.cameras.main.once('camerafadeoutcomplete', function () {
      if (where === 'again') {
        var run = AM.newRun();
        AM.checkpoint(run);
        this.scene.start('Game', { run: run });
      } else this.scene.start('Menu');
    }, this);
  }
};
