/* Game bootstrap. A small fixed internal resolution, upscaled with
 * nearest-neighbour filtering, keeps the pixel art crisp and the GPU idle. */
(function () {
  function start() {
    window.AM.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      width: AM.W,
      height: AM.H,
      backgroundColor: '#0d0b14',
      pixelArt: true,
      roundPixels: true,
      antialias: false,
      powerPreference: 'low-power',
      disableContextMenu: true,
      fps: { target: 60, smoothStep: true },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      input: { gamepad: true, activePointers: 4 },
      physics: {
        default: 'arcade',
        arcade: { gravity: { y: 820 }, tileBias: 12, fps: 60, debug: false },
      },
      audio: { noAudio: true }, // all sound is synthesised by src/audio.js
      banner: false,
      scene: [AM.BootScene, AM.MenuScene, AM.GameScene, AM.HUDScene, AM.ShopScene, AM.EndScene],
    });
  }

  // Wait for the pixel font so the first rendered texts use it.
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('8px Silkscreen'),
      document.fonts.load('bold 8px Silkscreen'),
    ]).then(start, start);
  } else {
    start();
  }
})();
