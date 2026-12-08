/* Procedural pixel art. Everything is painted once into canvases at boot and
 * registered as Phaser textures — no image downloads, one consistent style. */
var AM = window.AM || (window.AM = {});

(function () {
  var OUTLINE = [20, 16, 28]; // #14101c

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    // Generated once and read back for outlines — keep it on the CPU.
    c.getContext('2d', { willReadFrequently: true });
    return c;
  }
  function R(ctx, x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function P(ctx, x, y, col) { R(ctx, x, y, 1, 1, col); }
  function line(ctx, x0, y0, x1, y1, w, col) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      R(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w, w, col);
    }
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt))); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }

  /* 1px dark outline around every opaque region — the main thing that makes
   * small sprites read clearly against busy backgrounds. */
  function outline(canvas) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var img = ctx.getImageData(0, 0, w, h);
    var d = img.data;
    var src = new Uint8Array(w * h);
    for (var i = 0; i < w * h; i++) src[i] = d[i * 4 + 3] > 0 ? 1 : 0;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var p = y * w + x;
        if (src[p]) continue;
        if ((x > 0 && src[p - 1]) || (x < w - 1 && src[p + 1]) || (y > 0 && src[p - w]) || (y < h - 1 && src[p + w])) {
          d[p * 4] = OUTLINE[0]; d[p * 4 + 1] = OUTLINE[1]; d[p * 4 + 2] = OUTLINE[2]; d[p * 4 + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function addSheet(scene, key, canvas, fw, fh) {
    var tex = scene.textures.addCanvas(key, canvas);
    var cols = Math.floor(canvas.width / fw);
    var rows = Math.floor(canvas.height / fh);
    var n = 0;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) tex.add(n++, 0, c * fw, r * fh, fw, fh);
    return tex;
  }

  /* ---------------- humanoid figure generator ---------------- */
  /* spec: frame size, body proportions and palette.
   * pose: bob, lean, legs {dx, lift}, arm targets relative to the shoulder. */
  function figure(ctx, ox, oy, s, pose) {
    var b = pose.bob || 0;
    var footY = oy + s.fh - 2;
    var legTop = footY - s.legLen;
    var torsoX = ox + Math.floor(s.fw / 2) - Math.floor(s.torsoW / 2) + (s.shift || 0);
    var torsoTop = legTop - s.torsoH + b;
    var headX = torsoX + s.torsoW - s.headW + 1 + (pose.lean || 0) + (s.headFwd || 0);
    var headTop = torsoTop - s.headH + (s.hunch || 0);
    var lw = s.legW || 2, aw = s.armW || 2;
    var shX = torsoX + Math.floor(s.torsoW / 2), shY = torsoTop + 1;
    var g = { ox: ox, oy: oy, b: b, footY: footY, legTop: legTop, torsoX: torsoX, torsoTop: torsoTop,
      headX: headX, headTop: headTop, shX: shX, shY: shY, pose: pose, s: s };

    function leg(hx, L, col, boot) {
      var fx = hx + L.dx, fy = footY - (L.lift || 0);
      line(ctx, hx, legTop, fx, fy - 1, lw, col);
      R(ctx, fx, fy - 1, lw, 1, boot);
      R(ctx, fx, fy, lw + 1, 1, boot);
    }
    function arm(A, col, hand) {
      if (!A) return;
      var hx = shX + A[0], hy = shY + A[1] + b;
      line(ctx, shX, shY, hx, hy, aw, col);
      R(ctx, hx + (aw > 1 ? 1 : 0), hy, aw > 2 ? 2 : 1, aw > 2 ? 2 : 1, hand);
    }

    // back limbs (darker)
    arm(pose.armB, shade(s.sleeve || s.shirt, -0.35), shade(s.skin, -0.3));
    leg(torsoX + (s.backHip || 0), pose.back, shade(s.pants, -0.3), shade(s.boots, -0.25));
    // torso
    R(ctx, torsoX, torsoTop, s.torsoW, s.torsoH, s.shirt);
    R(ctx, torsoX, torsoTop, 1, s.torsoH, shade(s.shirt, -0.25));
    R(ctx, torsoX + s.torsoW - 1, torsoTop, 1, s.torsoH - 1, shade(s.shirt, 0.15));
    if (s.belt) R(ctx, torsoX, legTop - 1 + b, s.torsoW, 1, s.belt);
    // head
    R(ctx, headX, headTop, s.headW, s.headH, s.skin);
    R(ctx, headX, headTop + s.headH - 1, s.headW, 1, shade(s.skin, -0.2));
    // front leg
    leg(torsoX + s.torsoW - lw + (s.frontHip || 0), pose.front, s.pants, s.boots);
    if (s.detail) s.detail(ctx, g);
    // front arm last so it overlaps the body
    arm(pose.armF, s.sleeve || s.shirt, s.skin);
    if (s.after) s.after(ctx, g);
    return g;
  }

  // gait helper: i-th of n frames in a walk cycle
  function gait(i, n, amp, lift) {
    var p = (i / n) * Math.PI * 2;
    var f = function (ph) {
      var sn = Math.sin(ph);
      return { dx: Math.round(amp * Math.cos(ph)), lift: sn < 0 ? Math.round(-lift * sn) : 0 };
    };
    return { front: f(p), back: f(p + Math.PI), bob: Math.abs(Math.cos(p)) < 0.6 ? 1 : 0, p: p };
  }

  /* ---------------- characters ---------------- */
  function buildPlayer(scene) {
    var fw = 16, fh = 24, n = 11;
    var c = mk(fw * n, fh), ctx = c.getContext('2d');
    var spec = {
      fw: fw, fh: fh, torsoW: 5, torsoH: 6, headW: 5, headH: 5, legLen: 7,
      skin: '#f0c19c', shirt: '#2f8f83', sleeve: '#2f8f83', pants: '#3b3552', boots: '#5b3b2e', belt: '#2a2338',
      detail: function (ctx, g) {
        var hx = g.headX, ht = g.headTop;
        var hair = '#e07b39', hairD = '#a8522a';
        R(ctx, hx, ht - 1, 5, 2, hair);           // top of head
        R(ctx, hx, ht, 2, 3, hair);               // back of head
        P(ctx, hx + 4, ht + 1, hair);             // fringe
        var sway = g.pose.tail || 0;
        R(ctx, hx - 2, ht + 1 + sway, 2, 2, hairD); // ponytail
        P(ctx, hx - 3, ht + 2 + sway, hairD);
        P(ctx, hx + 3, ht + 2, '#2a2338');        // eye
        // jacket zip + backpack strap
        R(ctx, g.torsoX + 3, g.torsoTop + 1, 1, 4, '#5fc4b5');
        R(ctx, g.torsoX - 1, g.torsoTop + 1, 2, 4, '#6b5a3e');
      },
    };
    var gunArms = { armF: [4, 2], armB: [3, 2] };
    function pose(extra) {
      var p = { armF: gunArms.armF, armB: gunArms.armB };
      for (var k in extra) p[k] = extra[k];
      return p;
    }
    var frames = [
      pose({ bob: 0, front: { dx: 1, lift: 0 }, back: { dx: -1, lift: 0 }, tail: 0 }), // 0 idle
      pose({ bob: 1, front: { dx: 1, lift: 0 }, back: { dx: -1, lift: 0 }, tail: 1 }), // 1 idle
    ];
    for (var i = 0; i < 6; i++) {
      var gt = gait(i, 6, 3, 2);
      frames.push(pose({ bob: gt.bob, front: gt.front, back: gt.back, tail: i % 2 })); // 2..7 run
    }
    frames.push(pose({ bob: 0, front: { dx: 2, lift: 3 }, back: { dx: -2, lift: 1 }, tail: -1 })); // 8 jump
    frames.push(pose({ bob: 0, front: { dx: 1, lift: 1 }, back: { dx: -3, lift: 2 }, tail: 1 }));  // 9 fall
    frames.push({ bob: 1, lean: -1, front: { dx: -1, lift: 0 }, back: { dx: -3, lift: 1 }, armF: [-2, -4], armB: [-3, -3], tail: 1 }); // 10 hurt
    frames.forEach(function (p, i) { figure(ctx, i * fw, 0, spec, p); });
    outline(c);
    addSheet(scene, 'player', c, fw, fh);
    // Hand position (relative to sprite bottom-centre) for attaching the gun.
    AM.PLAYER_HAND = frames.map(function (p) { return { x: 3, y: -12 + (p.bob || 0) }; });
  }

  function zombieDetail(eye, extra) {
    return function (ctx, g) {
      var hx = g.headX, ht = g.headTop, s = g.s;
      var rnd = AM.rng(7 + g.ox);
      // hair patches
      R(ctx, hx, ht, Math.max(2, s.headW - 2), 1, s.hair || '#2b2a1e');
      P(ctx, hx, ht + 1, s.hair || '#2b2a1e');
      // eye(s)
      P(ctx, hx + s.headW - 2, ht + 2, eye);
      if (s.headW > 5) P(ctx, hx + s.headW - 4, ht + 2, eye);
      // mouth
      P(ctx, hx + s.headW - 1, ht + s.headH - 2, g.pose.mouth ? '#14101c' : shade(s.skin, -0.4));
      if (g.pose.mouth) R(ctx, hx + s.headW - 2, ht + s.headH - 2, 2, 2, '#14101c');
      // torn clothes: skin showing through and ragged hem
      for (var i = 0; i < s.torsoW * s.torsoH * 0.12; i++) {
        P(ctx, g.torsoX + 1 + Math.floor(rnd() * (s.torsoW - 1)), g.torsoTop + Math.floor(rnd() * s.torsoH), s.skin);
      }
      for (var j = 0; j < 2; j++) P(ctx, g.torsoX + Math.floor(rnd() * s.torsoW), g.torsoTop + 1 + Math.floor(rnd() * (s.torsoH - 2)), '#7a1e24');
      if (extra) extra(ctx, g, rnd);
    };
  }

  function buildZombie(scene, key, spec, frameFn, count) {
    var c = mk(spec.fw * count, spec.fh), ctx = c.getContext('2d');
    for (var i = 0; i < count; i++) figure(ctx, i * spec.fw, 0, spec, frameFn(i));
    outline(c);
    addSheet(scene, key, c, spec.fw, spec.fh);
  }

  function buildEnemies(scene) {
    // Walker — slow shambler, arms out front.
    buildZombie(scene, 'walker', {
      fw: 16, fh: 24, torsoW: 5, torsoH: 6, headW: 5, headH: 5, legLen: 7, headFwd: 1, hunch: 1,
      skin: '#8fb36a', shirt: '#4a5a8a', pants: '#4b4238', boots: '#2e2a26', hair: '#3a3a2a',
      detail: zombieDetail('#ff4a3a'),
    }, function (i) {
      var gt = gait(i, 4, 2, 1);
      return { bob: gt.bob, front: gt.front, back: gt.back, armF: [5, 1 + (i % 2)], armB: [4, 1 + ((i + 1) % 2)], mouth: i === 1 };
    }, 4);

    // Runner — lean, fast, aggressive forward lean.
    buildZombie(scene, 'runner', {
      fw: 16, fh: 24, torsoW: 4, torsoH: 6, headW: 4, headH: 5, legLen: 8, headFwd: 2, hunch: 1,
      skin: '#a3b878', shirt: '#9a3434', pants: '#2c3040', boots: '#1d1b22', hair: '#1d1b22',
      detail: zombieDetail('#ffe14a'),
    }, function (i) {
      var gt = gait(i, 4, 3, 2);
      var sw = Math.round(3 * Math.cos(gt.p));
      return { bob: gt.bob, lean: 1, front: gt.front, back: gt.back, armF: [-sw + 2, 3], armB: [sw + 2, 3], mouth: true };
    }, 4);

    // Spitter — bloated, lobs acid.
    buildZombie(scene, 'spitter', {
      fw: 16, fh: 24, torsoW: 7, torsoH: 7, headW: 5, headH: 4, legLen: 6, headFwd: 0, hunch: 2,
      skin: '#b8c44a', shirt: '#6b4f7a', pants: '#3d3448', boots: '#2a2430', hair: '#4a3a20',
      detail: zombieDetail('#7bff4a', function (ctx, g) {
        // swollen belly with pustules
        R(ctx, g.torsoX + 2, g.torsoTop + 2, 6, 5, '#b8c44a');
        P(ctx, g.torsoX + 6, g.torsoTop + 3, '#e4f06a');
        P(ctx, g.torsoX + 4, g.torsoTop + 5, '#e4f06a');
        P(ctx, g.torsoX + 7, g.torsoTop + 5, '#7a8a2a');
        if (g.pose.mouth) R(ctx, g.headX + 4, g.headTop + 3, 2, 3, '#7bff4a'); // drool
      }),
    }, function (i) {
      if (i === 4) return { bob: 0, lean: 1, front: { dx: 1, lift: 0 }, back: { dx: -2, lift: 0 }, armF: [2, 4], armB: [1, 4], mouth: true };
      var gt = gait(i, 4, 2, 1);
      return { bob: gt.bob, front: gt.front, back: gt.back, armF: [2, 4], armB: [1, 4] };
    }, 5);

    // Brute — big armoured tank.
    buildZombie(scene, 'brute', {
      fw: 24, fh: 32, torsoW: 10, torsoH: 9, headW: 6, headH: 6, legLen: 9, legW: 3, armW: 3, headFwd: 1, hunch: 3,
      backHip: 1, frontHip: -1,
      skin: '#7d9a7a', shirt: '#55606a', sleeve: '#7d9a7a', pants: '#3f3a34', boots: '#24211f', hair: '#24211f',
      belt: '#2b2620',
      detail: zombieDetail('#ff4a3a', function (ctx, g) {
        // riot vest plates
        R(ctx, g.torsoX + 2, g.torsoTop + 1, 7, 3, '#6b7884');
        R(ctx, g.torsoX + 2, g.torsoTop + 5, 7, 2, '#6b7884');
        P(ctx, g.torsoX + 3, g.torsoTop + 2, '#a7b4bf');
        P(ctx, g.torsoX + 7, g.torsoTop + 2, '#a7b4bf');
      }),
    }, function (i) {
      var gt = gait(i, 4, 3, 1);
      return { bob: gt.bob, front: gt.front, back: gt.back, armF: [4, 9 - (i % 2)], armB: [3, 8 + (i % 2)], mouth: i === 2 };
    }, 4);

    // Boss — "Patient Zero": hulking mutant with bone spines.
    buildZombie(scene, 'boss', {
      fw: 48, fh: 48, torsoW: 18, torsoH: 14, headW: 10, headH: 9, legLen: 13, legW: 5, armW: 5, headFwd: 2, hunch: 5,
      backHip: 2, frontHip: -2,
      skin: '#8a5a8f', shirt: '#6e3f6e', sleeve: '#8a5a8f', pants: '#3a2238', boots: '#22141f', hair: '#3a2238',
      detail: zombieDetail('#ffd23a', function (ctx, g) {
        // ribs
        for (var r = 0; r < 4; r++) R(ctx, g.torsoX + 6, g.torsoTop + 4 + r * 2, 9, 1, '#e8d9c8');
        R(ctx, g.torsoX + 10, g.torsoTop + 3, 1, 9, '#c9b6a2');
        // bone spines along the back
        for (var k = 0; k < 4; k++) {
          var bx = g.torsoX - 1 + k * 3, by = g.torsoTop - 2 - (k % 2);
          R(ctx, bx, by, 2, 3, '#e8d9c8');
          P(ctx, bx, by - 1, '#ffffff');
        }
        // pulsing tumour
        R(ctx, g.torsoX + 1, g.torsoTop + 6, 4, 4, '#c24a6a');
        P(ctx, g.torsoX + 2, g.torsoTop + 7, '#ff8aa8');
        // second eye glow + teeth
        R(ctx, g.headX + 7, g.headTop + 3, 2, 2, '#ffd23a');
        R(ctx, g.headX + 4, g.headTop + 3, 2, 2, '#ffd23a');
        if (g.pose.mouth) {
          R(ctx, g.headX + 5, g.headTop + 6, 5, 3, '#14101c');
          P(ctx, g.headX + 6, g.headTop + 6, '#ffffff');
          P(ctx, g.headX + 8, g.headTop + 6, '#ffffff');
        }
      }),
    }, function (i) {
      if (i === 4) return { bob: 0, lean: -1, front: { dx: 3, lift: 0 }, back: { dx: -3, lift: 0 }, armF: [6, -10], armB: [2, -11], mouth: true }; // roar
      if (i === 5) return { bob: 2, lean: 2, front: { dx: 4, lift: 0 }, back: { dx: -4, lift: 0 }, armF: [12, 14], armB: [10, 14], mouth: true }; // slam
      var gt = gait(i, 4, 4, 2);
      return { bob: gt.bob, front: gt.front, back: gt.back, armF: [7, 13 - (i % 2)], armB: [5, 12 + (i % 2)], mouth: i === 1 };
    }, 6);
  }

  /* ---------------- weapons & projectiles ---------------- */
  function drawSprite(scene, key, w, h, fn, noOutline) {
    var c = mk(w, h), ctx = c.getContext('2d');
    fn(ctx);
    if (!noOutline) outline(c);
    scene.textures.addCanvas(key, c);
  }

  function buildItems(scene) {
    // guns, drawn facing right with the grip at the left
    drawSprite(scene, 'gun_pistol', 10, 7, function (x) {
      R(x, 1, 1, 7, 2, '#7d8899'); R(x, 1, 3, 2, 3, '#3b3552'); P(x, 7, 1, '#b9c3d1'); R(x, 2, 1, 4, 1, '#b9c3d1');
    });
    drawSprite(scene, 'gun_shotgun', 17, 7, function (x) {
      R(x, 1, 3, 4, 3, '#7a4a2a'); R(x, 4, 2, 12, 2, '#59616e'); R(x, 6, 4, 6, 1, '#7a4a2a'); R(x, 4, 2, 11, 1, '#9aa3b1');
    });
    drawSprite(scene, 'gun_rifle', 17, 8, function (x) {
      R(x, 1, 2, 4, 3, '#8a5530'); R(x, 4, 2, 9, 2, '#3e4350'); R(x, 12, 2, 4, 1, '#59616e');
      R(x, 8, 4, 2, 2, '#3e4350'); P(x, 10, 5, '#3e4350'); P(x, 10, 6, '#3e4350'); R(x, 5, 4, 2, 1, '#8a5530'); R(x, 4, 2, 9, 1, '#6b7280');
    });

    drawSprite(scene, 'bullet', 6, 2, function (x) { R(x, 0, 0, 6, 2, '#ffe38a'); R(x, 4, 0, 2, 2, '#ffffff'); }, true);
    drawSprite(scene, 'pellet', 3, 2, function (x) { R(x, 0, 0, 3, 2, '#ffd36a'); }, true);
    drawSprite(scene, 'acid', 6, 6, function (x) { R(x, 1, 1, 4, 4, '#7bff4a'); P(x, 2, 2, '#e4ffb0'); });
    drawSprite(scene, 'grenade', 5, 6, function (x) { R(x, 0, 1, 5, 5, '#5a6b3a'); R(x, 1, 0, 2, 1, '#9aa3b1'); P(x, 1, 2, '#8a9b5a'); });
    drawSprite(scene, 'px', 2, 2, function (x) { R(x, 0, 0, 2, 2, '#ffffff'); }, true);
    drawSprite(scene, 'rain', 1, 6, function (x) { R(x, 0, 0, 1, 6, 'rgba(170,200,235,0.55)'); }, true);
    drawSprite(scene, 'px1', 1, 1, function (x) { R(x, 0, 0, 1, 1, '#ffffff'); }, true);
    drawSprite(scene, 'muzzle', 9, 9, function (x) {
      R(x, 3, 3, 3, 3, '#ffffff'); R(x, 0, 4, 9, 1, '#ffe38a'); R(x, 4, 0, 1, 9, '#ffe38a'); P(x, 2, 2, '#ffb84a'); P(x, 6, 6, '#ffb84a'); P(x, 6, 2, '#ffb84a'); P(x, 2, 6, '#ffb84a');
    }, true);
    drawSprite(scene, 'ring', 32, 32, function (x) {
      x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.beginPath(); x.arc(16, 16, 13, 0, Math.PI * 2); x.stroke();
    }, true);
    drawSprite(scene, 'glow', 32, 32, function (x) {
      var g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    }, true);
    drawSprite(scene, 'shock', 16, 8, function (x) {
      R(x, 0, 5, 16, 3, '#c24a6a'); R(x, 3, 2, 10, 3, '#ff8aa8'); R(x, 6, 0, 4, 2, '#ffd0dc');
    });

    // coin: 4-frame spin
    var cc = mk(32, 8), cx = cc.getContext('2d');
    [6, 4, 2, 4].forEach(function (w, i) {
      var x0 = i * 8 + 4 - w / 2;
      R(cx, x0, 1, w, 6, '#e8c547'); R(cx, x0 + 1, 0, w - 2 > 0 ? w - 2 : 1, 8, '#e8c547');
      R(cx, x0, 1, 1, 6, '#b8892c');
      if (w > 2) P(cx, x0 + w - 2, 2, '#fff3a0');
    });
    outline(cc);
    addSheet(scene, 'coin', cc, 8, 8);

    drawSprite(scene, 'heart', 9, 8, function (x) {
      R(x, 1, 1, 3, 2, '#e04848'); R(x, 5, 1, 3, 2, '#e04848'); R(x, 1, 2, 7, 3, '#e04848'); R(x, 2, 5, 5, 1, '#e04848'); P(x, 4, 6, '#e04848');
      P(x, 2, 2, '#ff9a9a');
    });
    drawSprite(scene, 'heart_empty', 9, 8, function (x) {
      R(x, 1, 1, 3, 2, '#3a2f48'); R(x, 5, 1, 3, 2, '#3a2f48'); R(x, 1, 2, 7, 3, '#3a2f48'); R(x, 2, 5, 5, 1, '#3a2f48'); P(x, 4, 6, '#3a2f48');
    });
    drawSprite(scene, 'medkit', 12, 10, function (x) {
      R(x, 1, 2, 10, 7, '#f2ecf7'); R(x, 4, 0, 4, 2, '#8a8199'); R(x, 5, 3, 2, 5, '#e04848'); R(x, 3, 4, 6, 3, '#e04848'); R(x, 1, 8, 10, 1, '#b9b0c8');
    });
    drawSprite(scene, 'ammo', 12, 9, function (x) {
      R(x, 1, 3, 10, 5, '#5a6b3a'); R(x, 1, 3, 10, 1, '#7a8b4a'); R(x, 3, 5, 6, 2, '#2e3820');
      for (var i = 0; i < 4; i++) R(x, 2 + i * 2, 0, 1, 3, '#e8c547');
    });
    drawSprite(scene, 'nade_pickup', 8, 9, function (x) {
      R(x, 1, 2, 6, 6, '#5a6b3a'); R(x, 2, 0, 3, 2, '#9aa3b1'); P(x, 5, 1, '#9aa3b1'); R(x, 1, 4, 6, 1, '#3d4a26'); P(x, 2, 3, '#8a9b5a');
    });

    // exit door: frame 0 closed, frame 1 open
    var dc = mk(48, 32), dx = dc.getContext('2d');
    for (var f = 0; f < 2; f++) {
      var o = f * 24;
      R(dx, o + 1, 4, 22, 28, '#3b4252');
      R(dx, o + 3, 6, 18, 26, f ? '#0d0b14' : '#5b6475');
      if (f) { R(dx, o + 4, 7, 16, 24, '#1f2a1d'); R(dx, o + 6, 9, 12, 22, '#3c5a2e'); R(dx, o + 9, 12, 6, 19, '#7bd34f'); }
      else { R(dx, o + 3, 18, 18, 1, '#3b4252'); P(dx, o + 18, 19, '#e8c547'); R(dx, o + 5, 8, 14, 1, '#7d8899'); }
      R(dx, o + 6, 0, 12, 4, '#1d3a1a'); R(dx, o + 7, 1, 10, 2, '#7bd34f');
    }
    outline(dc);
    addSheet(scene, 'door', dc, 24, 32);

    // checkpoint flag: frame 0 lowered, 1 raised
    var fc = mk(32, 32), fx = fc.getContext('2d');
    for (var k = 0; k < 2; k++) {
      var ox = k * 16;
      R(fx, ox + 3, 2, 2, 28, '#9aa3b1'); R(fx, ox + 1, 29, 6, 2, '#5b6475');
      if (k) { R(fx, ox + 5, 3, 9, 6, '#7bd34f'); R(fx, ox + 5, 8, 7, 1, '#4c8a3c'); }
      else { R(fx, ox + 5, 20, 7, 6, '#6b6478'); }
    }
    outline(fc);
    addSheet(scene, 'flag', fc, 16, 32);
  }

  /* ---------------- tiles ---------------- */
  /* Tileset layout (16x16 each, 1px extruded borders to avoid seams):
   * 1 top surface, 2 fill, 3 one-way platform, 4 spikes, 5 crate, 6 fill variant.
   * Tilemap indices are 0-based, hence AM.TILES = drawing index - 1. */
  AM.TILES = { TOP: 0, FILL: 1, PLATFORM: 2, SPIKES: 3, CRATE: 4, FILL2: 5 };

  var THEMES = {
    forest: { top: '#4c8a3c', topHi: '#7bb54f', fill: '#5a3d2b', fillD: '#3e2a1e', speck: '#6e4c35', plat: '#7a5232', platHi: '#a0703f', metal: '#c9c2b0' },
    city:   { top: '#5d5d6a', topHi: '#8a8a96', fill: '#6b3b34', fillD: '#4e2a26', speck: '#8a4c42', plat: '#8a5a3a', platHi: '#b07a4f', metal: '#a7b4bf', brick: true },
    lab:    { top: '#7d8899', topHi: '#b9c3d1', fill: '#3b4252', fillD: '#2a303d', speck: '#4c5566', plat: '#5b6475', platHi: '#8a93a3', metal: '#d0d8e4', hazard: true },
    roof:   { top: '#6d6a75', topHi: '#9a97a3', fill: '#4a4752', fillD: '#35323c', speck: '#5d5a66', plat: '#7a3a2a', platHi: '#a85a3a', metal: '#bfb6c9' },
  };

  function drawTile(ctx, t, th, rnd) {
    var i, x, y;
    switch (t) {
      case 1: case 2: case 6:
        R(ctx, 0, 0, 16, 16, th.fill);
        if (th.brick) {
          for (y = 0; y < 16; y += 4) {
            R(ctx, 0, y + 3, 16, 1, th.fillD);
            var off = (y / 4) % 2 ? 0 : 4;
            for (x = off; x < 16; x += 8) R(ctx, x, y, 1, 3, th.fillD);
          }
        } else if (th.hazard) {
          R(ctx, 0, 0, 16, 1, th.fillD); R(ctx, 0, 0, 1, 16, th.fillD);
          P(ctx, 2, 2, th.speck); P(ctx, 13, 2, th.speck); P(ctx, 2, 13, th.speck); P(ctx, 13, 13, th.speck);
        }
        for (i = 0; i < (t === 6 ? 14 : 9); i++) P(ctx, Math.floor(rnd() * 16), Math.floor(rnd() * 16), rnd() < 0.5 ? th.speck : th.fillD);
        if (t === 1) {
          if (th.hazard) {
            R(ctx, 0, 0, 16, 4, th.top);
            for (x = -4; x < 16; x += 6) { line(ctx, x, 3, x + 3, 0, 1, '#e8c547'); line(ctx, x + 1, 3, x + 4, 0, 1, '#e8c547'); }
            R(ctx, 0, 4, 16, 1, th.fillD);
          } else if (th.brick || th === THEMES.roof) {
            R(ctx, 0, 0, 16, 3, th.top); R(ctx, 0, 0, 16, 1, th.topHi); R(ctx, 0, 3, 16, 1, th.fillD);
            for (i = 0; i < 4; i++) P(ctx, Math.floor(rnd() * 16), 1 + Math.floor(rnd() * 2), th.topHi);
          } else {
            R(ctx, 0, 0, 16, 4, th.top); R(ctx, 0, 0, 16, 1, th.topHi);
            for (x = 0; x < 16; x += 2) R(ctx, x, 4, 1, 1 + Math.floor(rnd() * 2), th.top);
            for (i = 0; i < 4; i++) P(ctx, Math.floor(rnd() * 16), 1 + Math.floor(rnd() * 2), th.topHi);
          }
        }
        break;
      case 3:
        R(ctx, 0, 0, 16, 5, th.plat); R(ctx, 0, 0, 16, 1, th.platHi); R(ctx, 0, 4, 16, 1, shade(th.plat, -0.4));
        R(ctx, 2, 5, 2, 3, shade(th.plat, -0.3)); R(ctx, 12, 5, 2, 3, shade(th.plat, -0.3));
        P(ctx, 3, 2, th.metal); P(ctx, 12, 2, th.metal);
        break;
      case 4:
        for (x = 0; x < 16; x += 4) {
          R(ctx, x + 1, 10, 3, 6, th.metal); R(ctx, x + 2, 6, 1, 4, th.metal); P(ctx, x + 1, 10, '#ffffff');
          R(ctx, x + 1, 13, 3, 3, shade(th.metal, -0.4));
        }
        break;
      case 5:
        R(ctx, 0, 0, 16, 16, '#8a5a32'); R(ctx, 1, 1, 14, 14, '#a36d3e');
        line(ctx, 2, 2, 13, 13, 2, '#7a4c28'); R(ctx, 0, 7, 16, 2, '#7a4c28');
        R(ctx, 0, 0, 16, 1, '#c48a52'); R(ctx, 0, 15, 16, 1, '#5e3a1e');
        break;
    }
  }

  function buildTiles(scene) {
    Object.keys(THEMES).forEach(function (name, ti) {
      var th = THEMES[name];
      var n = 6;
      var c = mk(n * 18, 18), ctx = c.getContext('2d');
      var tmp = mk(16, 16), tctx = tmp.getContext('2d');
      var rnd = AM.rng(101 + ti * 17);
      for (var t = 1; t <= n; t++) {
        tctx.clearRect(0, 0, 16, 16);
        drawTile(tctx, t, th, rnd);
        var ox = (t - 1) * 18;
        // extrude: draw edges 1px outward, then the tile itself
        ctx.drawImage(tmp, 0, 0, 16, 1, ox + 1, 0, 16, 1);
        ctx.drawImage(tmp, 0, 15, 16, 1, ox + 1, 17, 16, 1);
        ctx.drawImage(tmp, 0, 0, 1, 16, ox, 1, 1, 16);
        ctx.drawImage(tmp, 15, 0, 1, 16, ox + 17, 1, 1, 16);
        ctx.drawImage(tmp, 0, 0, 16, 16, ox + 1, 1, 16, 16);
      }
      scene.textures.addCanvas('tiles_' + name, c);
    });
  }

  /* ---------------- parallax backgrounds ---------------- */
  /* Vertical gradient drawn as flat colour bands (no dithering noise),
   * which suits the pixel-art look. */
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function gradient(ctx, w, h, stops, bands) {
    bands = bands || 22;
    var cols = stops.map(function (s) { return [s[0], hexRgb(s[1])]; });
    for (var y = 0; y < h; y++) {
      var t = Math.floor((y / h) * bands) / (bands - 1);
      var i = 0;
      while (i < cols.length - 2 && t > cols[i + 1][0]) i++;
      var a = cols[i], b = cols[i + 1];
      var k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1)));
      var c = [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); });
      ctx.fillStyle = 'rgb(' + c.join(',') + ')';
      ctx.fillRect(0, y, w, 1);
    }
  }
  function stars(ctx, w, h, n, rnd, col) {
    for (var i = 0; i < n; i++) P(ctx, Math.floor(rnd() * w), Math.floor(rnd() * h), col || (rnd() < 0.3 ? '#ffffff' : '#8a8199'));
  }
  function moon(ctx, x, y, r, col, shadeCol) {
    ctx.fillStyle = col;
    for (var yy = -r; yy <= r; yy++) {
      var span = Math.floor(Math.sqrt(r * r - yy * yy));
      ctx.fillRect(x - span, y + yy, span * 2 + 1, 1);
    }
    if (shadeCol) { R(ctx, x - r / 3, y - r / 3, Math.max(2, r / 4), Math.max(2, r / 4), shadeCol); R(ctx, x + r / 4, y + r / 5, Math.max(2, r / 5), Math.max(2, r / 5), shadeCol); }
  }
  function ridge(ctx, w, h, base, amp, freq, col, rnd) {
    var p1 = rnd() * 10, p2 = rnd() * 10;
    ctx.fillStyle = col;
    for (var x = 0; x < w; x++) {
      var t = (x / w) * Math.PI * 2;
      var y = base - amp * (0.6 * Math.sin(t * freq + p1) + 0.4 * Math.sin(t * freq * 2.3 + p2)) - Math.floor(rnd() * 2);
      ctx.fillRect(x, Math.round(y), 1, h - Math.round(y));
    }
  }
  function pines(ctx, w, h, base, count, minH, maxH, col, rnd) {
    ctx.fillStyle = col;
    for (var i = 0; i < count; i++) {
      var x = Math.floor(rnd() * w), th = minH + Math.floor(rnd() * (maxH - minH));
      for (var y = 0; y < th; y++) {
        var half = Math.floor((y / th) * (th / 3.2)) + ((y % 6) < 2 ? 0 : 1);
        for (var dx = -half; dx <= half; dx++) ctx.fillRect((x + dx + w) % w, base - th + y, 1, 1);
      }
      ctx.fillRect(x, base, 2, h - base);
    }
    ctx.fillRect(0, base, w, h - base);
  }
  function skyline(ctx, w, h, base, minH, maxH, col, winCol, rnd, broken) {
    var x = 0;
    while (x < w) {
      var bw = 14 + Math.floor(rnd() * 26), bh = minH + Math.floor(rnd() * (maxH - minH));
      bw = Math.min(bw, w - x);
      R(ctx, x, base - bh, bw, h - base + bh, col);
      if (broken && rnd() < 0.5) { // jagged ruined roof
        for (var k = 0; k < bw; k += 2) R(ctx, x + k, base - bh - Math.floor(rnd() * 5), 2, 5, col);
      }
      if (rnd() < 0.3) R(ctx, x + Math.floor(bw / 2), base - bh - 8, 1, 8, col); // antenna
      if (winCol) {
        for (var wy = base - bh + 4; wy < base - 2; wy += 5) {
          for (var wx = x + 3; wx < x + bw - 3; wx += 4) {
            if (rnd() < 0.12) R(ctx, wx, wy, 2, 2, winCol);
          }
        }
      }
      x += bw + Math.floor(rnd() * 3);
    }
  }

  function buildBackgrounds(scene) {
    var W = 480, H = 270, LW = 512;
    var rnd = AM.rng(2024);
    var c, x;

    // forest — dusk
    c = mk(W, H); x = c.getContext('2d');
    gradient(x, W, H, [[0, '#1b1530'], [0.45, '#4a2a4f'], [0.75, '#b0525a'], [1, '#e8915a']]); stars(x, W, 110, 50, rnd); moon(x, 380, 70, 16, '#f6d7a8', '#e8bd8a');
    scene.textures.addCanvas('sky_forest', c);
    c = mk(LW, H); x = c.getContext('2d'); ridge(x, LW, H, 190, 26, 2, '#3a2442', rnd); ridge(x, LW, H, 205, 14, 3, '#2f1e38', rnd);
    scene.textures.addCanvas('far_forest', c);
    c = mk(LW, H); x = c.getContext('2d'); pines(x, LW, H, 232, 26, 36, 70, '#1c1426', rnd);
    scene.textures.addCanvas('mid_forest', c);

    // city — night, ruined skyline
    c = mk(W, H); x = c.getContext('2d');
    gradient(x, W, H, [[0, '#0b0f1e'], [0.6, '#1b2a44'], [1, '#3b4a5e']]); stars(x, W, 140, 70, rnd); moon(x, 90, 54, 12, '#dfe7f2', '#b9c3d1');
    scene.textures.addCanvas('sky_city', c);
    c = mk(LW, H); x = c.getContext('2d'); skyline(x, LW, H, 210, 40, 110, '#1e2638', '#5a5a3a', rnd, false);
    scene.textures.addCanvas('far_city', c);
    c = mk(LW, H); x = c.getContext('2d'); skyline(x, LW, H, 236, 30, 90, '#11141f', '#e8a547', rnd, true);
    scene.textures.addCanvas('mid_city', c);

    // lab — underground facility
    c = mk(W, H); x = c.getContext('2d');
    gradient(x, W, H, [[0, '#0e1418'], [1, '#1d2a2a']]);
    for (var i = 0; i < W; i += 48) { R(x, i, 0, 2, H, '#16201f'); }
    for (var j = 30; j < H; j += 60) { R(x, 0, j, W, 1, '#16201f'); }
    scene.textures.addCanvas('sky_lab', c);
    c = mk(LW, H); x = c.getContext('2d');
    for (i = 0; i < LW; i += 64) {
      R(x, i + 8, 0, 6, H, '#1f2b30'); R(x, i + 9, 0, 1, H, '#2c3c42');
      R(x, i + 30, 40, 26, 160, '#1a2428');
    }
    R(x, 0, 60, LW, 5, '#1f2b30'); R(x, 0, 61, LW, 1, '#2c3c42');
    scene.textures.addCanvas('far_lab', c);
    c = mk(LW, H); x = c.getContext('2d');
    for (i = 0; i < LW; i += 128) { // specimen tanks with green fluid
      var tx = i + 20 + Math.floor(rnd() * 40);
      R(x, tx, 120, 28, 110, '#0f1a1c'); R(x, tx + 3, 128, 22, 96, '#1e4a2e'); R(x, tx + 3, 150, 22, 74, '#2e7a3e');
      R(x, tx + 6, 160, 2, 50, '#5fbf6a'); R(x, tx - 2, 116, 32, 6, '#2a3438'); R(x, tx - 2, 226, 32, 10, '#2a3438');
      for (var bb = 0; bb < 5; bb++) P(x, tx + 5 + Math.floor(rnd() * 18), 155 + Math.floor(rnd() * 60), '#9aff9a');
    }
    R(x, 0, 236, LW, H - 236, '#0b1012');
    scene.textures.addCanvas('mid_lab', c);

    // roof — blood moon over the burning city (boss)
    c = mk(W, H); x = c.getContext('2d');
    gradient(x, W, H, [[0, '#14070c'], [0.55, '#4a1020'], [1, '#c2402a']]); stars(x, W, 90, 30, rnd, '#8a5a6a'); moon(x, 330, 80, 30, '#d8463a', '#a8302a');
    scene.textures.addCanvas('sky_roof', c);
    c = mk(LW, H); x = c.getContext('2d'); skyline(x, LW, H, 220, 30, 120, '#2a0f18', '#ff7a3a', rnd, true);
    scene.textures.addCanvas('far_roof', c);
    c = mk(LW, H); x = c.getContext('2d');
    for (i = 0; i < LW; i += 170) { // water towers & antennas
      var wx = i + Math.floor(rnd() * 60);
      R(x, wx, 170, 30, 26, '#140810'); R(x, wx + 4, 196, 2, 40, '#140810'); R(x, wx + 24, 196, 2, 40, '#140810');
      R(x, wx + 60, 120, 2, 120, '#140810'); R(x, wx + 54, 130, 14, 1, '#140810'); R(x, wx + 56, 150, 10, 1, '#140810');
    }
    R(x, 0, 236, LW, H - 236, '#140810');
    scene.textures.addCanvas('mid_roof', c);

    // vignette overlay — darkens corners, adds depth
    c = mk(W, H); x = c.getContext('2d');
    var g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(13,11,20,0)'); g.addColorStop(1, 'rgba(13,11,20,0.75)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    scene.textures.addCanvas('vignette', c);

    // title backdrop
    c = mk(W, H); x = c.getContext('2d');
    gradient(x, W, H, [[0, '#0d0b14'], [0.6, '#2a1424'], [1, '#5a1e24']]); stars(x, W, 160, 80, rnd); moon(x, 360, 64, 22, '#d8463a', '#a8302a');
    skyline(x, W, H, 230, 30, 100, '#14070c', '#e8a547', rnd, true);
    R(x, 0, 230, W, H - 230, '#0d0b14');
    scene.textures.addCanvas('title_bg', c);
  }

  /* Touch-control icons */
  function buildUI(scene) {
    drawSprite(scene, 'ui_btn', 28, 28, function (x) {
      x.fillStyle = 'rgba(242,236,247,0.16)'; x.beginPath(); x.arc(14, 14, 13, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(242,236,247,0.5)'; x.lineWidth = 1; x.stroke();
    }, true);
  }

  AM.buildTextures = function (scene) {
    buildPlayer(scene);
    buildEnemies(scene);
    buildItems(scene);
    buildTiles(scene);
    buildBackgrounds(scene);
    buildUI(scene);
  };
})();
