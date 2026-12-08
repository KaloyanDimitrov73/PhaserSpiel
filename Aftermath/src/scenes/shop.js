/* Safehouse between areas: spend coins on weapons and upgrades. */
var AM = window.AM || (window.AM = {});

AM.SHOP_ITEMS = [
  {
    id: 'shotgun', name: 'SHOTGUN', price: 60, icon: 'gun_shotgun',
    desc: 'Six pellets per blast. Devastating up close, useless at range. Comes with 24 shells.',
    can: function (r) { return !r.owned.shotgun; }, status: function (r) { return r.owned.shotgun ? 'OWNED' : null; },
    buy: function (r) { r.owned.shotgun = true; r.ammo.shotgun = 24; r.current = 'shotgun'; },
  },
  {
    id: 'rifle', name: 'AK-47', price: 140, icon: 'gun_rifle',
    desc: 'Fully automatic. Hold fire to shred anything in a straight line. Comes with 120 rounds.',
    can: function (r) { return !r.owned.rifle; }, status: function (r) { return r.owned.rifle ? 'OWNED' : null; },
    buy: function (r) { r.owned.rifle = true; r.ammo.rifle = 120; r.current = 'rifle'; },
  },
  {
    id: 'ammo', name: 'AMMO CRATE', price: 25, icon: 'ammo',
    desc: '+12 shotgun shells and +60 rifle rounds for every gun you own.',
    can: function (r) {
      return (r.owned.shotgun && r.ammo.shotgun < AM.WEAPONS.shotgun.ammoMax) || (r.owned.rifle && r.ammo.rifle < AM.WEAPONS.rifle.ammoMax);
    },
    status: function (r) { return !r.owned.shotgun && !r.owned.rifle ? 'NEEDS A GUN' : null; },
    buy: function (r) {
      if (r.owned.shotgun) r.ammo.shotgun = Math.min(AM.WEAPONS.shotgun.ammoMax, r.ammo.shotgun + 12);
      if (r.owned.rifle) r.ammo.rifle = Math.min(AM.WEAPONS.rifle.ammoMax, r.ammo.rifle + 60);
    },
  },
  {
    id: 'nades', name: 'GRENADES ×2', price: 30, icon: 'nade_pickup',
    desc: 'Bounce, tick, boom. Clears a crowd or softens up a brute. Carry up to 9.',
    can: function (r) { return r.grenades < 9; }, status: function (r) { return r.grenades >= 9 ? 'FULL' : null; },
    buy: function (r) { r.grenades = Math.min(9, r.grenades + 2); },
  },
  {
    id: 'hp', name: 'BODY ARMOUR', price: 50, icon: 'heart',
    desc: '+1 maximum health. Stacks up to 8 hearts.',
    can: function (r) { return r.maxHp < 8; }, status: function (r) { return r.maxHp >= 8 ? 'MAXED' : null; },
    buy: function (r) { r.maxHp++; r.hp = r.maxHp; },
  },
  {
    id: 'dmg', name: 'HOLLOW POINTS', price: 90, icon: 'bullet',
    desc: '+50% damage for every weapon and grenade. Two levels.',
    can: function (r) { return r.dmgLvl < 2; }, status: function (r) { return r.dmgLvl >= 2 ? 'MAXED' : null; },
    buy: function (r) { r.dmgLvl++; },
  },
];

AM.ShopScene = class extends Phaser.Scene {
  constructor() { super('Shop'); }

  init(data) { this.run = data.run; }

  create() {
    var W = AM.W, H = AM.H, C = AM.COLORS, self = this, run = this.run;
    this.add.rectangle(0, 0, W, H, 0x120f1b).setOrigin(0);
    // safehouse wall
    var g = this.add.graphics();
    for (var y = 0; y < H; y += 12) {
      g.fillStyle(0x1a1626).fillRect(0, y + 11, W, 1);
      for (var x = (y / 12) % 2 ? 0 : 12; x < W; x += 24) g.fillRect(x, y, 1, 11);
    }
    g.fillStyle(0x0d0b14, 0.7).fillRect(0, 0, W, 34);

    var next = AM.LEVELS[run.level];
    this.add.text(16, 6, 'SAFEHOUSE', AM.text(16, C.text, { fontStyle: 'bold' }));
    this.add.text(150, 11, 'NEXT: ' + next.day.toUpperCase() + ' — ' + next.title.toUpperCase(), AM.text(8, C.dim));
    this.coinIcon = this.add.sprite(W - 70, 16, 'coin', 0).play('coin_spin');
    this.coinText = this.add.text(W - 62, 11, '', AM.text(8, C.accent));

    // item list
    this.rows = AM.SHOP_ITEMS.map(function (it, i) {
      var b = AM.button(self, 104, 54 + i * 24, '', function () { self.buy(it, b); }, { width: 176, height: 20 });
      b.label.setOrigin(0, 0.5).setX(-64);
      var icon = self.add.image(-76, 0, it.icon).setOrigin(0.5);
      var price = self.add.text(82, 0, '', AM.text(8, C.accent)).setOrigin(1, 0.5);
      b.add([icon, price]);
      b.item = it;
      b.price = price;
      return b;
    });
    var go = AM.button(this, 104, 54 + AM.SHOP_ITEMS.length * 24 + 8, 'CONTINUE  ▶', function () { self.leave(); }, { width: 176, height: 20 });
    this.rows.push(go);

    // detail panel
    var px = 206, pw = W - px - 14;
    this.add.rectangle(px, 44, pw, 176, 0x0d0b14, 0.75).setOrigin(0).setStrokeStyle(1, 0x2e2740);
    this.detailIcon = this.add.image(px + pw / 2, 74, 'gun_pistol').setScale(3);
    this.detailName = this.add.text(px + pw / 2, 100, '', AM.text(8, C.text, { fontStyle: 'bold' })).setOrigin(0.5, 0);
    this.detailDesc = this.add.text(px + 12, 118, '', AM.text(8, C.dim, { wordWrap: { width: pw - 24 }, lineSpacing: 4 }));
    this.statsText = this.add.text(px + 12, 196, '', AM.text(8, C.text, { lineSpacing: 3 }));

    this.menu = new AM.Menu(this, this.rows);
    this.menu.onFocus = function (i) { self.describe(i); };
    this.refresh();
    this.menu.focus(0);
    this.add.text(W / 2, H - 10, '↑↓ SELECT   ENTER BUY   ·   COINS CARRY OVER', AM.text(8, '#5a5070')).setOrigin(0.5);

    AM.playMusic('menu');
    this.cameras.main.fadeIn(400, 13, 11, 20);
  }

  refresh() {
    var run = this.run;
    this.coinText.setText(String(run.coins));
    this.rows.forEach(function (b) {
      if (!b.item) return;
      var it = b.item, st = it.status(run);
      b.label.setText(it.name);
      b.price.setText(st || String(it.price));
      b.price.setColor(st ? AM.COLORS.dim : run.coins >= it.price ? AM.COLORS.accent : AM.COLORS.danger);
      b.enabled = true;
      b.setFocus(b === this.rows[this.menu ? this.menu.index : 0]);
    }, this);
    var w = [];
    if (run.owned.shotgun) w.push('SHELLS ' + run.ammo.shotgun);
    if (run.owned.rifle) w.push('ROUNDS ' + run.ammo.rifle);
    this.statsText.setText('HP ' + run.maxHp + '   NADES ' + run.grenades + '   DMG ×' + AM.damageMult(run) + (w.length ? '\n' + w.join('   ') : ''));
  }

  describe(i) {
    var b = this.rows[i];
    if (!b.item) {
      this.detailIcon.setTexture('door', 1).setScale(2);
      this.detailName.setText('MOVE OUT');
      this.detailDesc.setText(AM.LEVELS[this.run.level].intro);
      return;
    }
    var it = b.item;
    this.detailIcon.setTexture(it.icon, 0).setScale(it.icon.indexOf('gun') === 0 ? 3 : 2);
    this.detailName.setText(it.name + '  ·  ' + it.price);
    this.detailDesc.setText(it.desc);
  }

  buy(it, b) {
    var run = this.run;
    if (run.coins < it.price || !it.can(run)) {
      AM.sfx('deny');
      this.tweens.add({ targets: b, x: b.x + 3, duration: 40, yoyo: true, repeat: 2 });
      return;
    }
    run.coins -= it.price;
    it.buy(run);
    AM.sfx('buy');
    AM.checkpoint(run);
    this.refresh();
  }

  leave() {
    if (this.leaving) return;
    this.leaving = true;
    AM.checkpoint(this.run);
    this.cameras.main.fadeOut(350, 13, 11, 20);
    this.cameras.main.once('camerafadeoutcomplete', function () {
      this.scene.start('Game', { run: this.run });
    }, this);
  }
};
