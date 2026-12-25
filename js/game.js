// Neon Vanguard — Mobile-First Cyberpunk Arcade Shooter Engine
(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const audio = new window.CyberAudio();

  // UI elements
  const hudEl = document.getElementById('hud');
  const scoreEl = document.getElementById('hudScore');
  const waveEl = document.getElementById('hudWave');
  const comboEl = document.getElementById('hudCombo');
  const hpBarEl = document.getElementById('hudHpFill');
  const shieldPipsEl = document.getElementById('hudShields');
  const weaponLvEl = document.getElementById('hudWeapon');
  const empBtn = document.getElementById('empBtn');
  const empCountEl = document.getElementById('empCount');
  const pauseBtn = document.getElementById('pauseBtn');
  const muteBtn = document.getElementById('muteBtn');
  const bossHudEl = document.getElementById('bossHud');
  const bossNameEl = document.getElementById('bossName');
  const bossHpFillEl = document.getElementById('bossHpFill');
  const bannerEl = document.getElementById('waveBanner');

  const titleOverlay = document.getElementById('titleOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const bestScoreTitleEl = document.getElementById('bestScoreTitle');
  const bestWaveTitleEl = document.getElementById('bestWaveTitle');
  const finalScoreEl = document.getElementById('finalScore');
  const finalWaveEl = document.getElementById('finalWave');
  const finalBestEl = document.getElementById('finalBest');
  const newRecordBadge = document.getElementById('newRecordBadge');

  const startBtn = document.getElementById('startBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const restartBtn = document.getElementById('restartBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const homeBtn = document.getElementById('homeBtn');

  // Persistent stats
  let bestScore = parseInt(localStorage.getItem('nv_best_score') || '0', 10);
  let bestWave = parseInt(localStorage.getItem('nv_best_wave') || '1', 10);

  // Viewport
  let W = 390;
  let H = 844;
  let DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (player) {
      player.x = clamp(player.x, 26, W - 26);
      player.y = clamp(player.y, 70, H - 50);
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function vibrate(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (_) {}
    }
  }

  // Game state
  let state = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
  let score = 0;
  let wave = 1;
  let combo = 1;
  let comboTimer = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let slowMoTimer = 0;
  let gridOffset = 0;
  let bannerTimer = 0;

  // Entities
  let player = null;
  let bullets = [];
  let enemyBullets = [];
  let enemies = [];
  let powerups = [];
  let particles = [];
  let shockwaves = [];
  let floatTexts = [];
  let stars = [];

  // Wave spawner
  let waveRemaining = 0;
  let spawnTimer = 0;
  let waveCooldown = 0;
  let activeBoss = null;

  // Controls
  const keys = {};
  let activePointerId = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let lastTapTime = 0;

  function initStars() {
    stars = [];
    for (let i = 0; i < 75; i++) {
      const layer = Math.random() < 0.3 ? 2 : Math.random() < 0.65 ? 1 : 0;
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: layer === 2 ? 2.1 : layer === 1 ? 1.4 : 0.9,
        speed: layer === 2 ? 120 : layer === 1 ? 65 : 30,
        alpha: layer === 2 ? 0.9 : layer === 1 ? 0.55 : 0.3,
        hue: Math.random() < 0.25 ? '#00e5ff' : Math.random() < 0.2 ? '#ff2a85' : '#dbeafe'
      });
    }
  }

  function resetGame() {
    score = 0;
    wave = 1;
    combo = 1;
    comboTimer = 0;
    shakeTime = 0;
    slowMoTimer = 0;
    bullets = [];
    enemyBullets = [];
    enemies = [];
    powerups = [];
    particles = [];
    shockwaves = [];
    floatTexts = [];
    activeBoss = null;

    player = {
      x: W * 0.5,
      y: H * 0.78,
      vx: 0,
      radius: 17,
      hp: 100,
      maxHp: 100,
      shields: 1,
      maxShields: 3,
      weaponLv: 1,
      emp: 2,
      maxEmp: 3,
      fireCd: 0,
      missileCd: 0,
      invuln: 0,
      overdrive: 0,
      bank: 0
    };

    bossHudEl.classList.add('hidden');
    startWave(1);
    updateHud();
  }

  function showBanner(text, accent = '#00e5ff') {
    bannerEl.textContent = text;
    bannerEl.style.color = accent;
    bannerEl.style.textShadow = `0 0 18px ${accent}`;
    bannerEl.classList.remove('hidden');
    bannerTimer = 2.1;
  }

  function startWave(n) {
    wave = n;
    waveCooldown = 0;
    activeBoss = null;
    bossHudEl.classList.add('hidden');

    if (wave % 5 === 0) {
      waveRemaining = 0;
      spawnBoss(wave);
      audio.bossWarning();
      vibrate([80, 50, 80, 50, 120]);
      showBanner(`WARNING // BOSS WAVE ${wave}`, '#ff2a85');
    } else {
      waveRemaining = 8 + wave * 3;
      spawnTimer = 0.6;
      showBanner(`WAVE ${wave}`, '#00e5ff');
    }
    updateHud();
  }

  function spawnBoss(w) {
    const tier = Math.floor(w / 5);
    const names = ['CYBER HYDRA', 'NEON VALKYRIE', 'OMEGA CORE', 'VOID SERAPH'];
    const name = `${names[(tier - 1) % names.length]} MK-${tier}`;
    const maxHp = 480 + tier * 360;
    activeBoss = {
      type: 'boss',
      name,
      x: W * 0.5,
      y: -90,
      targetY: Math.min(165, H * 0.2),
      vx: 78 + tier * 12,
      radius: 44,
      hp: maxHp,
      maxHp,
      scoreVal: 2500 + tier * 1200,
      fireTimer: 1.4,
      radialTimer: 3.2,
      flash: 0,
      phase: 1,
      t: 0
    };
    enemies.push(activeBoss);
    bossNameEl.textContent = name;
    bossHpFillEl.style.width = '100%';
    bossHudEl.classList.remove('hidden');
  }

  function spawnEnemy() {
    const roll = Math.random();
    let type = 'scout';
    if (wave >= 3 && roll > 0.78) type = 'cruiser';
    else if (wave >= 2 && roll > 0.56) type = 'splitter';
    else if (roll > 0.34) type = 'striker';

    const scale = 1 + (wave - 1) * 0.14;
    const x = rand(34, W - 34);

    if (type === 'scout') {
      enemies.push({
        type, x, y: -24, baseX: x,
        radius: 16, hp: Math.round(18 * scale), maxHp: Math.round(18 * scale),
        speed: rand(120, 165) + wave * 4,
        amp: rand(26, 60), freq: rand(2.2, 3.6), phase: rand(0, Math.PI * 2),
        scoreVal: 100, fireTimer: 99, flash: 0, t: 0
      });
    } else if (type === 'striker') {
      enemies.push({
        type, x, y: -28,
        radius: 19, hp: Math.round(34 * scale), maxHp: Math.round(34 * scale),
        speed: rand(88, 120) + wave * 3,
        scoreVal: 180, fireTimer: rand(0.9, 1.8), flash: 0, t: 0
      });
    } else if (type === 'splitter') {
      enemies.push({
        type, x, y: -28,
        radius: 21, hp: Math.round(42 * scale), maxHp: Math.round(42 * scale),
        speed: rand(82, 110) + wave * 2.5,
        scoreVal: 220, fireTimer: 99, flash: 0, t: 0, rot: 0
      });
    } else if (type === 'cruiser') {
      enemies.push({
        type, x, y: -36,
        radius: 27, hp: Math.round(92 * scale), maxHp: Math.round(92 * scale),
        speed: rand(52, 72) + wave * 1.8,
        scoreVal: 420, fireTimer: rand(1.1, 1.9), flash: 0, t: 0
      });
    }
  }

  function spawnMiniDrones(x, y) {
    const scale = 1 + (wave - 1) * 0.12;
    [-1, 1].forEach((dir) => {
      enemies.push({
        type: 'mini',
        x: x + dir * 14,
        y,
        vx: dir * 95,
        radius: 11,
        hp: Math.round(14 * scale),
        maxHp: Math.round(14 * scale),
        speed: 145 + wave * 4,
        scoreVal: 75,
        fireTimer: 99,
        flash: 0,
        t: 0
      });
    });
  }

  function maybeDropPowerup(x, y, force = false) {
    const chance = force ? 1 : 0.16;
    if (Math.random() > chance) return;
    const r = Math.random();
    let kind = 'weapon';
    if (r < 0.36) kind = 'weapon';
    else if (r < 0.62) kind = 'shield';
    else if (r < 0.84) kind = 'overdrive';
    else kind = 'emp';

    powerups.push({
      x, y, kind, radius: 15, vy: 82, t: 0
    });
  }

  function firePlayerWeapons() {
    const od = player.overdrive > 0;
    const dmg = od ? 15 : 11;
    const speed = od ? -760 : -650;
    const color = od ? '#ffd166' : '#00f5ff';
    const lv = player.weaponLv;

    const addBullet = (ox, oy, vx, vy, r = 4, d = dmg, col = color) => {
      bullets.push({ x: player.x + ox, y: player.y + oy, vx, vy, r, dmg: d, color: col, homing: false });
    };

    if (lv === 1) {
      addBullet(-9, -16, 0, speed);
      addBullet(9, -16, 0, speed);
    } else if (lv === 2) {
      addBullet(0, -22, 0, speed, 4.5, dmg + 2);
      addBullet(-14, -12, -55, speed * 0.96);
      addBullet(14, -12, 55, speed * 0.96);
    } else if (lv === 3) {
      addBullet(-8, -20, 0, speed, 4.5);
      addBullet(8, -20, 0, speed, 4.5);
      addBullet(-18, -10, -105, speed * 0.94);
      addBullet(18, -10, 105, speed * 0.94);
    } else if (lv === 4) {
      addBullet(0, -24, 0, speed * 1.06, 5.5, dmg + 5, '#6fffe9');
      addBullet(-12, -16, -24, speed);
      addBullet(12, -16, 24, speed);
      addBullet(-22, -8, -135, speed * 0.92);
      addBullet(22, -8, 135, speed * 0.92);
    } else {
      // Lv 5 MAX
      addBullet(-7, -24, 0, speed * 1.08, 5.5, dmg + 4, '#ffd166');
      addBullet(7, -24, 0, speed * 1.08, 5.5, dmg + 4, '#ffd166');
      addBullet(-17, -14, -70, speed);
      addBullet(17, -14, 70, speed);
      addBullet(-24, -6, -155, speed * 0.92, 4, dmg, '#ff2a85');
      addBullet(24, -6, 155, speed * 0.92, 4, dmg, '#ff2a85');
    }

    audio.laser(od);
  }

  function fireHomingMissiles() {
    if (player.weaponLv < 4 || enemies.length === 0) return;
    [-18, 18].forEach((ox) => {
      bullets.push({
        x: player.x + ox,
        y: player.y - 6,
        vx: ox * 6,
        vy: -240,
        r: 5,
        dmg: 24,
        color: '#ff2a85',
        homing: true
      });
    });
  }

  function triggerEmp() {
    if (state !== 'playing' || !player || player.emp <= 0) return;
    player.emp -= 1;
    audio.emp();
    vibrate([40, 30, 90]);
    shake(14, 0.35);
    slowMoTimer = 0.25;

    shockwaves.push({
      x: player.x,
      y: player.y,
      r: 18,
      maxR: Math.max(W, H) * 0.95,
      color: '#ff2a85',
      alpha: 1
    });

    // Clear all enemy projectiles into sparks
    for (const eb of enemyBullets) {
      spawnBurst(eb.x, eb.y, '#00f5ff', 4, 80);
    }
    enemyBullets = [];

    // Heavy damage to all enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const empDmg = e.type === 'boss' ? 160 : 9999;
      damageEnemy(e, empDmg, i);
    }
    updateHud();
  }

  function shake(mag, duration) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, duration);
  }

  function spawnBurst(x, y, color, count = 12, speed = 190) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(speed * 0.25, speed);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: rand(1.8, 4.2),
        life: rand(0.22, 0.55),
        maxLife: 0.55,
        color
      });
    }
  }

  function addFloatText(x, y, text, color = '#fff') {
    floatTexts.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  function damageEnemy(e, dmg, index) {
    e.hp -= dmg;
    e.flash = 0.09;
    if (e.hp <= 0) {
      const isBig = e.type === 'boss' || e.type === 'cruiser';
      audio.explosion(isBig);
      if (isBig) vibrate([30, 20, 50]);
      shake(e.type === 'boss' ? 18 : e.type === 'cruiser' ? 8 : 3.5, isBig ? 0.35 : 0.14);

      const burstColor = e.type === 'boss' ? '#ff2a85' : e.type === 'cruiser' ? '#b388ff' : e.type === 'striker' ? '#ffb703' : '#00f5ff';
      spawnBurst(e.x, e.y, burstColor, e.type === 'boss' ? 56 : isBig ? 26 : 14, isBig ? 280 : 190);
      if (isBig) {
        shockwaves.push({ x: e.x, y: e.y, r: 10, maxR: e.type === 'boss' ? 220 : 95, color: burstColor, alpha: 0.9 });
      }

      const gained = Math.round(e.scoreVal * combo);
      score += gained;
      combo = Math.min(8, +(combo + 0.25).toFixed(2));
      comboTimer = 3.2;
      addFloatText(e.x, e.y, `+${gained}`, combo >= 4 ? '#ffd166' : '#6fffe9');

      if (e.type === 'splitter') {
        spawnMiniDrones(e.x, e.y);
      }
      if (e.type === 'boss') {
        maybeDropPowerup(e.x - 24, e.y, true);
        maybeDropPowerup(e.x + 24, e.y, true);
        activeBoss = null;
        bossHudEl.classList.add('hidden');
      } else {
        maybeDropPowerup(e.x, e.y, e.type === 'cruiser' && Math.random() < 0.55);
      }

      enemies.splice(index, 1);
      updateHud();
    } else {
      audio.hit();
    }
  }

  function damagePlayer(amount) {
    if (player.invuln > 0) return;
    if (player.shields > 0) {
      player.shields -= 1;
      player.invuln = 1.25;
      audio.damage();
      vibrate([35, 30, 35]);
      shake(8, 0.22);
      shockwaves.push({ x: player.x, y: player.y, r: 12, maxR: 90, color: '#00f5a0', alpha: 0.9 });
      addFloatText(player.x, player.y - 26, 'SHIELD HIT', '#00f5a0');
      updateHud();
      return;
    }

    player.hp = Math.max(0, player.hp - amount);
    player.invuln = 1.1;
    combo = 1;
    comboTimer = 0;
    audio.damage();
    vibrate([60, 40, 80]);
    shake(12, 0.28);
    spawnBurst(player.x, player.y, '#ff2a85', 18, 220);

    if (player.hp <= 0) {
      endGame();
    }
    updateHud();
  }

  function applyPowerup(p) {
    audio.powerup();
    vibrate(25);
    if (p.kind === 'weapon') {
      if (player.weaponLv < 5) {
        player.weaponLv += 1;
        addFloatText(player.x, player.y - 24, `WEAPON LV.${player.weaponLv}`, '#00f5ff');
      } else {
        score += 600;
        addFloatText(player.x, player.y - 24, 'MAX POWER +600', '#ffd166');
      }
    } else if (p.kind === 'shield') {
      if (player.shields < player.maxShields) {
        player.shields += 1;
        addFloatText(player.x, player.y - 24, '+1 SHIELD', '#00f5a0');
      } else {
        player.hp = Math.min(player.maxHp, player.hp + 25);
        addFloatText(player.x, player.y - 24, '+25 HULL', '#00f5a0');
      }
    } else if (p.kind === 'emp') {
      if (player.emp < player.maxEmp) {
        player.emp += 1;
        addFloatText(player.x, player.y - 24, '+1 EMP NOVA', '#ff2a85');
      } else {
        score += 500;
        addFloatText(player.x, player.y - 24, 'EMP FULL +500', '#ff2a85');
      }
    } else if (p.kind === 'overdrive') {
      player.overdrive = 6.5;
      addFloatText(player.x, player.y - 24, 'OVERDRIVE!', '#ffd166');
    }
    updateHud();
  }

  function updateHud() {
    if (!player) return;
    scoreEl.textContent = score.toLocaleString();
    waveEl.textContent = `W${wave}`;
    comboEl.textContent = combo > 1 ? `x${combo.toFixed(1)}` : '';
    comboEl.style.opacity = combo > 1 ? '1' : '0';
    hpBarEl.style.width = `${(player.hp / player.maxHp) * 100}%`;
    hpBarEl.style.background = player.hp <= 30
      ? 'linear-gradient(90deg, #ff2a85, #ff5e5b)'
      : 'linear-gradient(90deg, #00e5ff, #00f5a0)';

    shieldPipsEl.innerHTML = '';
    for (let i = 0; i < player.maxShields; i++) {
      const pip = document.createElement('span');
      pip.className = `shield-pip ${i < player.shields ? 'active' : ''}`;
      shieldPipsEl.appendChild(pip);
    }

    weaponLvEl.textContent = player.overdrive > 0 ? 'OVERDRIVE' : `LV.${player.weaponLv}`;
    weaponLvEl.classList.toggle('overdrive', player.overdrive > 0);

    empCountEl.textContent = player.emp;
    empBtn.disabled = player.emp <= 0;

    if (activeBoss) {
      bossHpFillEl.style.width = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100)}%`;
    }
  }

  function syncTitleStats() {
    bestScoreTitleEl.textContent = bestScore.toLocaleString();
    bestWaveTitleEl.textContent = `Wave ${bestWave}`;
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
  }

  function startGame() {
    audio.init();
    titleOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    hudEl.classList.remove('hidden');
    empBtn.classList.remove('hidden');
    resetGame();
    state = 'playing';
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    pauseOverlay.classList.remove('hidden');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    pauseOverlay.classList.add('hidden');
    state = 'playing';
  }

  function returnHome() {
    state = 'title';
    pauseOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    hudEl.classList.add('hidden');
    empBtn.classList.add('hidden');
    bossHudEl.classList.add('hidden');
    bannerEl.classList.add('hidden');
    syncTitleStats();
    titleOverlay.classList.remove('hidden');
  }

  function endGame() {
    state = 'gameover';
    audio.explosion(true);
    spawnBurst(player.x, player.y, '#00f5ff', 42, 300);

    let isRecord = false;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('nv_best_score', String(bestScore));
      isRecord = true;
    }
    if (wave > bestWave) {
      bestWave = wave;
      localStorage.setItem('nv_best_wave', String(bestWave));
    }

    finalScoreEl.textContent = score.toLocaleString();
    finalWaveEl.textContent = `Wave ${wave}`;
    finalBestEl.textContent = bestScore.toLocaleString();
    newRecordBadge.classList.toggle('hidden', !isRecord);

    hudEl.classList.add('hidden');
    empBtn.classList.add('hidden');
    bossHudEl.classList.add('hidden');
    bannerEl.classList.add('hidden');
    gameOverOverlay.classList.remove('hidden');
  }

  // Update loop
  function update(rawDt) {
    const dt = Math.min(rawDt, 0.05) * (slowMoTimer > 0 ? 0.42 : 1);
    if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - rawDt);

    // Always animate background
    gridOffset = (gridOffset + dt * 95) % 48;
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }

    if (bannerTimer > 0) {
      bannerTimer -= rawDt;
      if (bannerTimer <= 0) bannerEl.classList.add('hidden');
    }

    if (state !== 'playing') return;

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - rawDt);
      if (shakeTime <= 0) shakeMag = 0;
    }

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        updateHud();
      }
    }

    // Keyboard movement fallback
    let kx = 0;
    let ky = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) kx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) kx += 1;
    if (keys['ArrowUp'] || keys['KeyW']) ky -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      const sp = 390;
      player.vx = (kx / len) * sp;
      player.x = clamp(player.x + player.vx * dt, 24, W - 24);
      player.y = clamp(player.y + (ky / len) * sp * dt, 76, H - 46);
    } else {
      player.vx *= 0.82;
    }
    player.bank += (clamp(player.vx / 260, -1, 1) - player.bank) * Math.min(1, dt * 14);

    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.overdrive > 0) {
      player.overdrive = Math.max(0, player.overdrive - dt);
      if (player.overdrive === 0) updateHud();
    }

    // Engine trail
    if (Math.random() < 0.75) {
      particles.push({
        x: player.x + rand(-5, 5),
        y: player.y + 18,
        vx: rand(-18, 18),
        vy: rand(90, 170),
        r: rand(1.6, 3.2),
        life: 0.2,
        maxLife: 0.2,
        color: player.overdrive > 0 ? '#ffd166' : '#ff2a85'
      });
    }

    // Auto-fire
    player.fireCd -= dt;
    const fireInterval = player.overdrive > 0 ? 0.085 : Math.max(0.115, 0.175 - player.weaponLv * 0.011);
    if (player.fireCd <= 0) {
      firePlayerWeapons();
      player.fireCd = fireInterval;
    }

    player.missileCd -= dt;
    if (player.weaponLv >= 4 && player.missileCd <= 0) {
      fireHomingMissiles();
      player.missileCd = player.overdrive > 0 ? 0.55 : 0.9;
    }

    // Wave spawning
    if (waveRemaining > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy();
        waveRemaining -= 1;
        spawnTimer = Math.max(0.32, 1.05 - wave * 0.045) * rand(0.75, 1.2);
      }
    } else if (enemies.length === 0) {
      waveCooldown += dt;
      if (waveCooldown >= 1.5) {
        startWave(wave + 1);
      }
    }

    // Update player bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (b.homing && enemies.length > 0) {
        let nearest = null;
        let bestDist = Infinity;
        for (const e of enemies) {
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = e;
          }
        }
        if (nearest) {
          const desiredX = ((nearest.x - b.x) / bestDist) * 520;
          const desiredY = ((nearest.y - b.y) / bestDist) * 520;
          b.vx += (desiredX - b.vx) * Math.min(1, dt * 7);
          b.vy += (desiredY - b.vy) * Math.min(1, dt * 7);
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.y < -30 || b.y > H + 30 || b.x < -30 || b.x > W + 30) {
        bullets.splice(i, 1);
        continue;
      }

      // Hit check
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        const dist = Math.hypot(e.x - b.x, e.y - b.y);
        if (dist < e.radius + b.r) {
          spawnBurst(b.x, b.y, b.color, 4, 95);
          damageEnemy(e, b.dmg, j);
          hit = true;
          break;
        }
      }
      if (hit) bullets.splice(i, 1);
    }

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.t += dt;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);

      if (e.type === 'scout') {
        e.y += e.speed * dt;
        e.x = clamp(e.baseX + Math.sin(e.t * e.freq + e.phase) * e.amp, 20, W - 20);
      } else if (e.type === 'striker') {
        e.y += e.speed * dt;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.y > 40 && e.y < H * 0.65) {
          const ang = Math.atan2(player.y - e.y, player.x - e.x);
          const sp = 235 + wave * 6;
          enemyBullets.push({ x: e.x, y: e.y + 12, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 5.5, color: '#ffb703' });
          e.fireTimer = Math.max(1.0, 2.0 - wave * 0.05);
        }
      } else if (e.type === 'splitter') {
        e.y += e.speed * dt;
        e.rot += dt * 2.5;
      } else if (e.type === 'mini') {
        e.x = clamp(e.x + e.vx * dt, 14, W - 14);
        e.vx *= 0.96;
        e.y += e.speed * dt;
      } else if (e.type === 'cruiser') {
        e.y += e.speed * dt;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.y > 30 && e.y < H * 0.6) {
          const baseAng = Math.atan2(player.y - e.y, player.x - e.x);
          const sp = 210 + wave * 5;
          [-0.26, 0, 0.26].forEach((offset) => {
            enemyBullets.push({
              x: e.x, y: e.y + 18,
              vx: Math.cos(baseAng + offset) * sp,
              vy: Math.sin(baseAng + offset) * sp,
              r: 6, color: '#c77dff'
            });
          });
          e.fireTimer = Math.max(1.2, 2.3 - wave * 0.05);
        }
      } else if (e.type === 'boss') {
        if (e.y < e.targetY) {
          e.y += 110 * dt;
        } else {
          e.x += e.vx * dt;
          if (e.x < 56 || e.x > W - 56) {
            e.vx *= -1;
            e.x = clamp(e.x, 56, W - 56);
          }
          e.phase = e.hp < e.maxHp * 0.5 ? 2 : 1;

          // Aimed volley
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            const ang = Math.atan2(player.y - e.y, player.x - e.x);
            const spread = e.phase === 2 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.22, 0, 0.22];
            const sp = e.phase === 2 ? 270 : 230;
            spread.forEach((off) => {
              enemyBullets.push({
                x: e.x, y: e.y + 28,
                vx: Math.cos(ang + off) * sp,
                vy: Math.sin(ang + off) * sp,
                r: 6.5, color: '#ff2a85'
              });
            });
            e.fireTimer = e.phase === 2 ? 0.95 : 1.35;
          }

          // Radial plasma ring
          e.radialTimer -= dt;
          if (e.radialTimer <= 0) {
            const count = e.phase === 2 ? 14 : 10;
            const rot = e.t;
            for (let k = 0; k < count; k++) {
              const a = rot + (k / count) * Math.PI * 2;
              enemyBullets.push({
                x: e.x, y: e.y + 8,
                vx: Math.cos(a) * 185,
                vy: Math.sin(a) * 185,
                r: 5.5, color: '#00f5ff'
              });
            }
            e.radialTimer = e.phase === 2 ? 2.4 : 3.3;
          }
        }
        bossHpFillEl.style.width = `${Math.max(0, (e.hp / e.maxHp) * 100)}%`;
      }

      // Collision with player
      if (Math.hypot(e.x - player.x, e.y - player.y) < e.radius + player.radius - 4) {
        damagePlayer(e.type === 'boss' ? 35 : 24);
        if (e.type !== 'boss') {
          spawnBurst(e.x, e.y, '#ff2a85', 14, 180);
          enemies.splice(i, 1);
          continue;
        }
      }

      if (e.type !== 'boss' && e.y > H + 50) {
        enemies.splice(i, 1);
      }
    }

    // Update enemy bullets
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.y > H + 20 || eb.y < -20 || eb.x < -20 || eb.x > W + 20) {
        enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(eb.x - player.x, eb.y - player.y) < eb.r + player.radius - 4) {
        enemyBullets.splice(i, 1);
        damagePlayer(18);
      }
    }

    // Update powerups (with gentle magnetic pull)
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.t += dt;
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 115 && dist > 1) {
        p.x += (dx / dist) * 260 * dt;
        p.y += (dy / dist) * 260 * dt;
      } else {
        p.y += p.vy * dt;
      }

      if (dist < p.radius + player.radius + 6) {
        applyPowerup(p);
        powerups.splice(i, 1);
        continue;
      }
      if (p.y > H + 30) powerups.splice(i, 1);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 8) + 180 * dt;
      sw.alpha = Math.max(0, 1 - sw.r / sw.maxR);
      if (sw.r >= sw.maxR) shockwaves.splice(i, 1);
    }

    // Floating texts
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }
  }

  // Render loop
  function render() {
    ctx.save();

    // Screen shake
    if (shakeTime > 0 && shakeMag > 0) {
      ctx.translate(rand(-shakeMag, shakeMag), rand(-shakeMag, shakeMag));
    }

    // Deep cyberpunk gradient background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#040611');
    bgGrad.addColorStop(0.6, '#080d22');
    bgGrad.addColorStop(1, '#120826');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle synthwave scrolling grid
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.065)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < W; x += 48) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = gridOffset; y < H; y += 48) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Stars
    for (const s of stars) {
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.hue;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Shockwaves
    for (const sw of shockwaves) {
      ctx.save();
      ctx.globalAlpha = sw.alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Powerups
    for (const p of powerups) {
      const meta = {
        weapon: { col: '#00f5ff', label: 'W' },
        shield: { col: '#00f5a0', label: 'S' },
        emp: { col: '#ff2a85', label: 'E' },
        overdrive: { col: '#ffd166', label: 'O' }
      }[p.kind];
      const pulse = 1 + Math.sin(p.t * 8) * 0.1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(pulse, pulse);
      ctx.shadowColor = meta.col;
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(8, 12, 30, 0.85)';
      ctx.strokeStyle = meta.col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = meta.col;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.label, 0, 1);
      ctx.restore();
    }

    // Player bullets
    for (const b of bullets) {
      ctx.save();
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = b.color;
      if (b.homing) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(b.x - b.r * 0.55, b.y - b.r * 2.2, b.r * 1.1, b.r * 4.4, 3);
        ctx.fill();
      }
      ctx.restore();
    }

    // Enemy bullets
    for (const eb of enemyBullets) {
      ctx.save();
      ctx.shadowColor = eb.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = eb.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Enemies
    for (const e of enemies) {
      drawEnemy(e);
    }

    // Player ship
    if (player && state !== 'gameover') {
      drawPlayer();
    }

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating score texts
    for (const ft of floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 8;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPlayer() {
    if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.bank * 0.22);

    // Shield halo
    if (player.shields > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 245, 160, 0.55)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#00f5a0';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 2, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Wings
    ctx.shadowColor = player.overdrive > 0 ? '#ffd166' : '#ff2a85';
    ctx.shadowBlur = 14;
    ctx.fillStyle = player.overdrive > 0 ? '#ffd166' : '#ff2a85';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(-22, 16);
    ctx.lineTo(-9, 19);
    ctx.lineTo(0, 10);
    ctx.lineTo(9, 19);
    ctx.lineTo(22, 16);
    ctx.closePath();
    ctx.fill();

    // Main hull
    ctx.shadowColor = '#00f5ff';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(-10, 14);
    ctx.lineTo(0, 21);
    ctx.lineTo(10, 14);
    ctx.closePath();
    ctx.fill();

    // Cockpit
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#060a1a';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(-4.5, 4);
    ctx.lineTo(0, 8);
    ctx.lineTo(4.5, 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const hitFlash = e.flash > 0;

    if (e.type === 'scout' || e.type === 'mini') {
      const s = e.type === 'mini' ? 0.72 : 1;
      ctx.scale(s, s);
      const col = hitFlash ? '#ffffff' : '#ff2a85';
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 17);
      ctx.lineTo(-15, -8);
      ctx.lineTo(0, -15);
      ctx.lineTo(15, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#090c1f';
      ctx.beginPath();
      ctx.arc(0, -2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'striker') {
      const col = hitFlash ? '#ffffff' : '#ffb703';
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.lineTo(-20, -12);
      ctx.lineTo(-7, -6);
      ctx.lineTo(0, -18);
      ctx.lineTo(7, -6);
      ctx.lineTo(20, -12);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'splitter') {
      ctx.rotate(e.rot || 0);
      const col = hitFlash ? '#ffffff' : '#ff4dff';
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = col;
      ctx.fillStyle = hitFlash ? '#ffffff' : 'rgba(255, 77, 255, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'cruiser') {
      const col = hitFlash ? '#ffffff' : '#b388ff';
      ctx.shadowColor = col;
      ctx.shadowBlur = 16;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(-26, 4);
      ctx.lineTo(-20, -22);
      ctx.lineTo(20, -22);
      ctx.lineTo(26, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#070a1c';
      ctx.beginPath();
      ctx.arc(0, 2, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#00f5ff';
      ctx.beginPath();
      ctx.arc(0, 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'boss') {
      const col = hitFlash ? '#ffffff' : e.phase === 2 ? '#ff2a85' : '#9d4edd';
      ctx.shadowColor = col;
      ctx.shadowBlur = 22;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 42);
      ctx.lineTo(-24, 24);
      ctx.lineTo(-48, 8);
      ctx.lineTo(-36, -30);
      ctx.lineTo(-14, -22);
      ctx.lineTo(0, -38);
      ctx.lineTo(14, -22);
      ctx.lineTo(36, -30);
      ctx.lineTo(48, 8);
      ctx.lineTo(24, 24);
      ctx.closePath();
      ctx.fill();

      // Core
      ctx.fillStyle = '#080b1d';
      ctx.beginPath();
      ctx.arc(0, 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = e.phase === 2 ? '#ffd166' : '#00f5ff';
      ctx.beginPath();
      ctx.arc(0, 2, 8 + Math.sin(e.t * 10) * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Pointer (touch + mouse) relative drag controls
  canvas.addEventListener('pointerdown', (ev) => {
    audio.init();
    if (state !== 'playing') return;

    const now = performance.now();
    if (now - lastTapTime < 280) {
      triggerEmp();
      lastTapTime = 0;
    } else {
      lastTapTime = now;
    }

    activePointerId = ev.pointerId;
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;
    canvas.setPointerCapture(ev.pointerId);
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (state !== 'playing' || ev.pointerId !== activePointerId || !player) return;
    const dx = ev.clientX - lastPointerX;
    const dy = ev.clientY - lastPointerY;
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;

    player.vx = dx * 28;
    player.x = clamp(player.x + dx * 1.15, 24, W - 24);
    player.y = clamp(player.y + dy * 1.15, 76, H - 46);
  });

  const endPointer = (ev) => {
    if (ev.pointerId === activePointerId) {
      activePointerId = null;
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // Keyboard controls
  window.addEventListener('keydown', (ev) => {
    keys[ev.code] = true;
    if (ev.code === 'Space') {
      ev.preventDefault();
      if (state === 'playing') triggerEmp();
    } else if (ev.code === 'Escape' || ev.code === 'KeyP') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    }
  });
  window.addEventListener('keyup', (ev) => {
    keys[ev.code] = false;
  });

  // UI buttons
  startBtn.addEventListener('click', startGame);
  resumeBtn.addEventListener('click', resumeGame);
  restartBtn.addEventListener('click', startGame);
  playAgainBtn.addEventListener('click', startGame);
  homeBtn.addEventListener('click', returnHome);
  pauseBtn.addEventListener('click', pauseGame);
  empBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerEmp();
  });
  muteBtn.addEventListener('click', () => {
    audio.init();
    const muted = audio.toggleMute();
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  // Auto-pause if app goes to background on mobile
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') {
      pauseGame();
    }
  });

  window.addEventListener('resize', resize);

  // Boot
  resize();
  initStars();
  syncTitleStats();

  let lastTime = performance.now();
  function frame(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
