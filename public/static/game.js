// Santa Barbara State Street - surf platformer
// Internal resolution 320x180, scaled up with pixelated rendering.
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const W = 320;
  const H = 180;
  const GROUND = 150;          // y of the sidewalk surface
  const TILE = 320;            // scenery and platforms repeat every TILE pixels
  const GRAVITY = 0.28;
  const MAX_FALL = 5.5;
  const RUN_SPEED = 1.5;
  const JUMP_VELOCITY = -5.4;
  const JUMP_BUFFER_FRAMES = 6;
  const COYOTE_FRAMES = 5;
  const THROW_COOLDOWN_FRAMES = 15; // 0.25 s at 60 FPS
  const MAX_BOARDS = 6;
  const STEP = 1000 / 60;

  const JEANS = '#3b6ea8';
  const JEANS_SHADE = '#244a78';
  const SANDAL = '#3a2a20';
  const BOARD = '#1f6fd1';
  const SKIN = '#e0a074';

  // Walkable surfaces, positioned inside one TILE-wide section.
  const PLATFORMS = [
    { type: 'awning',  x: 10,  y: 112, w: 90 },
    { type: 'balcony', x: 120, y: 100, w: 72 },
    { type: 'planter', x: 136, y: 138, w: 44 },
    { type: 'awning',  x: 222, y: 112, w: 88 },
    { type: 'balcony', x: 246, y: 80,  w: 50 },
  ];

  const BUILDINGS = [
    { x: 0,   w: 106, wall: '#f1e6cf', label: 'SURF' },
    { x: 106, w: 108, wall: '#e8d4ae', label: 'CAFE' },
    { x: 214, w: 106, wall: '#f6efe0', label: 'BOOKS' },
  ];

  // Surfer sprite, facing right. 12 x 15 pixels. Legs and board are drawn in code.
  const PAL = { d: '#c48a1e', h: '#f2c94c', k: SKIN, K: '#b87850', e: '#1b1b1b' };
  const SPRITE = [
    '..dhhhhhhd..',
    '.dhhhhhhhhd.',
    '.hhhhhhhhhh.',
    'dhhkkkkkkhhd',
    'dhkkekkekhhd',
    'dhkkkkkkkkhd',
    '.hkkkKKkkkh.',
    '..hkkkkkkh..',
    '...kkkkkk...',
    '.kkkkkkkkkk.',
    'kKkkkkkkkkKk',
    'kkkKkkkkKkkk',
    'kkkKkkkkKkkk',
    'kkkkKkkKkkkk',
    '.kkkkKKkkkk.',
  ].map((r) => r.padEnd(12, '.'));

  // ---------- state ----------
  const player = { x: 40, y: GROUND, vx: 0, vy: 0, onGround: true, facing: 1 };
  let boards = [];
  let camX = 0;
  let walkT = 0;
  let coyote = 0;
  let jumpBuffer = 0;
  let throwCooldown = 0;
  let throwPose = 0;
  let jumpQueued = false;
  let throwQueued = false;
  const keys = new Set();

  // ---------- input ----------
  addEventListener('keydown', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyW' || e.code === 'Space') jumpQueued = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.focus();
    throwQueued = true;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- helpers ----------
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const label = (t, x, y, c) => {
    ctx.fillStyle = c;
    ctx.font = '6px monospace';
    ctx.fillText(t, Math.round(x), Math.round(y));
  };

  function solidsAround(a, b) {
    const out = [];
    const k0 = Math.floor(a / TILE) - 1;
    const k1 = Math.floor(b / TILE) + 1;
    for (let k = k0; k <= k1; k++) {
      for (const p of PLATFORMS) {
        out.push({ x: k * TILE + p.x, y: p.y, w: p.w, type: p.type });
      }
    }
    return out;
  }

  // ---------- scenery ----------
  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#5fb6e8');
    g.addColorStop(0.6, '#bfe6f7');
    g.addColorStop(1, '#f9d9b0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Periodic mountain silhouettes (Santa Ynez range), parallax layers.
  function drawMountains(cam) {
    const layers = [
      { par: 0.2, base: 90, color: '#b7a6d6', amp: 10 },
      { par: 0.45, base: 110, color: '#8f7fb8', amp: 7 },
    ];
    for (const L of layers) {
      const off = cam * L.par;
      for (let sx = 0; sx < W; sx++) {
        const t = ((sx + off) / TILE) * Math.PI * 2;
        const h = Math.round(L.base + L.amp * Math.sin(t) + 4 * Math.sin(2 * t + 0.7) + 2 * Math.sin(3 * t + 2));
        rect(sx, h, 1, H - h, L.color);
      }
    }
  }

  function palm(x, base) {
    for (let i = 0; i <= 46; i++) {
      const tx = Math.round(x + Math.sin(i * 0.09) * 3);
      rect(tx, base - i, 1, 1, '#7a5230');
      rect(tx + 1, base - i, 1, 1, '#5c3b22');
    }
    const topX = x + 3;
    const topY = base - 46;
    const dirs = [[-1, -0.9], [-1, -0.3], [-0.6, -1], [0.6, -1], [1, -0.3], [1, -0.9]];
    for (const [dx, dy] of dirs) {
      for (let i = 1; i <= 9; i++) {
        const fx = Math.round(topX + dx * i);
        const fy = Math.round(topY + dy * i + i * i * 0.07);
        rect(fx, fy, 1, 1, i > 6 ? '#3f9b4a' : '#2f7d3a');
        rect(fx, fy + 1, 1, 1, '#245f2c');
      }
    }
  }

  function heater(x) {
    rect(x - 3, 122, 7, 2, 'rgba(255,170,60,0.25)');
    rect(x, 128, 1, 22, '#333');
    rect(x - 2, 125, 5, 3, '#555');
    rect(x - 2, 124, 5, 1, '#ffb347');
  }

  function cafeTable(x) {
    for (let j = 0; j < 6; j++) {
      rect(x + 5 - j, 124 + j, 2 + j * 2, 1, j % 2 ? '#fff' : '#c0392b');
    }
    rect(x + 5, 130, 1, 19, '#333');
    rect(x + 2, 140, 8, 1, '#3b2a1e');
    rect(x - 6, 143, 4, 1, '#3b2a1e');
    rect(x - 6, 144, 1, 6, '#3b2a1e');
    rect(x + 12, 143, 4, 1, '#3b2a1e');
    rect(x + 15, 144, 1, 6, '#3b2a1e');
  }

  function drawTile(ox) {
    for (const b of BUILDINGS) {
      const x = ox + b.x;
      rect(x, 22, b.w, GROUND - 22, b.wall);
      rect(x, 18, b.w, 6, '#b8553a');
      for (let i = 0; i < b.w; i += 4) rect(x + i, 18, 1, 6, '#8e3d28');
      rect(x, 24, b.w, 1, '#d9c7a4');

      for (const wx of [10, b.w - 24]) {
        rect(x + wx, 50, 14, 22, '#5a3b26');
        rect(x + wx + 2, 52, 10, 18, '#3e5f7a');
        rect(x + wx + 3, 53, 3, 8, '#9fc3da');
      }

      rect(x + 6, 104, b.w - 12, 7, '#2b2b2b');
      label(b.label, x + 9, 110, '#f4e3a1');

      rect(x + 4, 120, b.w - 8, GROUND - 120, '#2f3b45');
      rect(x + 6, 122, b.w - 12, GROUND - 122, '#d9a25e');
      const inner = b.w - 12;
      rect(x + 6 + Math.round(inner / 3), 122, 1, GROUND - 122, '#2f3b45');
      rect(x + 6 + Math.round((2 * inner) / 3), 122, 1, GROUND - 122, '#2f3b45');
      rect(x + b.w / 2 - 4, 126, 8, 24, '#6b4226');
    }

    // Sidewalk with brick pattern
    rect(ox, GROUND, TILE, H - GROUND, '#d9a27a');
    rect(ox, GROUND, TILE, 1, '#f5cfa6');
    rect(ox, GROUND + 1, TILE, 1, '#8a5a3b');
    for (let row = 0; row < 4; row++) {
      const y = GROUND + 4 + row * 7;
      rect(ox, y, TILE, 1, '#b77e5a');
      for (let i = (row % 2) * 8; i < TILE; i += 16) rect(ox + i, y, 1, 7, '#b77e5a');
    }

    // Street furniture and trees
    palm(ox + 106, GROUND);
    palm(ox + 300, GROUND);
    heater(ox + 62);
    heater(ox + 190);
    cafeTable(ox + 28);
    cafeTable(ox + 262);
  }

  function drawPlatform(p, cam) {
    const x = p.x - cam;
    if (x > W || x + p.w < 0) return;
    if (p.type === 'awning') {
      for (let i = 0; i < p.w; i += 4) {
        const c = (i / 4) % 2 ? '#f4f4f4' : '#2e8b57';
        rect(x + i, p.y, 4, 4, c);
        rect(x + i, p.y + 4, 4, 2, c);
      }
      rect(x, p.y + 6, p.w, 1, '#1f5c3a');
    } else if (p.type === 'balcony') {
      rect(x, p.y, p.w, 4, '#c8b89a');
      rect(x, p.y + 4, p.w, 2, '#9c8b6e');
      rect(x, p.y - 6, p.w, 1, '#2b2b2b');
      for (let i = 0; i < p.w; i += 4) rect(x + i, p.y - 6, 1, 6, '#2b2b2b');
    } else if (p.type === 'planter') {
      rect(x, p.y + 2, p.w, 10, '#8a5a3b');
      rect(x, p.y + 2, p.w, 1, '#6b4226');
      for (let i = 0; i < p.w; i += 6) {
        rect(x + i - 1, p.y - 4, 8, 4, '#3f7d3a');
        rect(x + i, p.y - 5, 5, 1, '#5aa552');
      }
    }
  }

  function drawBoard(b, cam) {
    ctx.save();
    ctx.translate(Math.round(b.x - cam), Math.round(b.y));
    ctx.rotate(b.angle);
    rect(-8, -2, 16, 4, BOARD);
    rect(-8, -1, 16, 1, '#ffffff');
    rect(6, -2, 2, 4, '#7fb6ff');
    rect(-2, 2, 4, 2, '#222');
    ctx.restore();
  }

  function drawPlayer(cam) {
    const cx = Math.round(player.x + 5 - cam);
    const fy = Math.round(player.y);
    const walking = player.onGround && Math.abs(player.vx) > 0;
    const stride = walking ? Math.round(Math.sin(walkT) * 2) : 0;
    const spread = player.onGround ? 0 : 2;
    const leftX = -4 + stride - spread;
    const rightX = -stride + spread;

    ctx.save();
    ctx.translate(cx, fy);
    ctx.scale(player.facing, 1);

    // Legs and sandals
    rect(leftX, -10, 4, 9, JEANS);
    rect(leftX, -10, 1, 9, JEANS_SHADE);
    rect(rightX, -10, 4, 9, JEANS);
    rect(rightX, -10, 1, 9, JEANS_SHADE);
    rect(leftX - 1, -1, 5, 1, SANDAL);
    rect(rightX - 1, -1, 5, 1, SANDAL);

    // Waistband and belt
    rect(-5, -11, 10, 2, JEANS);
    rect(-5, -11, 10, 1, '#222');

    // Shirtless torso and head (sprite)
    for (let r = 0; r < SPRITE.length; r++) {
      const row = SPRITE[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        rect(-6 + c, -26 + r, 1, 1, PAL[ch]);
      }
    }

    // Surfboard held upright in front
    rect(7, -24, 3, 20, BOARD);
    rect(8, -24, 1, 20, '#ffffff');
    rect(7, -6, 3, 1, '#222');
    rect(6, -14, 3, 3, SKIN);

    // Arm extended during throw
    if (throwPose > 0) rect(5, -18, 7, 2, SKIN);

    ctx.restore();
  }

  function drawHUD() {
    const ready = throwCooldown === 0;
    rect(4, 4, 40, 3, 'rgba(0,0,0,0.45)');
    const fill = Math.round(40 * (1 - throwCooldown / THROW_COOLDOWN_FRAMES));
    rect(4, 4, fill, 3, ready ? '#7CFC7C' : '#ffb347');
  }

  // ---------- simulation ----------
  function moveVertical() {
    const prevY = player.y;
    player.vy = Math.min(player.vy + GRAVITY, MAX_FALL);
    player.y += player.vy;
    player.onGround = false;
    if (player.vy >= 0) {
      if (player.y >= GROUND) {
        player.y = GROUND;
        player.vy = 0;
        player.onGround = true;
        return;
      }
      for (const s of solidsAround(player.x, player.x + 10)) {
        if (player.x + 10 > s.x && player.x < s.x + s.w && prevY <= s.y && player.y >= s.y) {
          player.y = s.y;
          player.vy = 0;
          player.onGround = true;
          break;
        }
      }
    }
  }

  function throwBoard() {
    boards.push({
      x: player.x + 5 + player.facing * 9,
      y: player.y - 14,
      vx: player.facing * 3.8 + player.vx * 0.5,
      vy: -2.2,
      angle: 0,
      spin: player.facing * 0.2,
      bounces: 0,
      life: 0,
    });
    if (boards.length > MAX_BOARDS) boards.shift();
    throwPose = 10;
  }

  function updateBoards() {
    for (const b of boards) {
      b.life++;
      const prevY = b.y;
      b.vy += 0.18;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.995;
      b.angle += b.spin;

      let landed = false;
      if (b.vy > 0) {
        if (b.y + 3 >= GROUND && prevY + 3 <= GROUND) {
          b.y = GROUND - 3;
          landed = true;
        } else {
          for (const s of solidsAround(b.x - 4, b.x + 4)) {
            if (b.x + 4 > s.x && b.x - 4 < s.x + s.w && prevY + 3 <= s.y && b.y + 3 >= s.y) {
              b.y = s.y - 3;
              landed = true;
              break;
            }
          }
        }
      }
      if (landed) {
        b.vy = -b.vy * 0.45;
        if (Math.abs(b.vy) < 0.8) b.vy = 0;
        b.vx *= 0.8;
        b.spin *= 0.6;
        b.bounces++;
      }
    }
    boards = boards.filter(
      (b) => b.life < 300 && b.bounces < 4 && b.x > camX - 120 && b.x < camX + W + 200
    );
  }

  function update() {
    const move = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    player.vx = move * RUN_SPEED;
    if (move) player.facing = move;
    player.x = Math.max(0, player.x + player.vx);

    if (jumpQueued) {
      jumpBuffer = JUMP_BUFFER_FRAMES;
      jumpQueued = false;
    }
    if (jumpBuffer > 0) jumpBuffer--;
    if (jumpBuffer > 0 && (player.onGround || coyote > 0)) {
      player.vy = JUMP_VELOCITY;
      player.onGround = false;
      jumpBuffer = 0;
      coyote = 0;
    }

    moveVertical();
    coyote = player.onGround ? COYOTE_FRAMES : Math.max(0, coyote - 1);

    if (player.onGround && move) walkT += 0.35;

    if (throwCooldown > 0) throwCooldown--;
    if (throwQueued && throwCooldown === 0) {
      throwBoard();
      throwCooldown = THROW_COOLDOWN_FRAMES;
    }
    throwQueued = false;
    if (throwPose > 0) throwPose--;

    updateBoards();

    const target = Math.max(0, player.x - 120);
    camX += (target - camX) * 0.2;
  }

  // ---------- render ----------
  function render() {
    const cam = Math.round(camX);
    drawSky();
    drawMountains(cam);
    const k0 = Math.floor(cam / TILE);
    const k1 = Math.floor((cam + W) / TILE);
    for (let k = k0; k <= k1; k++) drawTile(k * TILE - cam);
    for (const p of solidsAround(cam, cam + W)) drawPlatform(p, cam);
    for (const b of boards) drawBoard(b, cam);
    drawPlayer(cam);
    drawHUD();
  }

  // ---------- loop ----------
  let last = performance.now();
  let acc = 0;
  function loop(now) {
    acc += Math.min(now - last, 100);
    last = now;
    while (acc >= STEP) {
      update();
      acc -= STEP;
    }
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
