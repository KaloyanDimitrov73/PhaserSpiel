var lvl1 = function(){}

lvl1.prototype = {
	preload: function(){
			game.load.image('space', 'assets2/space2.jpg');
			game.load.image('platform', 'assets2/platform.png');
			game.load.image('wall', 'assets2/wall.png');
			game.load.image('star', 'assets2/star.png');
			game.load.image('diamond', 'assets2/diamond.png');
			game.load.spritesheet('p_bullet', 'assets2/b1.png');
			game.load.spritesheet('e_bullet', 'assets2/b2.png');
			game.load.spritesheet('ufo', 'ufo.png', 51, 48);
			game.load.spritesheet('baddie', 'assets2/baddie.png', 32, 32);
			game.load.spritesheet('dude', 'assets2/dude.png', 32, 48);
	},
	create: function(){
		game.physics.startSystem(Phaser.Physics.ARCADE);
		
		game.world.setBounds(0, 0, width*2, height*(1080/height));
		
		game.add.image(0, 0, 'space');

		//player's weapon
		weapon = game.add.weapon(20, 'p_bullet');
		weapon.bulletKillType = Phaser.Weapon.KILL_WORLD_BOUNDS;
		weapon.fireRate = 300;
		weapon.trackSprite(player, 20, 24, true);
		
		//keyboard bullshit
		cursors = game.input.keyboard.createCursorKeys();
		fireButton = game.input.keyboard.addKey(Phaser.KeyCode.SPACEBAR);
		
		//platforms
		platforms = game.add.group();
        platforms.enableBody = true;
        createPlatform(0, 90, 1, 1);
        createPlatform(470, 90, 0.4, 1);
        createPlatform(700, 90, 0.84, 1);
        createPlatform(1106, 90, 1, 1);
        createPlatform(1576, 90, 0.4, 1);
        createPlatform(1806, 90, 1.2, 1);
        createPlatform(2356, 90, 1, 1);
        createPlatform(-300, 220, 0.9, 1);
        createPlatform(130, 220, 1.3, 1);
        createPlatform(720, 220, 0.2, 1);
        createPlatform(870, 220, 0.25, 1);
        createPlatform(1040, 220, 1.3, 1);
        createPlatform(1630, 220, 0.7, 1);
        createPlatform(1980, 220, 1.3, 1);
        createPlatform(2570, 220, 1, 1);
        createPlatform(-70, 350, 1, 1);
        createPlatform(400, 350, 0.3, 1);
        createPlatform(590, 350, 1, 1);
        createPlatform(1060, 350, 0.3, 1);
        createPlatform(1250, 350, 1.6, 1);
        createPlatform(1960, 350, 1, 1);
		createPlatform(2430, 350, 1, 1);
		createPlatform(0, 480, 0.2, 1);
        createPlatform(150, 480, 2.6, 1);
        createPlatform(1260, 480, 1, 1);
        createPlatform(1730, 480, 0.9, 1);
        createPlatform(2160, 480, 1, 1);
        createPlatform(2630, 480, 1, 1);
        createPlatform(0, 610, 1.2, 1);
        createPlatform(550, 610, 0.4, 1);
        createPlatform(780, 610, 0.7, 1);
        createPlatform(1130, 610, 1.7, 1);
        createPlatform(1880, 610, 0.4, 1);
        createPlatform(2110, 610, 0.84, 1);
		createPlatform(2516, 610, 0.84, 1);
		createPlatform(70, 740, 1.2, 1);
        createPlatform(620, 740, 1, 1);
        createPlatform(1090, 740, 0.4, 1);
        createPlatform(1320, 740, 0.94, 1);
        createPlatform(1766, 740, 1.3, 1);
        createPlatform(2356, 740, 1.3, 1);
        createPlatform(0, 870, 0.12, 1);
        createPlatform(118, 870, 0.6, 1);
        createPlatform(428, 870, 2.5, 1);
        createPlatform(1498, 870, 0.2, 1);
        createPlatform(1648, 870, 1.1, 1);
		
		//the thingie you play with
		player = game.add.sprite(40, 10, 'dude');
		game.physics.arcade.enable(player);
		player.body.gravity.y = p_speed*2;
		player.body.collideWorldBounds = true;
		player.animations.add('left', [3,2,1,0], 5);
		player.animations.add('right', [5,6,7,8], 5);
		game.camera.follow(player);
		game.camera.deadzone = new Phaser.Rectangle(200, 200, width-400, height-400);

		//doge
		enemy = game.add.sprite(200, 10, 'baddie');
		game.physics.arcade.enable(enemy);
		enemy.body.gravity.y = p_speed*2;
		enemy.body.collideWorldBounds = true;
		enemy.animations.add('left', [0, 1], 5);
		enemy.animations.add('right', [2, 3], 5);

		//stars
        stars = game.add.group();
        stars.enableBody = true;
        for (var i = 0; i < 21; i++)
        {
            createStar(i*(Math.random()*190), i%8*130);
        }
	},
	update: function(){
		//physics thingies
		game.physics.arcade.collide(player, platforms);
		game.physics.arcade.collide(enemy, platforms);
		game.physics.arcade.collide(stars, platforms);
		
		//stop player from flying away
		player.body.velocity.x = 0;
		
		//walk
		if (cursors.left.isDown)
		{
			player.body.velocity.x = -p_speed;
			player.animations.play('left');
			position = 'left';
		}
		else if (cursors.right.isDown)
		{
			player.body.velocity.x = p_speed;
			player.animations.play('right');
			position = 'right';
		}
		else
			player.frame = 4;
		
		//jump
		if (cursors.up.isDown && player.body.touching.down)
		{
			player.body.velocity.y = -p_speed*1.5;
		}
		
		//weapon
		if (fireButton.isDown && position == 'left')
		{
			weapon.bulletSpeed = -b_speed;
			weapon.fire();
		}
		else if (fireButton.isDown && position == 'right')
		{
			weapon.bulletSpeed = b_speed;
			weapon.fire();
		}

		//doge movement
		if (player.body.x<enemy.body.x) {
			enemy.animations.play("left");
			enemy.body.velocity.x = -e_speed;
		}
		if (player.body.x>enemy.body.x) {
			enemy.animations.play("right");
			enemy.body.velocity.x = e_speed;
		}
	}
}