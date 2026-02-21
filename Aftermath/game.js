// simple state-based structure for "Aftermath" Phaser 2 game
var width = window.innerWidth * 0.9;
var height = window.innerHeight * 0.9;
var platforms, enemies, coinsGroup, player, weapon, cursors, fireButton, upgradeKey;
var game = new Phaser.Game(
    Math.floor(width),
    Math.floor(height),
    Phaser.AUTO,
    'game'
);

// global parameters that can slide between levels or during upgrades
var p_speed = 300;     // player horizontal speed
var e_speed = 100;     // enemy horizontal speed
var b_speed = 600;     // bullet speed
var score = 0;
var coins = 0;

// the different states we use in the game
var BootState = {
    preload: function () {
        // minimal assets for preload screen could go here
    },
    create: function () {
        this.scale.scaleMode = Phaser.ScaleManager.SHOW_ALL;
        this.scale.pageAlignHorizontally = true;
        this.scale.pageAlignVertically = true;
        game.state.start('Preload');
    }
};

var PreloadState = {
    preload: function () {
        // all textures, spritesheets, audio, etc.
        game.load.image('forest', 'assets/forest2.jpg');
        game.load.image('space', 'assets/space2.png');
        game.load.image('platform', 'assets/platform.png');
        game.load.image('ground', 'assets/platform.png');
        game.load.image('star', 'assets/star.png',50,50);
        game.load.image('diamond', 'assets/diamond.png',50,50);
        game.load.image('coin', 'assets/coin.png',50,50);

        game.load.spritesheet('p_bullet', 'assets/coin.png', 8, 8);
        game.load.spritesheet('e_bullet', 'assets/coin.png', 8, 8);
        game.load.spritesheet('ufo', 'assets/coin.png', 51, 48);
        game.load.spritesheet('baddie', 'assets/zombie1.jpg', 32, 32);
        game.load.spritesheet('dude', 'assets/alisa2.1.jpg', 32, 48);
        game.load.spritesheet('bullet', 'assets/star.png', 16, 16);
        game.load.spritesheet('zombie', 'assets/zombie1.jpg', 39, 40);
        game.load.spritesheet('alisa', 'assets/alisa2.1.jpg', 53, 92);

        // if you have any audio it would be loaded here
        // game.load.audio('shoot', 'assets/audio/shoot.wav');
    },
    create: function () {
        game.state.start('Menu');
    }
};

var MenuState = {
    create: function () {
        var titleStyle = { font: '64px Arial', fill: '#ffffff', align: 'center' };
        var smallStyle = { font: '24px Arial', fill: '#ffffff', align: 'center' };

        var title = game.add.text(game.world.centerX, game.world.centerY - 100, 'AFTERMATH', titleStyle);
        title.anchor.set(0.5);

        var instructions = game.add.text(
            game.world.centerX,
            game.world.centerY,
            `arrow keys to move
SPACE to shoot
U to upgrade
ENTER to start`,
            smallStyle
        );

        instructions.anchor.set(0.5);

        var enterKey = game.input.keyboard.addKey(Phaser.Keyboard.ENTER);
        enterKey.onDown.addOnce(function () {
            enterKey.onDown.removeAll();
            score = 0;
            coins = 0;
            p_speed = 300;
            b_speed = 600;
            game.state.start('Level1');
        });
    }
};

var Level1State = {
    create: function () {
        // physics setup
        game.physics.startSystem(Phaser.Physics.ARCADE);
        game.world.setBounds(0, 0, width * 2, height);

        // background tile (repeats for a simple scrolling backdrop)
        game.add.tileSprite(0, 0, width * 2, height, 'forest');

        // groups / helpers
        platforms = game.add.group();
        platforms.enableBody = true;

        enemies = game.add.group();
        enemies.enableBody = true;

        coinsGroup = game.add.group();
        coinsGroup.enableBody = true;

        // create platforms, spawn enemies and coins
        this.createPlatforms();
        this.spawnEnemies();
        this.spawnCoins();

        // player – use alisa sprite instead of a star and scale her down
        player = game.add.sprite(50, height - 150, 'alisa');
        player.scale.setTo(39 / 53, 40 / 92);      // roughly zombie size
        game.physics.arcade.enable(player);
        player.body.gravity.y = 500;
        player.body.collideWorldBounds = true;
        player.body.bounce.y = 0.2;
        player.facing = 'right';

        game.camera.follow(player);
        game.camera.deadzone = new Phaser.Rectangle(200, 200, width - 400, height - 400);

        // weapon
        weapon = game.add.weapon(20, 'star');
        weapon.bulletKillType = Phaser.Weapon.KILL_WORLD_BOUNDS;
        weapon.fireRate = 300;
        weapon.bulletSpeed = b_speed;
        weapon.trackSprite(player, 20, 24, true);

        // scale bullets to the same small size as enemies
        weapon.bullets.setAll('scale.x', 0.78);
        weapon.bullets.setAll('scale.y', 0.78);

        // controls
        cursors = game.input.keyboard.createCursorKeys();
        fireButton = game.input.keyboard.addKey(Phaser.Keyboard.SPACEBAR);
        upgradeKey = game.input.keyboard.addKey(Phaser.Keyboard.U);

        // HUD
        scoreText = game.add.text(16, 16, 'Score: ' + score, { font: '24px Arial', fill: '#ffffff' });
        scoreText.fixedToCamera = true;
        coinsText = game.add.text(16, 48, 'Coins: ' + coins, { font: '24px Arial', fill: '#ffff00' });
        coinsText.fixedToCamera = true;
    },
    update: function () {
        // collisions
        game.physics.arcade.collide(player, platforms);
        game.physics.arcade.collide(enemies, platforms);
        game.physics.arcade.collide(coinsGroup, platforms);

        game.physics.arcade.overlap(weapon.bullets, enemies, this.bulletHitEnemy, null, this);
        game.physics.arcade.overlap(player, enemies, this.playerHit, null, this);
        game.physics.arcade.overlap(player, coinsGroup, this.collectCoin, null, this);

        // player movement
        player.body.velocity.x = 0;
        if (cursors.left.isDown) {
            player.body.velocity.x = -p_speed;
            player.facing = 'left';
        } else if (cursors.right.isDown) {
            player.body.velocity.x = p_speed;
            player.facing = 'right';
        }
        if (cursors.up.isDown && player.body.touching.down) {
            player.body.velocity.y = -p_speed * 1.5;
        }

        // firing
        if (fireButton.isDown) {
            weapon.bulletSpeed = player.facing === 'left' ? -b_speed : b_speed;
            weapon.fire();
        }

        // simple enemy AI
        enemies.forEach(function (e) {
            if (player.x < e.x) {
                e.body.velocity.x = -e_speed;
            } else {
                e.body.velocity.x = e_speed;
            }
        });

        // upgrades
        if (upgradeKey.downDuration(1) && coins >= 10) {
            coins -= 10;
            b_speed += 100;
            weapon.fireRate = Math.max(50, weapon.fireRate - 50);
            coinsText.text = 'Coins: ' + coins;
        }

        // win condition
        if (score >= 20) {
            game.state.start('Win');
        }
    },
    bulletHitEnemy: function (bullet, enemy) {
        bullet.kill();
        enemy.kill();
        score += 10;
        coins += 5;
        scoreText.text = 'Score: ' + score;
        coinsText.text = 'Coins: ' + coins;
        var c = coinsGroup.create(enemy.x, enemy.y, 'star');
        c.body.gravity.y = 300;
        c.scale.setTo(0.78);                      // shrink the spawned star
    },
    playerHit: function (player, enemy) {
        player.kill();
        game.state.start('Menu');
    },
    collectCoin: function (player, coin) {
        coin.kill();
        coins += 1;
        coinsText.text = 'Coins: ' + coins;
    },
    createPlatforms: function () {
        // ground
        var p1 = platforms.create(0, height - 50, 'platform');
        p1.scale.setTo(10, 1);
        p1.body.immovable = true;

        var p2 = platforms.create(400, 400, 'platform');
        p2.scale.setTo(3, 1);
        p2.body.immovable = true;

        var p3 = platforms.create(800, 300, 'platform');
        p3.scale.setTo(2, 1);
        p3.body.immovable = true;

        var p4 = platforms.create(1200, 500, 'platform');
        p4.scale.setTo(4, 1);
        p4.body.immovable = true;
    },
    spawnEnemies: function () {
        for (var i = 0; i < 5; i++) {
            var x = 200 + i * 300;
            var y = 50;
            var e = enemies.create(x, y, 'baddie');
            game.physics.arcade.enable(e);
            e.body.gravity.y = p_speed * 2;
            e.body.collideWorldBounds = true;
            e.animations.add('left', [0, 1], 5, true);
            e.animations.add('right', [2, 3], 5, true);
        }
    },
    spawnCoins: function () {
        for (var i = 0; i < 10; i++) {
            var x = 200 + Math.random() * 1400;
            var y = 100 + Math.random() * 400;
            var c = coinsGroup.create(x, y, 'star');
            c.body.gravity.y = 300;
            c.scale.setTo(0.78);                  // small coins
        }
    }
};

var WinState = {
    create: function () {
        var style = { font: '48px Arial', fill: '#00ff00', align: 'center' };
        var text = game.add.text(game.world.centerX, game.world.centerY, 'You Won!\nPress ENTER to play again', style);
        text.anchor.set(0.5);
        var enterKey = game.input.keyboard.addKey(Phaser.Keyboard.ENTER);
        enterKey.onDown.addOnce(function () {
            game.state.start('Menu');
        });
    }
};


// register states
game.state.add('Boot', BootState);
game.state.add('Preload', PreloadState);
game.state.add('Menu', MenuState);
game.state.add('Level1', Level1State);
game.state.add('Win', WinState);

game.state.start('Boot');
