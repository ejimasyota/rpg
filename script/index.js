/* 厳格チェック */
"use strict";

/* ---------- ユーティリティ ---------- */
class Util {
  static aabb(a, b) {
    if (!a || !b) return false; // ← 安全チェック追加
    return (
      a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
    );
  }

  static clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  static normalize(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len === 0) return { x: 0, y: 0 };
    return { x: dx / len, y: dy / len };
  }
}

/* ---------- 基底エンティティ ---------- */
class Entity {
  constructor(x = 0, y = 0, w = 10, h = 10) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
  }

  draw(ctx, color = "black") {
    ctx.fillStyle = color;
    ctx.fillRect(this.x, this.y, this.w, this.h);
  }
}

/* ---------- プレイヤー ---------- */
class Player extends Entity {
  constructor(game) {
    super(
      game.canvas.width / 2 - 15 / 2,
      game.canvas.height / 2 - 20 / 2,
      15,
      20
    );
    this.game = game;
    this.baseSpeed = 6;
    this.speedX = this.baseSpeed;
    this.speedY = this.baseSpeed;
    this.maxLife = 1000;
    this.life = this.maxLife;
    this.baseDamage = 100;
    this.damage = this.baseDamage;
    this.powered = false;
  }

  update(input) {
    if (input.up) this.y -= this.speedY;
    if (input.down) this.y += this.speedY;
    if (input.left) this.x -= this.speedX;
    if (input.right) this.x += this.speedX;

    // 画面内に留める
    this.x = Util.clamp(this.x, 0, this.game.canvas.width - this.w);
    this.y = Util.clamp(this.y, 0, this.game.canvas.height - this.h);
  }

  takeDamage(amount) {
    this.life -= amount;
    if (this.life <= 0) {
      this.life = 0;
      this.game.onGameOver();
    }
  }

  heal(amount) {
    this.life = Math.min(this.maxLife, this.life + amount);
  }

  applyPowerUp() {
    if (this.powered) return;
    this.powered = true;
    this.speedX *= 5;
    this.speedY *= 5;
    this.damage *= 9999;
    // HP を削る
    this.life = Math.floor(this.life / 2);
  }

  clearPowerUp() {
    this.powered = false;
    this.speedX = this.baseSpeed;
    this.speedY = this.baseSpeed;
    this.damage = this.baseDamage;
  }
}

/* ---------- 弾 ---------- */
class Bullet extends Entity {
  constructor(x, y, dx, dy, size = 5, owner = null) {
    super(x - size / 2, y - size / 2, size, size);
    this.dx = dx;
    this.dy = dy;
    this.owner = owner; // 'player' | 'clone' | others
  }

  update(game) {
    if (!game.enemiesFrozen) {
      this.x += this.dx;
      this.y += this.dy;
    }
  }

  outOfBounds(width, height) {
    return (
      this.x + this.w < 0 ||
      this.x > width ||
      this.y + this.h < 0 ||
      this.y > height
    );
  }
}

/* ---------- 敵の弾 ---------- */
class EnemyBullet extends Entity {
  constructor(x, y, dx, dy, size = 5) {
    super(x - size / 2, y - size / 2, size, size);
    this.dx = dx;
    this.dy = dy;
  }

  update(game) {
    this.x += this.dx;
    this.y += this.dy;

    // 画面外なら削除
    if (
      this.x + this.w < 0 ||
      this.x > game.canvas.width ||
      this.y + this.h < 0 ||
      this.y > game.canvas.height
    ) {
      const index = game.enemyBullets.indexOf(this);
      if (index !== -1) game.enemyBullets.splice(index, 1);
    }
  }

  draw(ctx) {
    ctx.fillStyle = "red";
    ctx.fillRect(this.x, this.y, this.w, this.h);
  }
}

/* ---------- 敵 ---------- */
class Enemy extends Entity {
  constructor(x, y, w = 15, h = 20, hp = 3, speed = 2) {
    super(x, y, w, h);
    this.hp = hp;
    this.maxHp = hp;
    this.speed = speed;
    this.dx = 0;
    this.dy = 0;
  }

  update(game) {
    if (game.enemiesFrozen) return;

    // 追跡対象: クローンがあれば最寄りクローン、なければプレイヤー
    let target = game.player;
    if (game.clones.length > 0) {
      target = game.clones.reduce((prev, curr) => {
        const prevDist = Math.hypot(prev.x - this.x, prev.y - this.y);
        const currDist = Math.hypot(curr.x - this.x, curr.y - this.y);
        return prevDist < currDist ? prev : curr;
      });
    }
    const nx = target.x - this.x;
    const ny = target.y - this.y;
    const n = Util.normalize(nx, ny);
    this.dx = n.x * this.speed;
    this.dy = n.y * this.speed;

    this.x += this.dx;
    this.y += this.dy;
  }

  takeDamage(amount) {
    this.hp -= amount;
  }

  draw(ctx) {
    // 本体
    ctx.fillStyle = "red";
    ctx.fillRect(this.x, this.y, this.w, this.h);

    // HPバー
    ctx.fillStyle = "black";
    ctx.fillRect(this.x, this.y - 6, this.w, 4);
    ctx.fillStyle = "lime";
    const ratio = Math.max(this.hp / this.maxHp, 0);
    ctx.fillRect(this.x, this.y - 6, this.w * ratio, 4);
  }
}

class HellBossEnemy extends Enemy {
  constructor(x, y) {
    super(x, y, 80, 100, 100000, 0.5); // 巨大サイズ＆超高HP＆遅い速度
    this.name = "HellBoss";
    this.phase = 1;
    this.attackTimer = 0;
    this.color = "darkred";
    this.rageMode = false;
  }

  update(game) {
    if (game.enemiesFrozen) return;

    // プレイヤー追跡（通常より遅い）
    const target = game.player;
    const nx = target.x - this.x;
    const ny = target.y - this.y;
    const n = Util.normalize(nx, ny);
    this.x += n.x * this.speed;
    this.y += n.y * this.speed;

    // HPが半分以下で暴走モードに突入
    if (!this.rageMode && this.hp <= 50000) {
      this.rageMode = true;
      this.speed = 1.2;
      this.color = "crimson";
      this.phase = 2;
      console.log("🔥 HellBossが暴走モードに突入！");
    }

    // 定期的に全方位弾を発射（半径状に）
    this.attackTimer++;
    if (this.attackTimer % 100 === 0) {
      this.shootRadialBullets(game);
    }

    // 体力が尽きたら爆発エフェクト
    if (this.hp <= 0) {
      this.explode(game);
    }
  }

  takeDamage(amount) {
    // ダメージ軽減（通常ダメージの10%しか通らない）
    this.hp -= amount * 0.7;
  }

  shootRadialBullets(game) {
    const bulletCount = 24;
    const speed = this.rageMode ? 6 : 3;
    for (let i = 0; i < bulletCount; i++) {
      const angle = (i / bulletCount) * Math.PI * 2;
      const dx = Math.cos(angle) * speed;
      const dy = Math.sin(angle) * speed;
      const b = new EnemyBullet(
        this.x + this.w / 2,
        this.y + this.h / 2,
        dx,
        dy
      );
      game.enemyBullets.push(b);
    }
  }

  explode(game) {
    for (let i = 0; i < 360; i += 10) {
      const rad = (i * Math.PI) / 180;
      const dx = Math.cos(rad) * 4;
      const dy = Math.sin(rad) * 4;
      const b = new EnemyBullet(
        this.x + this.w / 2,
        this.y + this.h / 2,
        dx,
        dy
      );
      game.enemyBullets.push(b);
    }
    game.enemies = game.enemies.filter((e) => e !== this);
    console.log("💥 HellBoss撃破！");
  }

  draw(ctx) {
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.rect(this.x, this.y, this.w, this.h);
    ctx.fill();

    // HPバー描画
    ctx.fillStyle = "black";
    ctx.fillRect(this.x, this.y - 10, this.w, 5);
    ctx.fillStyle = "red";
    const hpRatio = Math.max(this.hp / 100000, 0);
    ctx.fillRect(this.x, this.y - 10, this.w * hpRatio, 5);
  }
}

/* ---------- 通常の敵 ---------- */
class NormalEnemy extends Enemy {
  constructor(x, y) {
    super(x, y, 15, 20, 400, 2); // 幅, 高さ, HP, 速度
  }
  draw(ctx) {
    ctx.fillStyle = "red";
    ctx.fillRect(this.x, this.y, this.w, this.h);
    // 敵本体＋HPバー
    super.draw(ctx);
  }
}

/* ---------- 速い敵 ---------- */
class FastEnemy extends Enemy {
  constructor(x, y) {
    super(x, y, 10, 30, 800, 6); // HP少なめ、速い
  }
  draw(ctx) {
    ctx.fillStyle = "pink";
    ctx.fillRect(this.x, this.y, this.w, this.h);
    // 敵本体＋HPバー
    super.draw(ctx);
  }
}

/* ---------- タンク敵 ---------- */
class TankEnemy extends Enemy {
  constructor(x, y) {
    super(x, y, 20, 25, 12000, 1);
  }
  draw(ctx) {
    ctx.fillStyle = "darkred";
    ctx.fillRect(this.x, this.y, this.w, this.h);
    // 敵本体＋HPバー
    super.draw(ctx);
  }
}

/* ---------- 初期ボス ---------- */
class FirstBossEnemy extends Enemy {
  constructor(x, y) {
    super(x, y, 15, 40, 18000, 4);
  }
  draw(ctx) {
    ctx.fillStyle = "blue";
    ctx.fillRect(this.x, this.y, this.w, this.h);
    // 敵本体＋HPバー
    super.draw(ctx);
  }
}

/* ---------- 射撃する敵 ---------- */
class ShooterEnemy extends Enemy {
  constructor(x, y) {
    super(x, y, 18, 22, 1000, 1.5);
    this.shootCooldown = 0;
  }

  update(game) {
    super.update(game);

    // 一定間隔で弾を撃つ
    if (this.shootCooldown <= 0) {
      const nx = game.player.x - this.x;
      const ny = game.player.y - this.y;
      const n = Util.normalize(nx, ny);
      game.enemyBullets.push(
        new EnemyBullet(
          this.x + this.w / 2,
          this.y + this.h / 2,
          n.x * 3,
          n.y * 3
        )
      );

      this.shootCooldown = 120; // 120フレームごとに発射
    } else {
      this.shootCooldown--;
    }
  }

  draw(ctx) {
    ctx.fillStyle = "purple";
    ctx.fillRect(this.x, this.y, this.w, this.h);
    // 敵本体＋HPバー
    super.draw(ctx);
  }
}

/* ---------- SkillEnemy（スキルを使える敵） ---------- */
class SkillEnemy extends Enemy {
  constructor(x, y, playerRef, gameRef) {
    super(x, y, 20, 25, 8000, 2);
    this.player = playerRef;
    this.game = gameRef;

    this.canUseDivineRaySkill = true;
    this.canUseInvincibleSkill = true;

    this.divineRayActive = false;
    this.invincibleSkillActive = false;
    this.invincibleSkillRadius = 80;
  }

  /* プレイヤー回復スキル */
  holyInvincibleSkill() {
    if (!this.canUseInvincibleSkill) return;
    this.canUseInvincibleSkill = false;
    this.invincibleSkillActive = true;

    const healAmount = 50;
    const healInterval = 1000;
    const duration = 300000;

    this._healTimer = setInterval(() => {
      this.player.life = Math.min(
        this.player.maxLife,
        this.player.life + healAmount
      );
    }, healInterval);

    setTimeout(() => {
      clearInterval(this._healTimer);
      this.invincibleSkillActive = false;

      setTimeout(() => {
        this.canUseInvincibleSkill = true;
      }, 60000);
    }, duration);
  }

  /* 破壊光線スキル：敵には無害、プレイヤーにダメージ */
  divineRaySkill() {
    if (!this.canUseDivineRaySkill) return;
    this.canUseDivineRaySkill = false;

    const duration = 500;
    const rayWidth = 60;
    const damage = 150;

    const px = this.x + this.w / 2;
    const py = this.y + this.h / 2;

    this.divineRayActive = true;

    // プレイヤーへのダメージ判定
    const playerCenterX = this.player.x + this.player.w / 2;
    const playerCenterY = this.player.y + this.player.h / 2;
    const inVertical = Math.abs(playerCenterX - px) <= rayWidth / 2;
    const inHorizontal = Math.abs(playerCenterY - py) <= rayWidth / 2;
    if (inVertical || inHorizontal) {
      this.player.takeDamage(damage);
    }

    setTimeout(() => {
      this.divineRayActive = false;
      this.game._draw();
    }, duration);

    setTimeout(() => {
      this.canUseDivineRaySkill = true;
    }, 30000);
  }

  update(game) {
    super.update(game);

    if (game.enemiesFrozen) return;

    if (this.canUseInvincibleSkill && Math.random() < 0.002)
      this.holyInvincibleSkill();

    if (this.canUseDivineRaySkill && Math.random() < 0.005)
      this.divineRaySkill();
  }

  draw(ctx) {
    // 聖域再生光
    if (this.invincibleSkillActive) {
      const cx = this.x + this.w / 2;
      const cy = this.y + this.h / 2;
      const r = this.invincibleSkillRadius;
      ctx.save();
      const gradient = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      gradient.addColorStop(0, "rgba(144,238,144,0.6)");
      gradient.addColorStop(1, "rgba(0,128,0,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 破壊光線
    if (this.divineRayActive) {
      const px = this.x + this.w / 2;
      const py = this.y + this.h / 2;
      const rayWidth = 60;
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = "rgba(84,104,236,0.8)";
      ctx.fillRect(px - rayWidth / 2, 0, rayWidth, this.game.canvas.height);
      ctx.fillRect(0, py - rayWidth / 2, this.game.canvas.width, rayWidth);
      ctx.restore();
    }

    // 敵本体＋HPバー
    super.draw(ctx);
  }
}

/* ---------- クローン ---------- */
class Clone extends Entity {
  constructor(x, y, w = 15, h = 20, hp = 3000, speed = 1) {
    super(x, y, w, h);
    this.hp = hp;
    this.maxHp = hp;
    this.speed = speed;
    this.canShoot = true;
    this.shootCooldown = 500;
    this.lastShotAt = 0;
  }

  update(game, now) {
    if (game.enemiesFrozen) return;

    if (game.enemies.length > 0) {
      const nearest = game.enemies.reduce((prev, curr) => {
        const prevDist = Math.hypot(prev.x - this.x, prev.y - this.y);
        const currDist = Math.hypot(curr.x - this.x, curr.y - this.y);
        return prevDist < currDist ? prev : curr;
      });
      const n = Util.normalize(nearest.x - this.x, nearest.y - this.y);
      this.x += n.x * this.speed;
      this.y += n.y * this.speed;

      if (now - this.lastShotAt >= this.shootCooldown) {
        this.lastShotAt = now;
        const dir = Util.normalize(
          nearest.x + nearest.w / 2 - (this.x + this.w / 2),
          nearest.y + nearest.h / 2 - (this.y + this.h / 2)
        );
        game.bullets.push(
          new Bullet(
            this.x + this.w / 2,
            this.y + this.h / 2,
            dir.x * 5,
            dir.y * 5,
            5,
            "clone"
          )
        );
      }
    } else {
      const followDistance = 50;
      const dxp = game.player.x - this.x;
      const dyp = game.player.y - this.y;
      const dist = Math.hypot(dxp, dyp);
      if (dist > followDistance) {
        const n = Util.normalize(dxp, dyp);
        this.x += n.x * this.speed;
        this.y += n.y * this.speed;
      }
    }
  }

  takeDamage(amount) {
    this.hp -= amount;
  }

  draw(ctx) {
    // 本体
    ctx.fillStyle = "cyan";
    ctx.fillRect(this.x, this.y, this.w, this.h);

    // HPバー
    ctx.fillStyle = "black";
    ctx.fillRect(this.x, this.y - 6, this.w, 4);
    ctx.fillStyle = "lime";
    const ratio = Math.max(this.hp / this.maxHp, 0);
    ctx.fillRect(this.x, this.y - 6, this.w * ratio, 4);
  }
}

/* ---------- 回復アイテム ---------- */
class Item extends Entity {
  constructor(x, y, w = 20, h = 20) {
    super(x, y, w, h);
  }
}

/* ---------- ゲーム管理 ---------- */
class Game {
  constructor(canvasId = "Canvas") {
    this.canvas =
      document.getElementById(canvasId) || document.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");

    // 撃破数
    this.killCount = 0;

    // オブジェクト群
    this.player = new Player(this);
    this.enemies = [];
    this.enemyBullets = [];
    this.bullets = [];
    this.items = [];
    this.clones = [];

    // 入力状態
    this.input = { up: false, down: false, left: false, right: false };
    this.shooting = false;
    this.mouse = { x: 0, y: 0 };
    this.shootInterval = 100; // ms
    this.lastShotAt = 0;

    // フラグ
    this.enemiesFrozen = false;

    // スキルの使用可能状態 (各ボタンの活性/非活性はここで管理)
    this.canUseKillSkill = true;
    this.canUseStopSkill = true;
    this.canUseCloneSkill = true;
    this.canUsePowerUpSkill = true;
    this.canUseHolySkill = true;
    this.canUseMultiSkill = true;
    this.canUseInvincibleSkill = true;
    this.canUseDivineRaySkill = true;
    this.canUseSlashSkill = true;

    this.slashActive = false;

    // タイマー/interval 管理用 id
    this._spawnEnemyTimer = null;
    this._spawnItemTimer = null;

    this.holyCircle = {
      active: false,
      // 円の範囲
      radius: 100,
      // ダメージ量
      damage: 50,
      startTime: 0,
      lastTick: 0,
    };

    this.invincibleSkill = {
      active: false,
      radius: 80,
      healAmount: 100,
      healInterval: 100, // ms
      duration: 60 * 1000, // 1分
      cooldown: 60 * 1000, // 1分
      _healTimerId: null, // 内部管理用
      _endTimeoutId: null, // 内部管理用
      _cooldownTimeoutId: null,
    };

    this.slashParams = {
      px: this.player.x + this.player.w / 2, // プレイヤー中心X
      py: this.player.y + this.player.h / 2, // プレイヤー中心Y
      radius: 0, // 初期半径は0からスタート
      maxRadius: 400, // 最大半径
      speed: 15, // 1フレームで増える半径
      edgeWidth: 20, // 円の縁の幅
      damage: 1500, // 与えるダメージ
    };

    // バインド
    this._boundLoop = this._loop.bind(this);
    this._lastTime = performance.now();

    // 初期化
    this._setupInput();
    this._setupButtons();
    this.initGame();
  }

  initGame() {
    // プレイヤーを初期化
    this.player = new Player(this);

    // オブジェクトリストをクリア
    this.enemies.length = 0;
    this.bullets.length = 0;
    this.items.length = 0;
    this.clones.length = 0;

    // スポーン開始
    this._startSpawners();
  }

  _startSpawners() {
    // 既存があればクリア
    if (this._spawnEnemyTimer) clearInterval(this._spawnEnemyTimer);
    if (this._spawnItemTimer) clearInterval(this._spawnItemTimer);

    this._spawnEnemyTimer = setInterval(() => this.spawnEnemy(), 2000);
    this._spawnItemTimer = setInterval(() => this.spawnItem(), 8000);
  }

  spawnEnemy() {
    if (this.enemiesFrozen) return;
    const x = Math.random() * (this.canvas.width - 80);
    const y = Math.random() * (this.canvas.height - 100);

    // 出現テーブル（累積確率 or 重みでもOK）
    const enemyTable = [
      { type: NormalEnemy, weight: 30 },
      { type: FastEnemy, weight: 20 },
      { type: TankEnemy, weight: 5 },
      { type: ShooterEnemy, weight: 20 },
      { type: HellBossEnemy, weight: 5 },
      { type: FirstBossEnemy, weight: 5 },
      { type: SkillEnemy, weight: 15 },
    ];

    // 総重み
    const totalWeight = enemyTable.reduce((sum, e) => sum + e.weight, 0);
    let rand = Math.random() * totalWeight;

    // 抽選
    let selected = enemyTable[0];
    for (const entry of enemyTable) {
      rand -= entry.weight;
      if (rand <= 0) {
        selected = entry;
        break;
      }
    }

    // 生成
    let enemy;
    if (selected.type === SkillEnemy) {
      enemy = new SkillEnemy(x, y, this.player, this);
      enemy.canUseDivineRaySkill = true;
      enemy.canUseInvincibleSkill = true;
      enemy.canUseHolyCircleSkill = true;
    } else {
      enemy = new selected.type(x, y);
    }

    if (!this.enemies) this.enemies = [];
    this.enemies.push(enemy);
  }

  spawnItem() {
    if (this.enemiesFrozen) return;
    const x = Math.random() * (this.canvas.width - 20);
    const y = Math.random() * (this.canvas.height - 20);
    this.items.push(new Item(x, y));
  }

  _setupInput() {
    // キーボード
    window.addEventListener("keydown", (e) => {
      if (e.key === "w" || e.key === "ArrowUp") this.input.up = true;
      if (e.key === "s" || e.key === "ArrowDown") this.input.down = true;
      if (e.key === "a" || e.key === "ArrowLeft") this.input.left = true;
      if (e.key === "d" || e.key === "ArrowRight") this.input.right = true;
    });
    window.addEventListener("keyup", (e) => {
      if (e.key === "w" || e.key === "ArrowUp") this.input.up = false;
      if (e.key === "s" || e.key === "ArrowDown") this.input.down = false;
      if (e.key === "a" || e.key === "ArrowLeft") this.input.left = false;
      if (e.key === "d" || e.key === "ArrowRight") this.input.right = false;
    });

    // マウス
    this.canvas.addEventListener("mousemove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    });
    this.canvas.addEventListener("mousedown", () => (this.shooting = true));
    this.canvas.addEventListener("mouseup", () => (this.shooting = false));
  }

  _setupButtons() {
    const killBtn = document.getElementById("killBtn");
    const stopBtn = document.getElementById("stopBtn");
    const cloneBtn = document.getElementById("cloneBtn");
    const powerUpBtn = document.getElementById("powerUpBtn");
    const holyBtn = document.getElementById("holyBtn");
    const multiBtn = document.getElementById("multiBtn");
    const invBtn = document.getElementById("invincibleBtn");
    const divineRayBtn = document.getElementById("divineRayBtn");
    const slashBtn = document.getElementById("slash");

    if (slashBtn)
      slashBtn.addEventListener("click", () => this.slashSkill(slashBtn));
    if (divineRayBtn)
      divineRayBtn.addEventListener("click", () =>
        this.divineRaySkill(divineRayBtn)
      );

    if (invBtn)
      invBtn.addEventListener("click", () => this.holyInvincibleSkill(invBtn));

    if (killBtn)
      killBtn.addEventListener("click", () => this.killEnemySkill(killBtn));
    if (stopBtn)
      stopBtn.addEventListener("click", () => this.stopWorldSkill(stopBtn));
    if (cloneBtn)
      cloneBtn.addEventListener("click", () => this.createCloneSkill(cloneBtn));
    if (holyBtn)
      holyBtn.addEventListener("click", () => this.holyCircleSkill(holyBtn));
    if (multiBtn)
      multiBtn.addEventListener("click", () => this.multiShotSkill(multiBtn));
    if (powerUpBtn)
      powerUpBtn.addEventListener("click", () =>
        this.fourPowerUpSkill(powerUpBtn)
      );
  }

  /* ==========================================================
   *  スキル処理
   * ========================================================== */
  /**
   * [貧者の薔薇]
   * キャンバス内の敵すべてに50000のダメージを与える
   */
  killEnemySkill(buttonElement) {
    if (!this.canUseKillSkill) return;
    this.canUseKillSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const damage = 50000; // 調整しやすい変数に
    const flashTime = 50; // 背景色のフラッシュ時間

    // 背景を一瞬変化
    this.canvas.style.backgroundColor = "FireBrick";
    setTimeout(() => {
      this.canvas.style.backgroundColor = this.canUseStopSkill
        ? "white"
        : "LightSlateGray";
    }, flashTime);

    // 敵にダメージ
    for (const e of this.enemies) {
      e.takeDamage(damage);
    }

    // クールタイム 5分
    setTimeout(() => {
      this.canUseKillSkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 300000);
  }

  /**
   * [時間停止]
   * 数秒の間、自分以外のすべてを停止させる
   */
  stopWorldSkill(buttonElement) {
    if (!this.canUseStopSkill) return;
    this.canUseStopSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const freezeTime = 10000; // 凍結時間
    const cooldown = 20000; // クールタイム

    this.enemiesFrozen = true;
    this.canvas.style.backgroundColor = "LightSlateGray";

    // 凍結解除
    setTimeout(() => {
      this.enemiesFrozen = false;
      this.canvas.style.backgroundColor = "white";
    }, freezeTime);

    // クールタイム後に再使用可能
    setTimeout(() => {
      this.canUseStopSkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, cooldown);
  }

  /**
   * [クローン作製]
   * 自身のクローンを作成する
   */
  createCloneSkill(buttonElement) {
    if (!this.canUseCloneSkill) return;
    this.canUseCloneSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const cx = this.player.x + 2;
    const cy = this.player.y + 2;
    this.clones.push(new Clone(cx, cy));

    setTimeout(() => {
      this.canUseCloneSkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 10000);
  }

  /**
   * [4倍界王拳]
   * スピードとダメージを4倍アップする(テストで900倍)
   */
  fourPowerUpSkill(buttonElement) {
    if (!this.canUsePowerUpSkill) return;
    this.canUsePowerUpSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    this.player.applyPowerUp();

    // 2秒後に解除
    setTimeout(() => this.player.clearPowerUp(), 2000);

    // 30 秒後にボタン戻す
    setTimeout(() => {
      this.canUsePowerUpSkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 30000);
  }

  /**
   * [死滅領域]
   * 円内の敵に50ずつダメージを与える
   */
  holyCircleSkill(buttonElement) {
    if (!this.canUseHolySkill) return;
    this.canUseHolySkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const tickInterval = 50; // 0.01秒ごとにダメージ
    const duration = 300000; // 5分
    this.holyCircle.active = true;
    this.holyCircle.lastTick = performance.now();

    const updateHolyCircle = (now) => {
      if (!this.holyCircle.active) return;

      // 敵にダメージ
      if (now - this.holyCircle.lastTick >= tickInterval) {
        this.holyCircle.lastTick = now;
        for (const e of this.enemies) {
          const dx = e.x - this.player.x;
          const dy = e.y - this.player.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= this.holyCircle.radius)
            e.takeDamage(this.holyCircle.damage);
        }
      }

      // 継続判定
      if (now - this.holyCircle.startTime >= duration) {
        this.holyCircle.active = false;
      } else {
        requestAnimationFrame(updateHolyCircle);
      }
    };

    this.holyCircle.startTime = performance.now();
    requestAnimationFrame(updateHolyCircle);

    // クールタイム処理
    setTimeout(() => {
      this.canUseHolySkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 60000);
  }
  /*
   * [フルアームズ]
   * 全方位に弾を発射する
   */
  multiShotSkill(buttonElement) {
    if (!this.canUseMultiSkill) return;
    this.canUseMultiSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const duration = 15000; // 15秒
    const interval = 50; // 発射間隔
    const originalDamage = this.player.damage;

    // スキル発動時にダメージを3倍に
    this.player.damage *= 3;

    let elapsed = 0;
    const fireTimer = setInterval(() => {
      elapsed += interval;
      this._fireAllDirections();

      if (elapsed >= duration) {
        clearInterval(fireTimer);
        // スキル終了時にダメージを戻す
        this.player.damage = originalDamage;
      }
    }, interval);

    // クールタイム30秒
    setTimeout(() => {
      this.canUseMultiSkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 30000);
  }

  _fireAllDirections() {
    const bulletCount = 32; // 発射方向の数
    const speed = 10;
    for (let i = 0; i < bulletCount; i++) {
      const angle = (i / bulletCount) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this.bullets.push(new Bullet(this.player.x, this.player.y, vx, vy));
    }
  }

  /**
   * [絶対守護領域]
   * 1分間、毎秒100ずつ体力を回復する
   */
  holyInvincibleSkill(buttonElement) {
    const skill = this.invincibleSkill;

    // すでにタイマーが残っていたらクリア
    if (skill._healTimerId) {
      clearInterval(skill._healTimerId);
      skill._healTimerId = null;
    }
    if (skill._endTimeoutId) {
      clearTimeout(skill._endTimeoutId);
      skill._endTimeoutId = null;
    }
    if (skill._cooldownTimeoutId) {
      clearTimeout(skill._cooldownTimeoutId);
      skill._cooldownTimeoutId = null;
    }

    // 使用可能フラグチェック
    if (!this.canUseInvincibleSkill) return;
    this.canUseInvincibleSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    // スキル発動
    skill.active = true;
    skill._startTime = performance.now();

    // 回復タイマー（毎秒）
    skill._healTimerId = setInterval(() => {
      if (!skill.active) return; // ← ここで不要な回復を防ぐ
      this.player.life = Math.min(
        this.player.maxLife,
        this.player.life + skill.healAmount
      );
    }, skill.healInterval);

    // スキル終了タイマー
    skill._endTimeoutId = setTimeout(() => {
      skill.active = false;

      if (skill._healTimerId) {
        clearInterval(skill._healTimerId);
        skill._healTimerId = null;
      }

      // クールタイムタイマー
      skill._cooldownTimeoutId = setTimeout(() => {
        this.canUseInvincibleSkill = true;
        if (buttonElement) buttonElement.removeAttribute("disabled");
        skill._cooldownTimeoutId = null;
      }, skill.cooldown);

      skill._endTimeoutId = null;
    }, skill.duration);
  }

  /**
   * [斬撃]
   * 前方に弧状の斬撃を放ち、範囲内の敵に500ダメージ
   */
  slashSkill(buttonElement) {
    if (!this.canUseSlashSkill) return;
    this.canUseSlashSkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const damage = 900;
    const maxRadius = 400; // 最大到達距離
    const speed = 10; // 1フレームで広がる半径
    const edgeWidth = 20; // 円の縁の幅（当たり判定）

    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    // 描画用フラグとパラメータ
    this.slashActive = true;
    this.slashParams = {
      px,
      py,
      radius: 0,
      maxRadius,
      speed,
      edgeWidth,
      damage,
    };

    const updateWave = () => {
      if (!this.slashActive) return;

      const params = this.slashParams;
      params.radius += params.speed;

      // 敵判定（円の縁に触れたらダメージ）
      for (const e of this.enemies) {
        const ex = e.x + e.w / 2;
        const ey = e.y + e.h / 2;
        const dist = Math.hypot(ex - px, ey - py);
        if (
          dist >= params.radius - params.edgeWidth / 2 &&
          dist <= params.radius + params.edgeWidth / 2
        ) {
          e.takeDamage(params.damage);
        }
      }

      // 継続判定
      if (params.radius >= params.maxRadius) {
        this.slashActive = false;
      } else {
        requestAnimationFrame(updateWave);
      }
    };

    requestAnimationFrame(updateWave);

    // クールタイム5秒
    setTimeout(() => {
      this.canUseSlashSkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 5000);
  }

  /**
   * [破壊光線]
   * 上下左右に光線を1秒間放ち、範囲内の敵に大ダメージを与える。
   * クールタイム：30秒
   */
  divineRaySkill(buttonElement) {
    if (!this.canUseDivineRaySkill) return;
    this.canUseDivineRaySkill = false;
    if (buttonElement) buttonElement.setAttribute("disabled", "true");

    const ctx = this.ctx;
    const duration = 500; // 光線表示時間（0.5秒）
    const rayWidth = 180; // 光線の太さ
    const damage = 9999; // 即死級ダメージ

    // プレイヤー中心座標
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    // 光線を描画中フラグ
    this.divineRayActive = true;
    this.divineRayStart = performance.now();

    // ダメージ判定
    for (const e of this.enemies) {
      const ex = e.x + e.w / 2;
      const ey = e.y + e.h / 2;

      const inVertical = Math.abs(ex - px) <= rayWidth / 2;
      const inHorizontal = Math.abs(ey - py) <= rayWidth / 2;

      if (inVertical || inHorizontal) e.takeDamage(damage);
    }

    // 1秒後に光線終了
    setTimeout(() => {
      this.divineRayActive = false;
      this._draw(); // 画面再描画
    }, duration);

    // クールタイム30秒
    setTimeout(() => {
      this.canUseDivineRaySkill = true;
      if (buttonElement) buttonElement.removeAttribute("disabled");
    }, 3000);
  }
  /* ---------- 更新 & 描画 ---------- */
  _update(dt, now) {
    // プレイヤー
    this.player.update(this.input);

    // 敵
    for (const e of this.enemies) e.update(this);

    // クローン
    for (const c of this.clones) c.update(this, now);

    // 弾
    for (const b of this.bullets) b.update(this);

    // 当たり判定: 弾 vs 敵
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const b = this.bullets[bi];
      let hit = false;
      for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
        const e = this.enemies[ei];
        if (Util.aabb(b, e)) {
          // ダメージは発射元によるが、clone の弾はプレイヤーのダメージを参照しない
          const dmg =
            b.owner === "clone" ? this.player.baseDamage : this.player.damage;
          e.takeDamage(dmg);
          // 弾削除
          this.bullets.splice(bi, 1);
          hit = true;
          break;
        }
      }
      if (!hit && b.outOfBounds(this.canvas.width, this.canvas.height)) {
        this.bullets.splice(bi, 1);
      }
    }

    // 敵がプレイヤーやクローンに接触したらダメージ
    for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
      const e = this.enemies[ei];
      if (this.clones.length > 0) {
        for (let ci = this.clones.length - 1; ci >= 0; ci--) {
          const c = this.clones[ci];
          if (Util.aabb(c, e)) {
            c.takeDamage(1);
            if (c.hp <= 0) this.clones.splice(ci, 1);
          }
        }
      } else {
        if (Util.aabb(this.player, e)) {
          this.player.takeDamage(1);
        }
      }
    }

    // アイテム取得
    for (let ii = this.items.length - 1; ii >= 0; ii--) {
      const it = this.items[ii];
      if (Util.aabb(this.player, it)) {
        this.player.heal(300);
        this.items.splice(ii, 1);
      }
    }

    // 死んだ敵は削除
    this.enemies = this.enemies.filter((enemy) => {
      if (enemy.hp <= 0) {
        this.killCount++;
        return false;
      }
      return true;
    });

    // 死んだクローンは削除 (上で処理しているが念のため)
    this.clones = this.clones.filter((c) => c.hp > 0);
  }

  _draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // 死滅領域描画
    if (this.holyCircle && this.holyCircle.active) {
      ctx.beginPath();
      ctx.arc(
        this.player.x + this.player.w / 2,
        this.player.y + this.player.h / 2,
        this.holyCircle.radius,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = "rgba(255, 165, 0, 0.4)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 光線の描画（発動中のみ）
    if (this.divineRayActive) {
      const px = this.player.x + this.player.w / 2;
      const py = this.player.y + this.player.h / 2;
      const rayWidth = 50;

      ctx.save();
      ctx.globalAlpha = 0.8;

      // ===== 上方向グラデーション =====
      let gradUp = ctx.createLinearGradient(px, py - rayWidth / 2, px, 0);
      gradUp.addColorStop(0, "black");
      gradUp.addColorStop(1, "rgba(0, 255, 0, 0.4)"); // 外側緑っぽく

      ctx.fillStyle = gradUp;
      ctx.fillRect(px - rayWidth / 2, 0, rayWidth, py - rayWidth / 2);

      // ===== 下方向グラデーション =====
      let gradDown = ctx.createLinearGradient(
        px,
        py + rayWidth / 2,
        px,
        this.canvas.height
      );
      gradDown.addColorStop(0, "black");
      gradDown.addColorStop(1, "rgba(0, 255, 0, 0.4)");

      ctx.fillStyle = gradDown;
      ctx.fillRect(
        px - rayWidth / 2,
        py + rayWidth / 2,
        rayWidth,
        this.canvas.height - py
      );

      // ===== 左方向グラデーション =====
      let gradLeft = ctx.createLinearGradient(px - rayWidth / 2, py, 0, py);
      gradLeft.addColorStop(0, "black");
      gradLeft.addColorStop(1, "rgba(0, 255, 0, 0.4)");

      ctx.fillStyle = gradLeft;
      ctx.fillRect(0, py - rayWidth / 2, px - rayWidth / 2, rayWidth);

      // ===== 右方向グラデーション =====
      let gradRight = ctx.createLinearGradient(
        px + rayWidth / 2,
        py,
        this.canvas.width,
        py
      );
      gradRight.addColorStop(0, "black");
      gradRight.addColorStop(1, "rgba(0, 255, 0, 0.4)");

      ctx.fillStyle = gradRight;
      ctx.fillRect(
        px + rayWidth / 2,
        py - rayWidth / 2,
        this.canvas.width - px,
        rayWidth
      );

      ctx.restore();
    }

    // 斬撃
    // 波紋斬撃の描画
    if (this.slashActive) {
      const ctx = this.ctx;
      const { px, py, radius, edgeWidth } = this.slashParams;

      ctx.save();
      const innerRadius = Math.max(0, radius - edgeWidth / 2);
      const outerRadius = radius + edgeWidth / 2;

      const gradient = ctx.createRadialGradient(
        px,
        py,
        innerRadius,
        px,
        py,
        outerRadius
      );
      gradient.addColorStop(0, "rgba(255,0,0,0)");
      gradient.addColorStop(0.5, "rgba(255,0,0,0.6)");
      gradient.addColorStop(1, "rgba(255,0,0,0)");

      ctx.strokeStyle = gradient;
      ctx.lineWidth = edgeWidth;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 絶対守護領域描画
    // --- スキルエフェクト（ここで一貫して描画） ---
    if (this.invincibleSkill && this.invincibleSkill.active) {
      const r = this.invincibleSkill.radius;
      // プレイヤーの中心座標を使う（重要）
      const cx = this.player.x + this.player.w / 2;
      const cy = this.player.y + this.player.h / 2;

      ctx.save();
      // ゆるくアニメーションさせたい場合はここで時間に応じて alpha や radius を変える（optional）
      const gradient = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      gradient.addColorStop(0, "rgba(144,238,144,0.6)");
      gradient.addColorStop(1, "rgba(0,128,0,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // 先端のリング（オプション） — 輪郭をつける
      ctx.strokeStyle = "rgba(0,200,0,0.6)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    // プレイヤー
    const playerColor = this.player.powered ? "#FFD700" : "black";
    this.player.draw(ctx, playerColor);

    // 敵
    for (const e of this.enemies) e.draw(ctx);

    // 弾
    for (const b of this.bullets) b.draw(ctx, "blue");

    // アイテム
    for (const it of this.items) it.draw(ctx, "green");

    // クローン
    for (const c of this.clones) c.draw(ctx, "purple");

    // HP バー
    ctx.fillStyle = "gray";
    ctx.fillRect(10, 10, 100, 10);
    ctx.fillStyle = "lime";
    ctx.fillRect(10, 10, (this.player.life / this.player.maxLife) * 100, 10);

    // ---- 撃破数カウンタ表示（右上・黒字）----
    ctx.fillStyle = "black";
    ctx.font = "20px Arial";
    ctx.textAlign = "right";
    ctx.fillText(`撃破数: ${this.killCount}`, ctx.canvas.width - 10, 25);
    ctx.textAlign = "left"; // 他の描画への影響防止
  }

  _loop(now) {
    const dt = now - this._lastTime;
    this._lastTime = now;

    this._handleShooting(now);
    this._update(dt, now);
    this._draw();

    requestAnimationFrame(this._boundLoop);
  }

  _handleShooting(now) {
    if (this.shooting) {
      if (now - this.lastShotAt >= this.shootInterval) {
        this.lastShotAt = now;
        const cx = this.player.x + this.player.w / 2;
        const cy = this.player.y + this.player.h / 2;
        const dir = Util.normalize(this.mouse.x - cx, this.mouse.y - cy);
        const speed = 8;
        this.bullets.push(
          new Bullet(cx, cy, dir.x * speed, dir.y * speed, 5, "player")
        );
      }
    }
  }

  start() {
    this._lastTime = performance.now();
    requestAnimationFrame(this._boundLoop);
  }

  onGameOver() {
    console.log("ゲームオーバー");
    // 一旦全てリセット
    this.initGame();
  }
}

/* ---------- 起動 ---------- */
// DOM が整ってから起動する
window.addEventListener("load", () => {
  window.game = new Game("Canvas");
  window.game.start();
});
