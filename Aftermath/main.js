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

function preload()	{
	game.load.image("forest", "assets/forest2.jpg");
	game.load.spritesheet("alisa", "assets/alisa2.jpg", 53, 95);
}

var player;
var cursors;

function create()	{
	game.add.tileSprite(0, 0, 2400, 2400, "forest");
	game.world.setBounds(0, 0, 2400, 2400);
	game.physics.startSystem(Phaser.Physics.ARCADE);
	player = game.add.sprite(game.world.centerX, game.world.centerY, "alisa");
	cursors = game.input.keyboard.createCursorKeys();
	game.camera.follow(player);
	game.physics.arcade.enable(player);
	player.animations.add('left', [1, 2, 3, 4, 5, 6], 10, true);
    player.animations.add('right', [8, 9, 10, 11, 12, 13], 10, true);
}

function update()	{
	player.body.velocity.x = 0;
	player.body.velocity.y = 0;
	if (cursors.down.isDown&&cursors.left.isDown)
	{
		player.body.velocity.y = 500;
		player.body.velocity.x = -500;
	}
	else if (cursors.down.isDown&&cursors.right.isDown)
	{
		player.body.velocity.y = 500;
		player.body.velocity.x = 500;
	}
	else if (cursors.up.isDown&&cursors.left.isDown)
	{
		player.body.velocity.y = -500;
		player.body.velocity.x = -500;
	}
	else if (cursors.up.isDown&&cursors.right.isDown)
	{
		player.body.velocity.y = -500;
		player.body.velocity.x = 500;
	}
	else if(cursors.left.isDown)
	{
		player.body.velocity.x = -500;
		player.animations.play('left');
	}
	else if (cursors.right.isDown)
	{
		player.body.velocity.x = 500;
		player.animations.play('right');
	}
	else if(cursors.up.isDown)
	{
		player.body.velocity.y = -500;	
	}
	else if (cursors.down.isDown)
	{
		player.body.velocity.y = 500;
	}
	else
    {
        player.animations.stop();
        player.frame = 0;
    }
}

function render() {

    game.debug.cameraInfo(game.camera, 32, 32);
    game.debug.spriteCoords(player, 32, 500);

}


