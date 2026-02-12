const CONFIG = {
  cols: 10,
  rows: 15,
  colors: ['#ff4b6e', '#4fe3ff', '#ffd166', '#8eff6e', '#ae6eff', '#ff8f1f'],
  level: 1,
  maxMisses: 8,
};

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const levelEl = document.getElementById('level');
const nextColorBadge = document.getElementById('nextColorBadge');
const messageEl = document.getElementById('message');
const restartButton = document.getElementById('restartButton');
const audioToggle = document.getElementById('audioToggle');

const state = {
  grid: [],
  score: 0,
  combo: 0,
  misses: 0,
  isGameOver: false,
  audioEnabled: true,
  cannonAngle: -Math.PI / 2,
  nextColor: null,
  shots: [],
  particles: [],
  touchActive: false,
};

const yandexBridge = {
  showInterstitial() {
    console.info('[ads] Interstitial placeholder');
  },
  showRewarded(reason) {
    console.info('[ads] Rewarded placeholder:', reason);
  },
  track(event, payload = {}) {
    console.info('[analytics]', event, payload);
  },
};

function initGrid() {
  const activeColors = CONFIG.colors.slice(0, Math.min(3 + CONFIG.level, CONFIG.colors.length));
  state.grid = Array.from({ length: CONFIG.rows }, (_, row) =>
    Array.from({ length: CONFIG.cols }, () => {
      if (row < 6 + Math.floor(CONFIG.level / 4)) {
        return activeColors[Math.floor(Math.random() * activeColors.length)];
      }
      return null;
    }),
  );
}

function resetGame() {
  state.score = 0;
  state.combo = 0;
  state.misses = 0;
  state.isGameOver = false;
  state.shots = [];
  state.particles = [];
  initGrid();
  prepareNextColor();
  messageEl.classList.add('hidden');
  updateHud();
  yandexBridge.track('session_start', { level: CONFIG.level });
}

function prepareNextColor() {
  const available = CONFIG.colors.slice(0, Math.min(3 + CONFIG.level, CONFIG.colors.length));
  state.nextColor = available[Math.floor(Math.random() * available.length)];
  nextColorBadge.style.background = state.nextColor;
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  comboEl.textContent = `x${state.combo}`;
  levelEl.textContent = String(CONFIG.level);
}

function endGame(win) {
  state.isGameOver = true;
  messageEl.classList.remove('hidden');
  messageEl.innerHTML = win ? 'Победа! 🎉' : 'Поражение 😵<br/>Попробуйте снова';
  yandexBridge.track(win ? 'level_complete' : 'level_fail', {
    level: CONFIG.level,
    score: state.score,
  });
}

function getCellSize() {
  return {
    w: canvas.width / CONFIG.cols,
    h: canvas.height / CONFIG.rows,
  };
}

function spawnShot(targetX, targetY) {
  if (state.isGameOver) return;
  const originX = canvas.width / 2;
  const originY = canvas.height - 24;
  const angle = Math.atan2(targetY - originY, targetX - originX);
  if (angle > -0.08) return;

  state.cannonAngle = angle;
  state.shots.push({
    x: originX,
    y: originY,
    vx: Math.cos(angle) * 7,
    vy: Math.sin(angle) * 7,
    color: state.nextColor,
    radius: 9,
  });
  prepareNextColor();
}

function spawnParticles(x, y, color) {
  for (let i = 0; i < 14; i += 1) {
    state.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 3,
      vy: (Math.random() - 0.5) * 3,
      life: 22 + Math.random() * 10,
      color,
    });
  }
}

function updateShots() {
  const { w, h } = getCellSize();

  state.shots = state.shots.filter((shot) => {
    shot.x += shot.vx;
    shot.y += shot.vy;

    if (shot.x < shot.radius || shot.x > canvas.width - shot.radius) {
      shot.vx *= -1;
    }

    if (shot.y < 0) return false;

    const col = Math.floor(shot.x / w);
    const row = Math.floor(shot.y / h);

    if (row >= 0 && row < CONFIG.rows && col >= 0 && col < CONFIG.cols && state.grid[row][col]) {
      if (state.grid[row][col] === shot.color) {
        state.grid[row][col] = null;
        state.combo += 1;
        state.score += 10 * Math.max(1, state.combo);
        spawnParticles((col + 0.5) * w, (row + 0.5) * h, shot.color);
      } else {
        state.combo = 0;
        state.misses += 1;
      }
      updateHud();
      return false;
    }

    return shot.y < canvas.height + 20;
  });
}

function updateParticles() {
  state.particles = state.particles.filter((p) => {
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 1;
    return p.life > 0;
  });
}

function dropRowsOnPressure() {
  if (state.misses < CONFIG.maxMisses) return;
  state.misses = 0;
  state.grid.pop();
  state.grid.unshift(Array.from({ length: CONFIG.cols }, () => CONFIG.colors[Math.floor(Math.random() * (3 + Math.floor(CONFIG.level / 3)))]));
}

function checkState() {
  const remaining = state.grid.flat().filter(Boolean).length;
  if (remaining === 0) {
    CONFIG.level += 1;
    yandexBridge.showInterstitial();
    resetGame();
    return;
  }

  const bottomHasBlocks = state.grid[CONFIG.rows - 1].some(Boolean);
  if (bottomHasBlocks) {
    endGame(false);
  }
}

function drawGrid() {
  const { w, h } = getCellSize();
  for (let r = 0; r < CONFIG.rows; r += 1) {
    for (let c = 0; c < CONFIG.cols; c += 1) {
      const color = state.grid[r][c];
      const x = c * w;
      const y = r * h;

      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.strokeRect(x, y, w, h);

      if (color) {
        const pad = Math.min(w, h) * 0.14;
        ctx.fillStyle = color;
        ctx.fillRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
      }
    }
  }
}

function drawCannon() {
  const x = canvas.width / 2;
  const y = canvas.height - 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(state.cannonAngle + Math.PI / 2);
  ctx.fillStyle = '#d8e2ff';
  ctx.fillRect(-6, -36, 12, 36);
  ctx.restore();

  ctx.beginPath();
  ctx.fillStyle = '#e9efff';
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fill();
}

function drawShots() {
  for (const shot of state.shots) {
    ctx.beginPath();
    ctx.fillStyle = shot.color;
    ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / 30);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 4, 4);
    ctx.globalAlpha = 1;
  }
}

function gameLoop() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!state.isGameOver) {
    updateShots();
    updateParticles();
    dropRowsOnPressure();
    checkState();
  }

  drawGrid();
  drawCannon();
  drawShots();
  drawParticles();
  requestAnimationFrame(gameLoop);
}

function pointerFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const clientX = event.touches ? event.touches[0].clientX : event.clientX;
  const clientY = event.touches ? event.touches[0].clientY : event.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  const p = pointerFromEvent(event);
  state.touchActive = true;
  spawnShot(p.x, p.y);
});

canvas.addEventListener('pointermove', (event) => {
  if (!state.touchActive) return;
  const p = pointerFromEvent(event);
  spawnShot(p.x, p.y);
});

window.addEventListener('pointerup', () => {
  state.touchActive = false;
});

restartButton.addEventListener('click', resetGame);
audioToggle.addEventListener('click', () => {
  state.audioEnabled = !state.audioEnabled;
  audioToggle.textContent = state.audioEnabled ? '🔊' : '🔇';
});

resetGame();
gameLoop();
