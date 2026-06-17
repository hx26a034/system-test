import React, { useState, useEffect, useRef } from 'react';
import { Play, RotateCcw, Home, Save, ArrowRight } from 'lucide-react';

// ==========================================
// 1. 型定義
// ==========================================
interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  jumpsLeft: number;
  onGround: boolean;
  facingLeft: boolean;
  meleeActive: boolean;
  meleeTimer: number;
  damageCooldown: number;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  shootCooldown: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isPlayer: boolean;
  damage: number;
}

interface GameItem {
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'ammo' | 'heal';
  collected: boolean;
}

interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

type ScreenType = 'TITLE' | 'PLAYING' | 'GAMEOVER' | 'CLEAR' | 'ENDING';

export default function App() {
  const [screen, setScreenState] = useState<ScreenType>('TITLE');
  const [stage, setStage] = useState<number>(1);
  const [hasSaveData, setHasSaveData] = useState<boolean>(false);
  const [showClearWarning, setShowClearWarning] = useState<boolean>(false);

  // ステート表示のズレを防ぐための表示用HUD情報
  const [hudHp, setHudHp] = useState<number>(20);
  const [hudAmmo, setHudAmmo] = useState<number>(20);
  const [hudEnemies, setHudEnemies] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const requestRef = useRef<number | null>(null);
  const mouseRef = useRef<{ x: number; y: number }>({ x: 400, y: 300 });

  // 物理ステート参照（Reactステートの古い参照(クロージャ)問題を避けるため全てrefで同期）
  const stateRef = useRef<{
    screen: ScreenType;
    player: Player;
    enemies: Enemy[];
    bullets: Bullet[];
    items: GameItem[];
    platforms: Platform[];
    particles: Particle[];
    fortress: { x: number; y: number; width: number; height: number };
    stageWidth: number;
    stageHeight: number;
    cameraX: number;
    shootCooldown: number;
  }>({
    screen: 'TITLE',
    player: {
      x: 100,
      y: 400,
      vx: 0,
      vy: 0,
      width: 40,
      height: 28,
      hp: 20,
      maxHp: 20,
      ammo: 20,
      maxAmmo: 50,
      jumpsLeft: 2,
      onGround: false,
      facingLeft: false,
      meleeActive: false,
      meleeTimer: 0,
      damageCooldown: 0,
    },
    enemies: [],
    bullets: [],
    items: [],
    platforms: [],
    particles: [],
    fortress: { x: 2300, y: 350, width: 120, height: 150 },
    stageWidth: 2600,
    stageHeight: 600,
    cameraX: 0,
    shootCooldown: 0,
  });

  // スクリーン更新用ラッパー
  const changeScreen = (newScreen: ScreenType) => {
    stateRef.current.screen = newScreen;
    setScreenState(newScreen);
  };

  // セーブデータの確認
  useEffect(() => {
    try {
      const saved = localStorage.getItem('gun_action_save');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.stage === 'number') {
          setHasSaveData(true);
        }
      }
    } catch (_) {}
  }, [screen]);

  // 効果音用シンセ
  const playSound = (type: string) => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'shoot') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(450, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.11);
      } else if (type === 'hit') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(120, audioCtx.currentTime);
        osc.frequency.setValueAtTime(70, audioCtx.currentTime + 0.05);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.13);
      } else if (type === 'melee') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(160, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.10);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.11);
      } else if (type === 'enemy_shoot') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.16);
      } else if (type === 'item') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, audioCtx.currentTime);
        osc.frequency.setValueAtTime(554, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.2);
      }
    } catch (_) {}
  };

  // パーティクル
  const createExplosion = (x: number, y: number, color: string, count: number = 8) => {
    const list = stateRef.current.particles;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 3 + 1.5;
      list.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: Math.random() * 2.5 + 1.5,
        color,
        alpha: 1,
        decay: Math.random() * 0.04 + 0.02,
      });
    }
  };

  // ステージデータの構築
  const initStage = (currentStage: number) => {
    const s = stateRef.current;
    s.bullets = [];
    s.particles = [];
    s.cameraX = 0;
    setShowClearWarning(false);

    // プレイヤー初期化
    s.player = {
      x: 100,
      y: 350,
      vx: 0,
      vy: 0,
      width: 40,
      height: 28,
      hp: 20,
      maxHp: 20,
      ammo: 20,
      maxAmmo: 50,
      jumpsLeft: 2,
      onGround: false,
      facingLeft: false,
      meleeActive: false,
      meleeTimer: 0,
      damageCooldown: 0,
    };

    // 地形 (マリオ風横スクロール)
    const plats: Platform[] = [];
    // 基本の下段地面
    plats.push({ x: 0, y: 500, width: 700, height: 100 });
    plats.push({ x: 800, y: 500, width: 800, height: 100 });
    plats.push({ x: 1700, y: 500, width: 1000, height: 100 });

    // ステージごとの足場追加
    if (currentStage >= 1) {
      plats.push({ x: 250, y: 380, width: 120, height: 20 });
      plats.push({ x: 450, y: 280, width: 120, height: 20 });
      plats.push({ x: 1000, y: 380, width: 150, height: 20 });
      plats.push({ x: 1300, y: 280, width: 150, height: 20 });
      plats.push({ x: 1900, y: 380, width: 150, height: 20 });
    }
    s.platforms = plats;

    // 砦の配置
    s.fortress = {
      x: 2350,
      y: 350,
      width: 120,
      height: 150,
    };

    // 敵を配置 (ショットガンの見た目。HP 3)
    const enemiesArr: Enemy[] = [];
    const eCount = 2 + currentStage;
    for (let i = 0; i < eCount; i++) {
      const ex = 450 + i * 350 + Math.random() * 80;
      enemiesArr.push({
        x: ex,
        y: 300,
        vx: 0,
        vy: 0,
        width: 44,
        height: 25,
        hp: 3,
        maxHp: 3,
        shootCooldown: 40 + Math.random() * 40,
      });
    }
    s.enemies = enemiesArr;

    // アイテム（弾薬と回復アイテムがランダムに置かれる）
    const itemsArr: GameItem[] = [];
    const itemCount = 3 + currentStage;
    for (let i = 0; i < itemCount; i++) {
      const ix = 300 + i * 280 + Math.random() * 100;
      const type = Math.random() > 0.5 ? 'ammo' : 'heal';
      itemsArr.push({
        x: ix,
        y: 400,
        width: 20,
        height: 20,
        type,
        collected: false,
      });
    }
    s.items = itemsArr;

    // HUD の状態を即時反映
    setHudHp(20);
    setHudAmmo(20);
    setHudEnemies(enemiesArr.length);
  };

  // physics
  const updateGame = () => {
    const s = stateRef.current;
    if (s.screen !== 'PLAYING') return;

    const player = s.player;
    const gravity = 0.35;

    // クールダウン
    if (s.shootCooldown > 0) s.shootCooldown--;
    if (player.damageCooldown > 0) player.damageCooldown--;
    if (player.meleeActive) {
      player.meleeTimer--;
      if (player.meleeTimer <= 0) player.meleeActive = false;
    }

    // ------------------------------------------
    // プレイヤー移動 & 衝突
    // ------------------------------------------
    player.vy += gravity;
    if (player.vy > 10) player.vy = 10;

    player.x += player.vx;
    player.y += player.vy;
    player.vx *= 0.88; // 摩擦

    // 境界制限
    if (player.x < 0) { player.x = 0; player.vx = 0; }
    if (player.x > s.stageWidth - player.width) { player.x = s.stageWidth - player.width; player.vx = 0; }

    // 落下穴判定
    if (player.y > s.stageHeight + 100) {
      player.hp = Math.max(0, player.hp - 1);
      playSound('hit');
      player.x = Math.max(100, player.x - 200);
      player.y = 100;
      player.vx = 0;
      player.vy = 0;

      // HUD情報即時同期
      setHudHp(player.hp);

      if (player.hp <= 0) {
        changeScreen('GAMEOVER');
        return;
      }
    }

    // 地形衝突
    player.onGround = false;
    for (const plat of s.platforms) {
      if (
        player.x + player.width > plat.x &&
        player.x < plat.x + plat.width &&
        player.y + player.height > plat.y &&
        player.y < plat.y + plat.height
      ) {
        const overlapX = Math.min(player.x + player.width - plat.x, plat.x + plat.width - player.x);
        const overlapY = Math.min(player.y + player.height - plat.y, plat.y + plat.height - player.y);

        if (overlapX > overlapY) {
          if (player.vy > 0 && player.y + player.height - player.vy <= plat.y + 2) {
            player.y = plat.y - player.height;
            player.vy = 0;
            player.onGround = true;
            player.jumpsLeft = 2; // 空中アクション限界
          } else if (player.vy < 0) {
            player.y = plat.y + plat.height;
            player.vy = 0;
          }
        } else {
          if (player.vx > 0) player.x = plat.x - player.width;
          else if (player.vx < 0) player.x = plat.x + plat.width;
        }
      }
    }

    // ------------------------------------------
    // 敵移動 & AI攻撃（一定範囲「350px」到達で攻撃）
    // ------------------------------------------
    for (const enemy of s.enemies) {
      enemy.vy += gravity;
      enemy.x += enemy.vx;
      enemy.y += enemy.vy;
      enemy.vx *= 0.85;

      // 敵の地面接地
      for (const plat of s.platforms) {
        if (
          enemy.x + enemy.width > plat.x &&
          enemy.x < plat.x + plat.width &&
          enemy.y + enemy.height > plat.y &&
          enemy.y < plat.y + plat.height
        ) {
          const overlapY = Math.min(enemy.y + enemy.height - plat.y, plat.y + plat.height - enemy.y);
          if (enemy.vy > 0) {
            enemy.y = plat.y - enemy.height;
            enemy.vy = 0;
          }
        }
      }

      // 攻撃クールダウン
      if (enemy.shootCooldown > 0) enemy.shootCooldown--;

      const dx = (player.x + player.width/2) - (enemy.x + enemy.width/2);
      const dy = (player.y + player.height/2) - (enemy.y + enemy.height/2);
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 350 && enemy.shootCooldown <= 0) {
        // ショットガン攻撃
        const angle = Math.atan2(dy, dx);
        const speed = 6;
        for (let j = -1; j <= 1; j++) {
          const bulletAngle = angle + j * 0.15;
          s.bullets.push({
            x: enemy.x + enemy.width / 2,
            y: enemy.y + enemy.height / 2,
            vx: Math.cos(bulletAngle) * speed,
            vy: Math.sin(bulletAngle) * speed,
            radius: 3.5,
            isPlayer: false,
            damage: 1, // 敵のは1ダメ
          });
        }
        playSound('enemy_shoot');

        // 敵ノックバック：プレイヤーの方向の真逆へ飛ぶ
        enemy.vx = -Math.cos(angle) * 4;
        enemy.vy = -2;
        enemy.shootCooldown = 90 + Math.random() * 40;
      }
    }

    // ------------------------------------------
    // 弾丸処理
    // ------------------------------------------
    const activeBullets: Bullet[] = [];
    for (const bullet of s.bullets) {
      bullet.x += bullet.vx;
      bullet.y += bullet.vy;
      let hit = false;

      // プラットフォームヒット
      for (const plat of s.platforms) {
        if (
          bullet.x > plat.x && bullet.x < plat.x + plat.width &&
          bullet.y > plat.y && bullet.y < plat.y + plat.height
        ) {
          hit = true;
          createExplosion(bullet.x, bullet.y, '#94a3b8', 3);
          break;
        }
      }

      if (hit) continue;

      if (bullet.isPlayer) {
        // プレイヤー弾が敵に当たったか
        for (const enemy of s.enemies) {
          if (
            bullet.x > enemy.x && bullet.x < enemy.x + enemy.width &&
            bullet.y > enemy.y && bullet.y < enemy.y + enemy.height
          ) {
            enemy.hp -= bullet.damage;
            hit = true;
            playSound('hit');
            createExplosion(bullet.x, bullet.y, '#f43f5e', 5);
            break;
          }
        }
      } else {
        // 敵弾がプレイヤーに当たったか
        if (
          bullet.x > player.x && bullet.x < player.x + player.width &&
          bullet.y > player.y && bullet.y < player.y + player.height
        ) {
          hit = true;
          if (player.damageCooldown <= 0) {
            player.hp = Math.max(0, player.hp - bullet.damage);
            player.damageCooldown = 25;
            playSound('hit');
            createExplosion(bullet.x, bullet.y, '#ef4444', 8);

            // HUD情報同期
            setHudHp(player.hp);

            if (player.hp <= 0) {
              changeScreen('GAMEOVER');
              return;
            }
          }
        }
      }

      // 画面外等での削除
      if (
        bullet.x < 0 || bullet.x > s.stageWidth ||
        bullet.y < 0 || bullet.y > s.stageHeight
      ) {
        hit = true;
      }

      if (!hit) activeBullets.push(bullet);
    }
    s.bullets = activeBullets;

    const previousEnemyCount = s.enemies.length;
    s.enemies = s.enemies.filter(e => e.hp > 0);
    if (s.enemies.length !== previousEnemyCount) {
      setHudEnemies(s.enemies.length);
    }

    // ------------------------------------------
    // アイテム関連の接地と回収
    // ------------------------------------------
    for (const item of s.items) {
      if (!item.collected) {
        // 地面に置く
        for (const plat of s.platforms) {
          if (
            item.x + item.width > plat.x && item.x < plat.x + plat.width &&
            item.y + item.height >= plat.y && item.y < plat.y + 10
          ) {
            item.y = plat.y - item.height;
            break;
          }
        }

        // コリジョン
        if (
          player.x + player.width > item.x && player.x < item.x + item.width &&
          player.y + player.height > item.y && player.y < item.y + item.height
        ) {
          item.collected = true;
          playSound('item');
          if (item.type === 'ammo') {
            player.ammo = Math.min(player.maxAmmo, player.ammo + 5);
            setHudAmmo(player.ammo);
            createExplosion(item.x + 10, item.y + 10, '#fbbf24', 6);
          } else {
            player.hp = Math.min(player.maxHp, player.hp + 5);
            setHudHp(player.hp);
            createExplosion(item.x + 10, item.y + 10, '#10b981', 6);
          }
        }
      }
    }

    // ------------------------------------------
    // 近接（殴り）判定
    // ------------------------------------------
    if (player.meleeActive && player.meleeTimer === 14) {
      const range = 50;
      const ax = player.facingLeft ? player.x - range : player.x + player.width;
      const ay = player.y - 10;
      const aw = range;
      const ah = player.height + 20;

      for (const enemy of s.enemies) {
        if (
          ax + aw > enemy.x && ax < enemy.x + enemy.width &&
          ay + ah > enemy.y && ay < enemy.y + enemy.height
        ) {
          enemy.hp -= 1;
          playSound('hit');
          createExplosion(enemy.x + enemy.width/2, enemy.y + enemy.height/2, '#ffffff', 8);
          enemy.vx += player.facingLeft ? -6 : 6;
          enemy.vy -= 2;
        }
      }
    }

    // ------------------------------------------
    // ゴールチェック（殲滅が前提）
    // ------------------------------------------
    const f = s.fortress;
    if (
      player.x + player.width > f.x && player.x < f.x + f.width &&
      player.y + player.height > f.y && player.y < f.y + f.height
    ) {
      if (s.enemies.length === 0) {
        // 条件をすべて満たしてクリア！
        if (stage === 5) {
          changeScreen('ENDING');
        } else {
          changeScreen('CLEAR');
        }
      } else {
        // 殲滅がまだ
        setShowClearWarning(true);
      }
    } else {
      setShowClearWarning(false);
    }

    // パーティクル
    s.particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;
    });
    s.particles = s.particles.filter(p => p.alpha > 0);

    // カメラ
    const targetCam = player.x - 300;
    s.cameraX += (targetCam - s.cameraX) * 0.1;
    if (s.cameraX < 0) s.cameraX = 0;
    if (s.cameraX > s.stageWidth - 800) s.cameraX = s.stageWidth - 800;
  };

  // rendering
  const drawGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = stateRef.current;
    if (s.screen !== 'PLAYING') return;

    const player = s.player;
    const cam = s.cameraX;

    // クリア
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 背景ビル等
    ctx.fillStyle = '#1e293b';
    for (let i = 0; i < 15; i++) {
      const bx = ((i * 260) - cam * 0.25) % (s.stageWidth);
      ctx.fillRect(bx, 220 + (i % 3) * 20, 80, 400);
    }

    // プラットフォーム
    ctx.fillStyle = '#334155';
    for (const plat of s.platforms) {
      ctx.fillRect(plat.x - cam, plat.y, plat.width, plat.height);
      ctx.fillStyle = '#38bdf8'; // ポップなブルーエッジ
      ctx.fillRect(plat.x - cam, plat.y, plat.width, 5);
      ctx.fillStyle = '#334155';
    }

    // 砦（とりで）を描画
    const f = s.fortress;
    ctx.fillStyle = '#475569';
    ctx.fillRect(f.x - cam, f.y, f.width, f.height);
    // 砦の上部
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(f.x - cam - 5, f.y - 10, f.width + 10, 10);
    // 入り口
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(f.x - cam + 35, f.y + 60, 50, 90);
    
    // 全滅しているときはゲートが発光
    if (s.enemies.length === 0) {
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(f.x - cam + 35, f.y + 60, 50, 90);
    }

    // アイテム
    for (const item of s.items) {
      if (!item.collected) {
        ctx.fillStyle = item.type === 'ammo' ? '#fbbf24' : '#ef4444';
        ctx.fillRect(item.x - cam, item.y, item.width, item.height);
        // マーク
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(item.x - cam + 3, item.y + 8, item.width - 6, 4);
        if (item.type === 'heal') {
          ctx.fillRect(item.x - cam + 8, item.y + 3, 4, item.height - 6);
        }
      }
    }

    // 敵（ショットガンの見た目。HP 3）
    for (const enemy of s.enemies) {
      ctx.save();
      ctx.translate(enemy.x - cam + enemy.width/2, enemy.y + enemy.height/2);

      const toPlayerX = (player.x + player.width/2) - (enemy.x + enemy.width/2);
      if (toPlayerX < 0) ctx.scale(-1, 1);

      // ショットガン型の本体
      ctx.fillStyle = '#57534e';
      ctx.fillRect(-enemy.width/2, -8, enemy.width, 14);
      ctx.fillStyle = '#78716c';
      ctx.fillRect(enemy.width/2 - 12, -6, 12, 10); // 銃口
      // 目
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, -2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(7, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // HP
      ctx.restore();
      const hpRatio = enemy.hp / enemy.maxHp;
      ctx.fillStyle = '#000000';
      ctx.fillRect(enemy.x - cam + 2, enemy.y - 12, enemy.width - 4, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(enemy.x - cam + 2, enemy.y - 12, (enemy.width - 4) * hpRatio, 4);
    }

    // 弾丸
    for (const bullet of s.bullets) {
      ctx.fillStyle = bullet.isPlayer ? '#eab308' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(bullet.x - cam, bullet.y, bullet.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // プレイヤー（目がついたポップなハンドガン）
    ctx.save();
    ctx.translate(player.x - cam + player.width/2, player.y + player.height/2);

    // マウス角
    const dx = mouseRef.current.x + cam - (player.x + player.width/2);
    const dy = mouseRef.current.y - (player.y + player.height/2);
    const angle = Math.atan2(dy, dx);
    ctx.rotate(angle);

    let flipY = 1;
    if (Math.abs(angle) > Math.PI / 2) {
      flipY = -1;
      player.facingLeft = true;
    } else {
      player.facingLeft = false;
    }
    ctx.scale(1, flipY);

    if (player.damageCooldown > 0 && Math.floor(player.damageCooldown / 3) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
    } else {
      ctx.fillStyle = '#cbd5e1'; // 通常色
    }

    // ハンドガンのスライド
    ctx.fillRect(-18, -8, 36, 12);
    // 銃口
    ctx.fillStyle = '#475569';
    ctx.fillRect(15, -6, 5, 8);
    // グリップ
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-14, 4, 10, 16);

    // ポップな目玉
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2, -4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(-1, -4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(-0.5, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 近接（殴る）エフェクト
    if (player.meleeActive) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.arc(24, 0, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // パーティクル
    for (const p of s.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cam, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // ループ
  const loop = () => {
    updateGame();
    drawGame();
    if (stateRef.current.screen === 'PLAYING') {
      requestRef.current = requestAnimationFrame(loop);
    }
  };

  const startLoop = () => {
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    requestRef.current = requestAnimationFrame(loop);
  };

  const stopLoop = () => {
    if (requestRef.current) {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = null;
    }
  };

  const handleStartGame = (stageNum: number) => {
    setStage(stageNum);
    changeScreen('PLAYING');
    initStage(stageNum);
    // 確実に1ターン置いてからループスタートすることでCanvasマウント終了に追従
    setTimeout(() => {
      startLoop();
    }, 50);
  };

  // マウス座標の獲得
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * canvas.width;
    const y = ((e.clientY - r.top) / r.height) * canvas.height;
    mouseRef.current = { x, y };
  };

  // マウスダウン・移動
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (stateRef.current.screen !== 'PLAYING') return;

    // クリックした瞬間、即座に移動する処理を動かす
    const s = stateRef.current;
    const p = s.player;
    const cam = s.cameraX;

    const targetX = mouseRef.current.x + cam;
    const targetY = mouseRef.current.y;
    const dx = targetX - (p.x + p.width/2);
    const dy = targetY - (p.y + p.height/2);
    const angle = Math.atan2(dy, dx);
    const speed = 9.0;

    if (p.onGround) {
      // 1. 地上移動：「クリックした方向に真っ直ぐ少し進む」
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      createExplosion(p.x + p.width/2, p.y + p.height, '#38bdf8', 3);
    } else {
      // 2. 空中移動：「空中クリックは2回まで。少しジャンプするような感じで真っ直ぐ」
      if (p.jumpsLeft > 0) {
        p.jumpsLeft--;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - 2.5; // ジャンプバイアス
        createExplosion(p.x + p.width/2, p.y + p.height/2, '#a5f3fc', 4);
      }
    }
  };

  // アクション Space キー等
  const handleKeyDown = (e: KeyboardEvent) => {
    if (stateRef.current.screen !== 'PLAYING') return;

    if (e.code === 'Space') {
      e.preventDefault();
      triggerAction();
    }
  };

  const triggerAction = () => {
    const s = stateRef.current;
    if (s.shootCooldown > 0) return;

    const p = s.player;
    const cam = s.cameraX;
    
    const tx = mouseRef.current.x + cam;
    const ty = mouseRef.current.y;
    const dx = tx - (p.x + p.width/2);
    const dy = ty - (p.y + p.height/2);
    const angle = Math.atan2(dy, dx);

    if (p.ammo > 0) {
      // 射撃反動、マウス方向の真逆へ飛ぶ
      p.ammo--;
      s.shootCooldown = 15;

      s.bullets.push({
        x: p.x + p.width/2 + Math.cos(angle) * 15,
        y: p.y + p.height/2 + Math.sin(angle) * 10,
        vx: Math.cos(angle) * 15,
        vy: Math.sin(angle) * 15,
        radius: 4,
        isPlayer: true,
        damage: 1,
      });

      playSound('shoot');
      setHudAmmo(p.ammo);
      createExplosion(p.x + p.width/2 + Math.cos(angle)*15, p.y + p.height/2 + Math.sin(angle)*10, '#fef08a', 4);

      // ノックバック (マウス方向の真逆へプレイヤーが吹き飛ぶ)
      p.vx = -Math.cos(angle) * 8.5;
      p.vy = -Math.sin(angle) * 8.5 - 1.5;
    } else {
      // 弾切れ時の殴り
      p.meleeActive = true;
      p.meleeTimer = 15;
      s.shootCooldown = 25;
      playSound('melee');
      createExplosion(p.x + p.width/2 + (p.facingLeft ? -20 : 20), p.y + p.height/2, '#ffffff', 4);
    }
  };

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      stopLoop();
    };
  }, []);

  // セーブ・リロード
  const handleSave = () => {
    const nextStg = stage + 1;
    localStorage.setItem('gun_action_save', JSON.stringify({ stage: nextStg }));
    setHasSaveData(true);
    alert(`進行状況（ステージ${nextStg}）をセーブしました。`);
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-slate-100 font-sans p-4" id="game_container">
      {/* 画面フレーム & コンポーネント */}
      <h1 className="sr-only">ガンアクション 画面</h1>
      <div className="relative w-full max-w-[800px] aspect-[4/3] bg-slate-900 rounded-xl overflow-hidden shadow-2xl border border-slate-800" id="game_screen_bounds">
        
        {/* ==========================================
            1. タイトル画面 
           ========================================== */}
        {screen === 'TITLE' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 z-10 p-8" id="title_overlay">
            <h2 className="text-5xl font-extrabold tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-pink-400 to-amber-400 mb-16 filter drop-shadow text-center" id="title_banner">
              ガンアクション
            </h2>
            <div className="flex flex-col gap-4 w-full max-w-[240px]" id="title_options">
              <button 
                onClick={() => handleStartGame(1)}
                className="w-full py-4 text-center text-lg font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg shadow-lg active:scale-95 transition"
                id="btn_play_new"
              >
                はじめから
              </button>

              <button 
                onClick={() => {
                  try {
                    const saved = localStorage.getItem('gun_action_save');
                    if (saved) {
                      const parsed = JSON.parse(saved);
                      if (parsed && typeof parsed.stage === 'number') {
                        handleStartGame(parsed.stage);
                      }
                    }
                  } catch (_) {}
                }}
                disabled={!hasSaveData}
                className={`w-full py-4 text-center text-lg font-bold rounded-lg transition ${
                  hasSaveData 
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95 shadow-md' 
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                }`}
                id="btn_play_resume"
              >
                つづきから
              </button>
            </div>
          </div>
        )}

        {/* ==========================================
            2. ゲームプレイ画面 
           ========================================== */}
        {screen === 'PLAYING' && (
          <div className="absolute inset-0 w-full h-full" id="playing_screen">
            <canvas
              ref={canvasRef}
              width={800}
              height={600}
              onMouseMove={handleMouseMove}
              onMouseDown={handleCanvasMouseDown}
              className="w-full h-full block cursor-crosshair"
              id="game_canvas"
            />

            {/* ゲーム中のHUD / UI (Reactステートにより確実かつリアクティブに同期表示) */}
            <div className="absolute top-4 left-4 right-4 flex justify-between items-center bg-slate-950/80 backdrop-blur border border-slate-800 rounded-lg px-4 py-2 pointer-events-none select-none" id="hud_hud">
              <div className="flex gap-6 text-sm" id="hud_stats">
                <div id="hud_hp_section">
                  <span className="text-slate-400 mr-2 uppercase tracking-wider font-bold">HP</span>
                  <span className="text-rose-400 font-extrabold text-base">
                    {hudHp} / 20
                  </span>
                </div>
                <div id="hud_ammo_section">
                  <span className="text-slate-400 mr-2 uppercase tracking-wider font-bold">弾薬</span>
                  <span className="text-amber-400 font-extrabold text-base">
                    {hudAmmo > 0 ? `${hudAmmo} / 50` : '弾切れ (殴る)'}
                  </span>
                </div>
                <div id="hud_enemies_section">
                  <span className="text-slate-400 mr-2 uppercase tracking-wider font-bold">残敵</span>
                  <span className="text-sky-400 font-extrabold text-base">
                    {hudEnemies} 体
                  </span>
                </div>
              </div>
              <div className="text-sm font-bold text-slate-300" id="hud_stage_num">
                STAGE {stage} / 5
              </div>
            </div>

            {/* 敵が全滅していないのに砦に入ろうとした時の警告表示 */}
            {showClearWarning && (
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-red-600/90 border-2 border-red-500 rounded p-3 text-center px-6 shadow-xl animate-bounce pointer-events-none text-white font-bold max-w-sm" id="fort_warning">
                敵をすべて倒していません！砦に入れません！
              </div>
            )}
          </div>
        )}

        {/* ==========================================
            3. ゲームオーバー画面 
           ========================================== */}
        {screen === 'GAMEOVER' && (
          <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-8" id="gameover_overlay">
            <h2 className="text-red-500 text-4xl font-black tracking-widest mb-16 uppercase animate-pulse" id="gameover_heading">
              GAME OVER
            </h2>
            <div className="flex flex-col gap-4 w-full max-w-[240px]" id="gameover_buttons_stack">
              <button
                onClick={() => handleStartGame(stage)}
                className="w-full py-4 bg-sky-500 hover:bg-sky-400 font-bold text-slate-950 rounded-lg flex items-center justify-center gap-2 shadow-lg active:scale-95 transition"
                id="btn_retry"
              >
                <RotateCcw size={18} />
                やり直す
              </button>
              <button
                onClick={() => changeScreen('TITLE')}
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 font-bold text-slate-100 rounded-lg flex items-center justify-center gap-2 border border-slate-700 active:scale-95 transition"
                id="btn_return_title"
              >
                <Home size={18} />
                タイトルに戻る
              </button>
            </div>
          </div>
        )}

        {/* ==========================================
            4. ステージクリア画面 
           ========================================== */}
        {screen === 'CLEAR' && (
          <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-8" id="clear_overlay">
            <h2 className="text-emerald-400 text-4xl font-extrabold tracking-widest mb-4" id="clear_heading">
              STAGE CLEAR!
            </h2>
            <p className="text-slate-400 mb-12 font-medium" id="clear_sub_msg">
              ステージ {stage} を突破しました！
            </p>

            <div className="flex flex-col gap-4 w-full max-w-[240px]" id="clear_buttons_stack">
              <button
                onClick={() => handleStartGame(stage + 1)}
                className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 font-bold text-slate-950 rounded-lg flex items-center justify-center gap-2 shadow-lg active:scale-95 transition"
                id="btn_next_level"
              >
                <ArrowRight size={18} />
                次のステージ
              </button>
              <button
                onClick={handleSave}
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 font-bold text-slate-100 rounded-lg flex items-center justify-center gap-2 border border-slate-700 active:scale-95 transition"
                id="btn_save_prog"
              >
                <Save size={18} />
                セーブする
              </button>
            </div>
          </div>
        )}

        {/* ==========================================
            5. エンディング画面 
           ========================================== */}
        {screen === 'ENDING' && (
          <div className="absolute inset-0 bg-slate-950/95 z-10 flex flex-col items-center justify-center p-8 text-center" id="ending_overlay">
            <h2 className="text-amber-400 text-5xl font-black tracking-widest mb-4 animate-bounce" id="ending_heading">
              CONGRATULATIONS!
            </h2>
            <p className="text-lg text-slate-200 mb-2 font-bold" id="ending_msg_1">
              全5ステージを無事にクリアし、生き残りました！
            </p>
            <p className="text-slate-400 mb-16 text-sm" id="ending_msg_2">
              あなたは最高のガンアクションマスターです。
            </p>
            <div className="w-full max-w-[240px]" id="ending_button_container">
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem('gun_action_save');
                    setHasSaveData(false);
                  } catch (_) {}
                  changeScreen('TITLE');
                }}
                className="w-full py-4 bg-sky-500 hover:bg-sky-400 font-bold text-slate-950 rounded-lg flex items-center justify-center gap-2 shadow-lg active:scale-95 transition"
                id="btn_ending_to_title"
              >
                <Home size={18} />
                タイトルに戻る
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
