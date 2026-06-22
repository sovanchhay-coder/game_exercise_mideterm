const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const startButton = document.getElementById("startButton");
const retryButton = document.getElementById("retryButton");
const victoryRestartButton = document.getElementById("victoryRestartButton");
const restartButton = document.getElementById("restartButton");
const muteButton = document.getElementById("muteButton");
const startScreen = document.getElementById("startScreen");
const gameOverScreen = document.getElementById("gameOverScreen");
const victoryScreen = document.getElementById("victoryScreen");
const scoreValue = document.getElementById("scoreValue");
const coinsValue = document.getElementById("coinsValue");
const livesValue = document.getElementById("livesValue");
const highScoreValue = document.getElementById("highScoreValue");
const finalScore = document.getElementById("finalScore");
const victoryScore = document.getElementById("victoryScore");

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const WORLD_WIDTH = 3200;
const GROUND_Y = 470;
const STORAGE_KEY = "canvasPlatformerHighScore";

const inputState = {
  left: false,
  right: false,
  jump: false,
  jumpUsed: false,
  mute: false,
};

class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 46;
    this.height = 64;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0.32;
    this.jumpForce = -0.78;
    this.gravity = 0.0021;
    this.onGround = false;
    this.canJump = true;
    this.color = "#ffdd57";
    this.frame = 0;
  }

  update(delta, input, platforms) {
    this.handleMovement(delta, input);
    this.applyGravity(delta);
    this.handlePlatformCollisions(platforms, delta);
    this.keepInBounds();
    this.animate(delta);
  }

  handleMovement(delta, input) {
    this.vx = 0;
    if (input.left) this.vx -= this.speed;
    if (input.right) this.vx += this.speed;

    if (input.jump && this.canJump && !input.jumpUsed) {
      this.vy = this.jumpForce;
      this.canJump = false;
      input.jumpUsed = true;
      if (!input.mute) AudioManager.playJump();
    }

    if (!input.jump) {
      input.jumpUsed = false;
    }

    this.x += this.vx * delta;
  }

  applyGravity(delta) {
    this.vy += this.gravity * delta;
    this.y += this.vy * delta;
  }

  handlePlatformCollisions(platforms, delta) {
    this.onGround = false;
    // previousBottom should account for the distance moved this frame (vy * delta)
    const previousBottom = this.y + this.height - this.vy * delta;
    const currentBottom = this.y + this.height;

    for (const platform of platforms) {
      const overlapX =
        this.x + this.width > platform.x &&
        this.x < platform.x + platform.width;
      const landed =
        overlapX && previousBottom <= platform.y && currentBottom >= platform.y;

      if (landed && this.vy >= 0) {
        this.y = platform.y - this.height;
        this.vy = 0;
        this.onGround = true;
        this.canJump = true;
      }
    }

    if (this.y + this.height >= GROUND_Y) {
      this.y = GROUND_Y - this.height;
      this.vy = 0;
      this.onGround = true;
      this.canJump = true;
    }
  }

  keepInBounds() {
    if (this.x < 0) this.x = 0;
    if (this.x + this.width > WORLD_WIDTH) this.x = WORLD_WIDTH - this.width;
    if (this.y > GAME_HEIGHT + 120) {
      this.y = GROUND_Y - this.height;
      this.vy = 0;
      this.onGround = true;
      this.canJump = true;
    }
  }

  animate(delta) {
    if (this.vx !== 0) {
      this.frame += delta * 0.01;
    } else {
      this.frame = 0;
    }
  }

  draw(ctx) {
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x, this.y, this.width, this.height);

    const eyeX = this.x + 10;
    const eyeY = this.y + 18;
    ctx.fillStyle = "#2f2f2f";
    ctx.fillRect(eyeX, eyeY, 8, 8);
    ctx.fillRect(eyeX + 22, eyeY, 8, 8);

    // Draw a simple bobbing shadow for motion
    const bob = Math.sin(this.frame) * 2;
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(
      this.x + 6,
      this.y + this.height + 4 + bob,
      this.width - 12,
      8,
    );
  }
}

class Platform {
  constructor(x, y, width, height = 20) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.color = "#c79c3c";
  }

  draw(ctx) {
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x, this.y, this.width, this.height);
    ctx.fillStyle = "#a67d2f";
    ctx.fillRect(this.x, this.y + this.height - 6, this.width, 6);
  }
}

class Coin {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 12;
    this.collected = false;
  }

  draw(ctx) {
    if (this.collected) return;
    ctx.save();
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffac33";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }
}

class Enemy {
  constructor(x, y, range) {
    this.startX = x;
    this.x = x;
    this.y = y;
    this.width = 40;
    this.height = 42;
    this.range = range;
    this.speed = 0.14;
    this.direction = 1;
  }

  update(delta) {
    this.x += this.speed * delta * this.direction;
    if (this.x > this.startX + this.range || this.x < this.startX) {
      this.direction *= -1;
    }
  }

  draw(ctx) {
    ctx.fillStyle = "#e03e2f";
    ctx.fillRect(this.x, this.y, this.width, this.height);
    ctx.fillStyle = "#ffdd57";
    ctx.fillRect(this.x + 8, this.y + 12, 8, 8);
    ctx.fillRect(this.x + 24, this.y + 12, 8, 8);
  }
}

class AudioManager {
  static audioContext = null;
  static muted = false;

  static ensureAudio() {
    if (!this.audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume();
    }
  }

  static playSound(frequency, duration = 0.15, type = "sine") {
    if (this.muted) return;
    this.ensureAudio();
    const oscillator = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    gain.connect(this.audioContext.destination);
    gain.gain.setValueAtTime(0.0001, this.audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.2,
      this.audioContext.currentTime + 0.02,
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      this.audioContext.currentTime + duration,
    );
    oscillator.start();
    oscillator.stop(this.audioContext.currentTime + duration);
  }

  static playJump() {
    this.playSound(320, 0.16, "triangle");
  }

  static playCoin() {
    this.playSound(540, 0.14, "square");
  }

  static playGameOver() {
    this.playSound(150, 0.35, "sine");
  }
}

class Game {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.cameraX = 0;
    this.state = "ready";
    this.lastTime = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.lives = 3;
    this.highScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    this.platforms = [];
    this.coins = [];
    this.enemies = [];
    this.player = null;
    this.createWorld();
    this.resize();
    this.updateHud();
    this.attachListeners();
  }

  createWorld() {
    this.player = new Player(80, GROUND_Y - 80);

    this.platforms = [
      new Platform(0, GROUND_Y, WORLD_WIDTH, 40),
      new Platform(280, 380, 180),
      new Platform(560, 320, 160),
      new Platform(860, 260, 180),
      new Platform(1180, 360, 220),
      new Platform(1500, 280, 180),
      new Platform(1820, 340, 160),
      new Platform(2160, 270, 220),
      new Platform(2480, 340, 180),
      new Platform(2800, 300, 160),
    ];

    this.coins = [
      new Coin(340, 340),
      new Coin(620, 280),
      new Coin(900, 220),
      new Coin(1240, 320),
      new Coin(1560, 240),
      new Coin(1860, 300),
      new Coin(2210, 230),
      new Coin(2510, 310),
      new Coin(2820, 260),
      new Coin(3080, 420),
    ];

    this.enemies = [
      new Enemy(520, GROUND_Y - 42, 160),
      new Enemy(1700, GROUND_Y - 42, 120),
      new Enemy(2340, GROUND_Y - 42, 180),
    ];
  }

  attachListeners() {
    startButton.addEventListener("click", () => this.startGame());
    retryButton.addEventListener("click", () => this.restartGame());
    victoryRestartButton.addEventListener("click", () => this.restartGame());
    restartButton.addEventListener("click", () => this.restartGame());
    muteButton.addEventListener("click", () => this.toggleMute());

    window.addEventListener("keydown", (event) => {
      switch (event.code) {
        case "ArrowLeft":
        case "KeyA":
          inputState.left = true;
          break;
        case "ArrowRight":
        case "KeyD":
          inputState.right = true;
          break;
        case "ArrowUp":
        case "KeyW":
        case "Space":
          inputState.jump = true;
          break;
        case "KeyM":
          this.toggleMute();
          break;
      }
    });

    window.addEventListener("keyup", (event) => {
      switch (event.code) {
        case "ArrowLeft":
        case "KeyA":
          inputState.left = false;
          break;
        case "ArrowRight":
        case "KeyD":
          inputState.right = false;
          break;
        case "ArrowUp":
        case "KeyW":
        case "Space":
          inputState.jump = false;
          break;
      }
    });

    window.addEventListener("resize", () => this.resize());
  }

  startGame() {
    AudioManager.ensureAudio();
    this.state = "playing";
    this.score = 0;
    this.coinsCollected = 0;
    this.lives = 3;
    this.resetWorld();
    this.hideOverlay(startScreen);
    this.updateHud();
    this.lastTime = 0;
    requestAnimationFrame(this.gameLoop.bind(this));
  }

  restartGame() {
    if (this.state === "playing") return;
    this.state = "playing";
    this.score = 0;
    this.coinsCollected = 0;
    this.lives = 3;
    this.resetWorld();
    this.hideOverlay(gameOverScreen);
    this.hideOverlay(victoryScreen);
    this.updateHud();
    this.lastTime = 0;
    requestAnimationFrame(this.gameLoop.bind(this));
  }

  resetWorld() {
    this.createWorld();
    this.cameraX = 0;
  }

  gameLoop(time) {
    if (this.state !== "playing") return;
    if (!this.lastTime) this.lastTime = time;

    const delta = Math.min(time - this.lastTime, 33);
    this.lastTime = time;
    this.update(delta);
    this.draw();
    requestAnimationFrame(this.gameLoop.bind(this));
  }

  update(delta) {
    this.player.update(delta, inputState, this.platforms);
    this.enemies.forEach((enemy) => enemy.update(delta));
    this.collectCoins();
    this.checkEnemyCollisions();
    this.updateCamera();
    this.updateHud();
  }

  updateCamera() {
    const centerX = this.player.x + this.player.width / 2;
    const targetX = centerX - GAME_WIDTH / 2;
    this.cameraX += (targetX - this.cameraX) * 0.08;
    this.cameraX = Math.max(
      0,
      Math.min(this.cameraX, WORLD_WIDTH - GAME_WIDTH),
    );
  }

  collectCoins() {
    for (const coin of this.coins) {
      if (coin.collected) continue;
      const overlapX =
        this.player.x < coin.x + coin.radius &&
        this.player.x + this.player.width > coin.x - coin.radius;
      const overlapY =
        this.player.y < coin.y + coin.radius &&
        this.player.y + this.player.height > coin.y - coin.radius;
      if (overlapX && overlapY) {
        coin.collected = true;
        this.score += 10;
        this.coinsCollected += 1;
        if (!inputState.mute) AudioManager.playCoin();
        if (this.coinsCollected === this.coins.length) {
          this.winGame();
        }
      }
    }
  }

  checkEnemyCollisions() {
    for (const enemy of this.enemies) {
      const colliding =
        this.player.x < enemy.x + enemy.width &&
        this.player.x + this.player.width > enemy.x &&
        this.player.y < enemy.y + enemy.height &&
        this.player.y + this.player.height > enemy.y;

      if (colliding) {
        this.lives -= 1;
        if (this.lives <= 0) {
          this.loseGame();
          return;
        }
        this.resetPlayerPosition();
      }
    }
  }

  resetPlayerPosition() {
    this.player.x = 80;
    this.player.y = GROUND_Y - this.player.height;
    this.player.vx = 0;
    this.player.vy = 0;
  }

  winGame() {
    this.state = "victory";
    this.victoryScore.textContent = this.score;
    this.showOverlay(victoryScreen);
    this.saveHighScore();
  }

  loseGame() {
    this.state = "gameOver";
    finalScore.textContent = this.score;
    this.showOverlay(gameOverScreen);
    this.saveHighScore();
    if (!inputState.mute) AudioManager.playGameOver();
  }

  saveHighScore() {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem(STORAGE_KEY, this.highScore);
    }
  }

  updateHud() {
    scoreValue.textContent = this.score;
    coinsValue.textContent = `${this.coinsCollected}/${this.coins.length}`;
    livesValue.textContent = this.lives;
    highScoreValue.textContent = this.highScore;
    muteButton.textContent = inputState.mute ? "Unmute" : "Mute";
  }

  toggleMute() {
    inputState.mute = !inputState.mute;
    AudioManager.muted = inputState.mute;
    this.updateHud();
  }

  resize() {
    const ratio = window.devicePixelRatio || 1;
    const displayWidth = canvas.clientWidth;
    const displayHeight = canvas.clientHeight;
    canvas.width = Math.round(displayWidth * ratio);
    canvas.height = Math.round(displayHeight * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  showOverlay(element) {
    element.classList.remove("hidden");
  }

  hideOverlay(element) {
    element.classList.add("hidden");
  }

  draw() {
    this.clearCanvas();
    this.ctx.save();
    this.ctx.translate(-this.cameraX, 0);
    this.drawBackground();
    this.drawWorld();
    this.ctx.restore();
  }

  clearCanvas() {
    this.ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  drawBackground() {
    const gradient = this.ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    gradient.addColorStop(0, "#82ccff");
    gradient.addColorStop(1, "#6fc8ff");
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const cloudColors = ["#ffffffcc", "#ffffffaa", "#ffffffb3"];
    const cloudPositions = [
      { x: 180, y: 80, size: 1 },
      { x: 640, y: 60, size: 0.9 },
      { x: 1220, y: 95, size: 1.1 },
      { x: 1860, y: 70, size: 1.0 },
      { x: 2620, y: 100, size: 1.2 },
    ];

    cloudPositions.forEach((cloud, index) => {
      const offsetX = cloud.x - this.cameraX * 0.18;
      this.ctx.fillStyle = cloudColors[index % cloudColors.length];
      this.ctx.beginPath();
      this.ctx.ellipse(
        offsetX,
        cloud.y,
        48 * cloud.size,
        24 * cloud.size,
        0,
        0,
        Math.PI * 2,
      );
      this.ctx.fill();
      this.ctx.beginPath();
      this.ctx.ellipse(
        offsetX + 38 * cloud.size,
        cloud.y + 8,
        40 * cloud.size,
        22 * cloud.size,
        0,
        0,
        Math.PI * 2,
      );
      this.ctx.fill();
      this.ctx.beginPath();
      this.ctx.ellipse(
        offsetX - 36 * cloud.size,
        cloud.y + 6,
        42 * cloud.size,
        20 * cloud.size,
        0,
        0,
        Math.PI * 2,
      );
      this.ctx.fill();
    });

    this.ctx.fillStyle = "#4da34d";
    this.ctx.fillRect(0, GROUND_Y, WORLD_WIDTH, GAME_HEIGHT - GROUND_Y);
  }

  drawWorld() {
    this.platforms.forEach((platform) => platform.draw(this.ctx));
    this.coins.forEach((coin) => coin.draw(this.ctx));
    this.enemies.forEach((enemy) => enemy.draw(this.ctx));
    this.player.draw(this.ctx);
  }
}

const game = new Game(canvas, ctx);
