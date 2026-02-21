var height = window.innerHeight*0.9;
var width = window.innerWidth*0.9;
var game = new Phaser.Game(
	Math.floor(width),
	Math.floor(height),
	Phaser.CANVAS,
	"game",
	{
		preload: preload,
		create: create,
		update: update,
		render: render
	}	
);

function preload()    {
	//part 0.1
	game.load.spritesheet('bullet', 'weapons/bullet.png');
    game.load.image("forest", "assets/forest2.jpg");
    game.load.spritesheet("alisa", "assets/alisa2.1.jpg", 53, 92);
	game.load.spritesheet("zombie1","assets/zombie1.jpg",39,40);
	game.load.image("ground", "assets/platform.png");
	
}
// more shit
var position;
var player;
var cursors;
var zombie1;
var sprite;
var bullet;
var fireButton;

function create()    {

	game.physics.startSystem(Phaser.Physics.ARCADE);
	game.world.setBounds(0, 0, 2000, 800); 
	game.add.tileSprite(0, 0, 2000, 800, "forest");

	cursors = game.input.keyboard.createCursorKeys();
	fireButton = game.input.keyboard.addKey(Phaser.KeyCode.SPACEBAR);
	// part 1
    weapon = game.add.weapon(1, 'bullet');
    weapon.bulletKillType = Phaser.Weapon.KILL_WORLD_BOUNDS;
	weapon.bulletSpeed = 400;
	weapon.bulletDistance = 1;

	platforms = game.add.group();
	platforms.enableBody = true;
	var ground = platforms.create(0, 750, "ground");
	ground.scale.setTo(9, 3);
	ground.body.immovable = true;

	player = game.add.sprite(game.world.centerX, game.world.centerY, "alisa");
	game.physics.arcade.enable(player);
	player.body.bounce.y = 0,2;
	player.body.gravity.y = 300;
	player.body.collideWorldBounds = true;
	player.body.velocity.x = 0;
	game.camera.follow(player);
    player.animations.add('left', [1, 2, 3, 4, 5, 6], 10, true);
	player.animations.add('right', [8 ,9 ,10 ,11 ,12 ,13], 10, true)
	weapon.trackSprite(player, 20, 24, true);

	zombie1 = game.add.sprite(1500, 700, "zombie1");
	game.physics.arcade.enable(zombie1);
	zombie1.body.collideWorldBounds = true;
	zombie1.body.gravity.y = 300;
	zombie1.body.velocity.x = -100;
	zombie1.animations.add("left", [0,1,2,3], 10, true);
	zombie1.animations.add("right", [4,5,6,7], 10, true);
	zombie1.body.collideWorldBounds=true;

}

function update()	{
	
	game.physics.arcade.collide(player, platforms);
	game.physics.arcade.collide(zombie1, platforms);
	game.physics.arcade.overlap(zombie1, player, killPlayer1, null, this);
	game.physics.arcade.overlap(zombie1, bullet, killenemies)

	player.body.velocity.x = 0;
	if (cursors.left.isDown)
	{
		player.animations.play('left');
		if (!player.body.touching.down)
			player.body.velocity.x = -1160;
		else 
			player.body.velocity.x = -1150;
	}
    	else if (cursors.right.isDown)
 	{
		player.animations.play('right');
		if (!player.body.touching.down)
			player.body.velocity.x = 1160;
		else 
			player.body.velocity.x = 1150;
	}
    	else
  	{
   		player.animations.stop();
	        player.frame = 0;
	}
	if (cursors.up.isDown && player.body.touching.down) {
		player.body.velocity.y = -190;
	}

	if (player.body.x<zombie1.body.x) {
	zombie1.animations.play("left");
		zombie1.body.velocity.x = -200;
	}

	if (player.body.x>zombie1.body.x) {
	zombie1.animations.play("right");
		zombie1.body.velocity.x = 200;
	}
//part 2
	if (fireButton.isDown && position == 'left')
	{
		weapon.bulletSpeed = -b_speed;
		weapon.fire();
		console.log(1);
	}
	else if (fireButton.isDown && position == 'right')
	{
		weapon.bulletSpeed = b_speed;
		weapon.fire();
		console.log(1);
	}
}

function killPlayer1 (zombie1, player) {
	player.kill();
	}

function killenemies (bullet, zombie1) {
	bullet.kill();
	zombie1.kill();
	}

function render() {

    
}
