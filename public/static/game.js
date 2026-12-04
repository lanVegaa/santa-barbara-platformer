// Santa Barbara State Street - surf platformer
// Internal resolution 480x270, displayed at 2x with pixelated rendering.
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // ---------- constants ----------
  const W = 480;
  const H = 270;
  const GROUND = 212;          // sidewalk surface
  const SEG = 960;             // the city repeats every SEG px (two blocks)
  const STEP = 1000 / 60;
  const S = 1.5;               // physics scale relative to the 320x180 prototype

  const GRAVITY = 0.28 * S;
  const MAX_FALL = 5.5 * S;
  const RUN_SPEED = 1.5 * S;
  const JUMP_VELOCITY = -5.4 * S;
  const JUMP_BUFFER_FRAMES = 6;
  const COYOTE_FRAMES = 5;
  const THROW_COOLDOWN_FRAMES = 15;   // 0.25 s at 60 FPS
  const THROW_RELEASE = 6;            // frame of the throw animation when the board leaves the hand
  const THROW_SPEED = 4.4 * S;
  const BOARD_GRAVITY = 0.18 * S;
  const MAX_BOARDS = 8;
  const MAX_LIVES = 3;
  const INVULN_FRAMES = 90;
  const CAM_LEAD = 170;

  const COL = {
    jeans: '#3b6ea8',
    jeansDark: '#244a78',
    jeansLight: '#5b8bc4',
    sandal: '#3a2a20',
    board: '#1f6fd1',
    skin: '#e0a074',
    robberPants: '#2a2a35',
    robberShoe: '#0d0d0d',
  };

  // Clothing and board colours share one basic palette. custom holds the chosen index for each item.
  const PALETTE = [
    { name: 'White', hex: '#ece9df' },
    { name: 'Black', hex: '#222326' },
    { name: 'Gray', hex: '#7d828c' },
    { name: 'Navy', hex: '#22315c' },
    { name: 'Denim', hex: '#3b6ea8' },
    { name: 'Blue', hex: '#2f6fd0' },
    { name: 'Red', hex: '#c83c3c' },
    { name: 'Green', hex: '#2f7a46' },
    { name: 'Yellow', hex: '#f0c33c' },
  ];
  const HAT_STYLES = ['None', 'Sombrero', 'Forward Cap', 'Backward Cap'];
  const SHIRT_STYLES = ['Shirtless', 'Tee', 'Long Sleeve', 'Hoodie'];
  const LEG_STYLES = ['Jeans', 'Shorts', 'Sport Shorts'];
  const ITEM_COUNT = {
    hat: HAT_STYLES.length, hatColor: PALETTE.length,
    shirt: SHIRT_STYLES.length, shirtColor: PALETTE.length,
    legs: LEG_STYLES.length, legsColor: PALETTE.length,
    boardColor: PALETTE.length,
  };
  const custom = { hat: 0, hatColor: 1, shirt: 0, shirtColor: 1, legs: 0, legsColor: 4, boardColor: 5 };
  const boardHex = () => PALETTE[custom.boardColor].hex;
  // Lit, base, shadow and deep tones for a colour. amt shifts the whole set (negative is darker).
  function tones(hex, amt = 0) {
    return { base: shade(hex, amt), light: shade(hex, amt + 30), shade: shade(hex, amt - 22), deep: shade(hex, amt - 45) };
  }

  // Platforms in one SEG-wide section. Standing height is p.y.
  const PLATFORMS = [
    { type: 'awning',  x: 14,  y: 146, w: 92, c1: '#2e7d4f', c2: '#f4f1e8' },
    { type: 'balcony', x: 150, y: 126, w: 96 },
    { type: 'planter', x: 296, y: 186, w: 56 },
    { type: 'awning',  x: 384, y: 146, w: 88, c1: '#c94f5a', c2: '#f7e6d0' },
    { type: 'awning',  x: 496, y: 150, w: 78, c1: '#2e7d4f', c2: '#f4f1e8' },
    { type: 'planter', x: 648, y: 186, w: 52 },
    { type: 'balcony', x: 706, y: 126, w: 104 },
    { type: 'awning',  x: 842, y: 146, w: 92, c1: '#8b2d3a', c2: '#f0e6d2' },
  ];

  // ---------- helpers ----------
  // Seeded RNG for decoration so the city looks the same every load.
  let rngState = 20260;
  function rnd() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const fr = (c, x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const makeLayer = (w, h) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  };
  const shade = (hex, amt) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const f = (v) => Math.max(0, Math.min(255, v + amt));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  };
  const speckle = (c, x, y, w, h, color, density) => {
    c.fillStyle = color;
    const n = Math.round(w * h * density);
    for (let i = 0; i < n; i++) c.fillRect(Math.round(x + rnd() * w), Math.round(y + rnd() * h), 1, 1);
  };
  const blob = (c, cx, cy, r, color) => {
    c.fillStyle = color;
    for (let dy = -Math.round(r); dy <= Math.round(r); dy++) {
      const half = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
      c.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1);
    }
  };
  const spriteCanvas = (rows, pal) => {
    const width = 16;
    const cv = makeLayer(width, rows.length);
    const cc = cv.getContext('2d');
    rows.forEach((row, y) => {
      const padded = row.padEnd(width, '.');
      for (let x = 0; x < width; x++) {
        const col = pal[padded[x]];
        if (col) fr(cc, x, y, 1, 1, col);
      }
    });
    return cv;
  };

  function solidsAround(a, b) {
    const out = [];
    const k0 = Math.floor(a / SEG) - 1;
    const k1 = Math.floor(b / SEG) + 1;
    for (let k = k0; k <= k1; k++) {
      for (const p of LEVELS[state.level].platforms) out.push({ x: k * SEG + p.x, y: p.y, w: p.w });
    }
    return out;
  }

  function landingSolid(x, prevY, y) {
    for (const s of solidsAround(x - 6, x + 6)) {
      if (x + 6 > s.x && x - 6 < s.x + s.w && prevY + 3 <= s.y && y + 3 >= s.y) return s;
    }
    return null;
  }

  // ---------- architecture primitives ----------
  function facade(c, x, w, top, wall, trim) {
    fr(c, x, top, w, GROUND - top, wall);
    speckle(c, x, top + 4, w, GROUND - top - 4, shade(wall, -22), 0.05);
    speckle(c, x, top + 4, w, GROUND - top - 4, shade(wall, 12), 0.03);
    fr(c, x, GROUND - 8, w, 8, shade(wall, -38));
    fr(c, x, top, w, 3, trim);
    fr(c, x, top + 3, w, 2, shade(trim, -30));
  }

  function tileRoof(c, x, y, w) {
    fr(c, x, y, w, 8, '#a94a34');
    for (let i = x; i < x + w; i += 5) fr(c, i, y, 1, 8, '#6e2c1f');
    for (let i = x + 2; i < x + w; i += 5) fr(c, i, y + 1, 1, 2, '#d9775a');
    fr(c, x, y + 8, w, 2, '#6e2c1f');
  }

  // Arched Spanish-style window with a stone surround.
  function arch(c, x, y, w, h, glass = '#8fc6e0') {
    fr(c, x - 2, y - 2, w + 4, h + 4, '#efe6d2');
    fr(c, x, y, w, h, '#3d2716');
    const iw = w - 4;
    const ih = h - 4;
    const steps = [3, 2, 1];
    for (let r = 0; r < ih; r++) {
      const inset = r < steps.length ? steps[r] : 0;
      const col = r < ih * 0.5 ? glass : shade(glass, -35);
      fr(c, x + 2 + inset, y + 2 + r, iw - inset * 2, 1, col);
    }
    fr(c, x + Math.floor(w / 2), y + 2, 1, ih, '#3d2716');
    fr(c, x + 2, y + 2 + Math.floor(ih * 0.55), iw, 1, '#3d2716');
    fr(c, x + 4, y + 5, 1, Math.floor(ih * 0.35), '#eaf8ff');
  }

  // Rectangular shop window with mullion and sill.
  function win(c, x, y, w, h, glass = '#8fc6e0') {
    fr(c, x - 2, y - 2, w + 4, h + 4, '#efe6d2');
    fr(c, x, y, w, h, '#3d2716');
    fr(c, x + 2, y + 2, w - 4, h - 4, glass);
    fr(c, x + 2, y + 2, w - 4, Math.floor((h - 4) * 0.4), shade(glass, 25));
    fr(c, x + Math.floor(w / 2), y + 2, 1, h - 4, '#3d2716');
    fr(c, x + 2, y + Math.floor(h / 2), w - 4, 1, '#3d2716');
    fr(c, x + 3, y + h + 1, w - 2, 2, '#c9bca0');
  }

  function sign(c, x, y, w, text, bg, fg) {
    fr(c, x, y, w, 12, bg);
    fr(c, x, y, w, 1, shade(bg, 30));
    c.font = 'bold 8px monospace';
    c.textAlign = 'left';
    c.fillStyle = fg;
    c.fillText(text, x + 4, y + 9);
  }

  function stringLights(c, x1, x2, y, sag) {
    for (let x = x1; x <= x2; x++) {
      const t = (x - x1) / (x2 - x1);
      const yy = Math.round(y + sag * 4 * t * (1 - t));
      fr(c, x, yy, 1, 1, '#2a2a2a');
      if ((x - x1) % 9 === 0) {
        blob(c, x, yy + 2, 3, 'rgba(255,214,120,0.25)');
        fr(c, x, yy + 2, 2, 2, '#ffe08a');
      }
    }
  }

  function umbrella(c, x, base, c1, c2) {
    fr(c, x, base - 46, 1, 46, '#222');
    for (let dy = 0; dy < 11; dy++) {
      const half = 3 + Math.round(dy * 1.9);
      const y = base - 48 + dy;
      for (let sx = -half; sx < half; sx += 4) {
        fr(c, x + sx, y, 4, 1, Math.floor((sx + half) / 4) % 2 ? c2 : c1);
      }
    }
    fr(c, x - 1, base - 49, 3, 2, '#222');
    fr(c, x - 7, base - 20, 15, 2, '#f4f1ea');
    fr(c, x, base - 18, 1, 18, '#222');
    fr(c, x - 9, base - 12, 5, 2, '#222');
    fr(c, x - 9, base - 22, 1, 10, '#222');
    fr(c, x + 6, base - 12, 5, 2, '#222');
    fr(c, x + 10, base - 22, 1, 10, '#222');
  }

  function fence(c, x, len) {
    fr(c, x, GROUND - 20, len, 2, '#171717');
    fr(c, x, GROUND - 6, len, 1, '#171717');
    for (let i = 0; i < len; i += 4) {
      fr(c, x + i, GROUND - 22, 1, 18, '#1a1a1a');
      fr(c, x + i, GROUND - 22, 2, 1, '#2d2d2d');
    }
  }

  function lamp(c, x) {
    fr(c, x - 1, GROUND - 74, 3, 74, '#1d1d1d');
    fr(c, x - 4, GROUND - 4, 9, 4, '#1d1d1d');
    fr(c, x - 4, GROUND - 82, 9, 2, '#1d1d1d');
    fr(c, x - 3, GROUND - 80, 7, 6, '#2b2b2b');
    fr(c, x - 2, GROUND - 79, 5, 4, '#ffe29a');
    blob(c, x, GROUND - 77, 16, 'rgba(255,220,140,0.14)');
  }

  // Green Old Town clock on an ornate pole, like the reference photo.
  function clockTower(c, x) {
    const base = GROUND;
    fr(c, x - 2, base - 80, 5, 80, '#1f3a2e');
    fr(c, x - 6, base - 6, 13, 6, '#1f3a2e');
    fr(c, x - 23, base - 100, 47, 16, '#efe2b8');
    fr(c, x - 23, base - 100, 47, 2, '#1f3a2e');
    c.font = 'bold 8px monospace';
    c.fillStyle = '#1f3a2e';
    c.fillText('OLD TOWN', x - 19, base - 89);
    const cy = base - 66;
    c.fillStyle = '#1f3a2e';
    c.beginPath();
    c.arc(x + 0.5, cy, 14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff6df';
    c.beginPath();
    c.arc(x + 0.5, cy, 11.5, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      fr(c, x + 0.5 + Math.cos(a) * 9.5, cy + Math.sin(a) * 9.5, 1, 1, '#1b1b1b');
    }
    c.strokeStyle = '#1b1b1b';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x + 0.5, cy);
    c.lineTo(x + 0.5, cy - 7);
    c.moveTo(x + 0.5, cy);
    c.lineTo(x + 5, cy + 2);
    c.stroke();
  }

  function palm(c, x, base, height, lean) {
    for (let i = 0; i < height; i++) {
      const t = i / height;
      const tx = Math.round(x + lean * t * t * 16);
      fr(c, tx, base - i, 4, 1, i % 6 === 0 ? '#5c3b22' : '#8a5f36');
      fr(c, tx + 3, base - i, 1, 1, '#4a2f1b');
    }
    const topX = x + lean * 16;
    const topY = base - height;
    const fronds = [[-1, -0.35], [-0.8, -0.8], [-0.3, -1], [0.3, -1], [0.8, -0.8], [1, -0.35], [-1, 0.1], [1, 0.1]];
    for (const [dx, dy] of fronds) {
      for (let t = 1; t <= 22; t++) {
        const px = topX + dx * t;
        const py = topY + dy * t * 0.8 + t * t * 0.045;
        const col = t > 14 ? '#58b15a' : t > 7 ? '#3f9b4a' : '#2a6f35';
        fr(c, px, py, 2, 1, col);
        if (t % 3 === 0) fr(c, px, py + 1, 1, 2, '#245f2c');
      }
    }
    fr(c, topX, topY, 3, 3, '#4a3218');
  }

  function sycamore(c, x, base, r) {
    fr(c, x - 2, base - r, 5, r, '#6b4a2e');
    fr(c, x - 2, base - r, 1, r, '#4f3520');
    blob(c, x, base - r - 6, r, '#2d6b33');
    blob(c, x - r * 0.45, base - r - 2, r * 0.7, '#3f8a40');
    blob(c, x + r * 0.5, base - r - 1, r * 0.65, '#3a7d3c');
    blob(c, x - r * 0.2, base - r - 12, r * 0.55, '#62a84f');
    for (let i = 0; i < r * 6; i++) {
      fr(c, x + (rnd() - 0.5) * r * 2, base - r - 6 + (rnd() - 0.5) * r * 1.6, 1, 1, '#8fcf6a');
    }
  }

  function drawPlatform(c, p) {
    if (p.type === 'awning') {
      const stripe = 6;
      for (let x = 0; x < p.w; x += stripe) {
        const col = (x / stripe) % 2 ? p.c2 : p.c1;
        fr(c, p.x + x, p.y, stripe, 9, col);
        fr(c, p.x + x, p.y + 9, stripe, 2, shade(col, -14));
        if ((x / stripe) % 2 === 0) fr(c, p.x + x + 1, p.y + 11, 4, 1, shade(p.c1, -10));
      }
      fr(c, p.x, p.y, p.w, 1, shade(p.c1, 40));
      fr(c, p.x + 2, p.y + 13, p.w - 4, 2, 'rgba(0,0,0,0.18)');
    } else if (p.type === 'balcony') {
      fr(c, p.x, p.y, p.w, 4, '#d8c7a2');
      fr(c, p.x, p.y + 4, p.w, 3, '#9c8b6e');
      fr(c, p.x - 1, p.y - 12, p.w + 2, 2, '#1b1b1b');
      for (let x = 0; x <= p.w; x += 4) fr(c, p.x + x, p.y - 12, 1, 12, '#1b1b1b');
      for (let x = 2; x < p.w; x += 8) fr(c, p.x + x, p.y - 6, 1, 5, '#1b1b1b');
    } else if (p.type === 'rock') {
      fr(c, p.x, p.y, p.w, GROUND - p.y, '#8a8170');
      fr(c, p.x + 2, p.y + 2, p.w - 6, 3, '#a89f8c');
      fr(c, p.x, GROUND - 3, p.w, 3, '#5d5649');
    } else if (p.type === 'planter') {
      fr(c, p.x, p.y + 6, p.w, GROUND - p.y - 6, '#8a5a3b');
      fr(c, p.x, p.y + 6, p.w, 2, '#6b4226');
      fr(c, p.x + 3, p.y + 12, p.w - 6, 3, '#c8564b');
      for (let x = 4; x < p.w; x += 8) blob(c, p.x + x, p.y, 5, '#3f7d3a');
      for (let x = 6; x < p.w; x += 14) fr(c, p.x + x, p.y - 3, 2, 2, '#ff6b8a');
    }
  }

  // Stainless patio heater with a mushroom head, as in the State Street patios.
  function patioHeater(c, x) {
    fr(c, x - 1, GROUND - 58, 3, 58, '#4a4f58');
    fr(c, x - 4, GROUND - 4, 9, 4, '#2d3038');
    fr(c, x - 7, GROUND - 62, 15, 3, '#b8c0c9');
    fr(c, x - 7, GROUND - 62, 15, 1, '#e8edf2');
    fr(c, x - 3, GROUND - 58, 7, 4, '#8a929c');
    blob(c, x, GROUND - 52, 9, 'rgba(255,170,70,0.10)');
  }

  // Blue banner on a pole, like the hanging flag in the Old Town photo.
  function banner(c, x) {
    fr(c, x, GROUND - 96, 1, 96, '#2b2b2b');
    fr(c, x + 1, GROUND - 92, 12, 22, '#1f5fb8');
    fr(c, x + 1, GROUND - 92, 12, 2, '#f4e3a1');
    fr(c, x + 5, GROUND - 84, 4, 8, '#f4f1ea');
    fr(c, x + 3, GROUND - 74, 8, 4, '#d94a3a');
  }

  function sidewalk(c) {
    fr(c, 0, GROUND, SEG, H - GROUND, '#d9a27a');
    fr(c, 0, GROUND, SEG, 2, '#f7d3ab');
    fr(c, 0, GROUND + 2, SEG, 2, '#9c6843');
    for (let row = 0; row < 8; row++) {
      const y = GROUND + 6 + row * 7;
      fr(c, 0, y, SEG, 1, '#b57a55');
      for (let x = (row % 2) * 9; x < SEG; x += 18) fr(c, x, y, 1, 7, '#b57a55');
      for (let x = (row % 2) * 9 + 9; x < SEG; x += 18) fr(c, x + 2, y + 2, 4, 1, '#e7b58a');
    }
  }

  // ---------- pre-rendered layers ----------


  // Sky and mountain palettes per level. mode 'sun' adds a sun glow, 'dusk' adds sunset streaks.
  const SKY_STREET = [[0, '#4f9fd6'], [0.55, '#b9e2f5'], [1, '#fbe0b5']];
  const SKY_BEACH = [[0, '#2c7fc4'], [0.6, '#a6dcef'], [1, '#f1f7f2']];
  const SKY_DUSK = [[0, '#2a1a40'], [0.3, '#7a2a55'], [0.62, '#e0553f'], [1, '#ffb070']];
  const MTN_STREET = [{ base: 92, amp: 12, col: '#b4a8d8' }, { base: 124, amp: 8, col: '#7f8fbf' }];
  const MTN_BEACH = [{ base: 86, amp: 16, col: '#8aa6c9' }, { base: 118, amp: 10, col: '#5f7fae' }];
  const MTN_DUSK = [{ base: 98, amp: 10, col: '#6a4a7e' }, { base: 128, amp: 7, col: '#43305e' }];

  function buildSky(c, stops, mode) {
    const g = c.createLinearGradient(0, 0, 0, H);
    for (const [t, col] of stops) g.addColorStop(t, col);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    if (mode === 'sun') {
      blob(c, 400, 40, 26, 'rgba(255,250,220,0.35)');
      for (const [x, y, r] of [[90, 40, 12], [110, 36, 14], [130, 42, 10], [300, 28, 9], [320, 31, 11]]) {
        blob(c, x, y, r, 'rgba(255,255,255,0.85)');
      }
    } else if (mode === 'dusk') {
      for (let i = 0; i < 14; i++) fr(c, rnd() * W, 14 + i * 7, 40 + rnd() * 90, 2, 'rgba(255,150,130,0.35)');
    }
  }

  function buildMountains(c, layers) {
    for (const L of layers) {
      for (let x = 0; x < SEG; x++) {
        const t = (x / SEG) * Math.PI * 2 * 3;
        const h = Math.round(
          L.base + L.amp * Math.sin(t) + 0.4 * L.amp * Math.sin(2 * t + 1.3) + 0.2 * L.amp * Math.sin(5 * t + 0.4)
        );
        fr(c, x, h, 1, H - h, L.col);
      }
    }
  }

  function buildCity(c) {
    // Block A (x 0..480)
    // 1. Spanish white stucco, red tile roof, boutique
    facade(c, 0, 118, 42, '#f3ebdb', '#d8c7a2');
    tileRoof(c, -2, 34, 122);
    arch(c, 12, 68, 26, 44);
    arch(c, 70, 68, 26, 44);
    sign(c, 14, 122, 90, 'BOUTIQUE', '#1b1b1b', '#f4e3a1');
    arch(c, 50, 156, 20, GROUND - 162, '#2d3a44');

    // 2. Peach stucco arcade with iron balcony, grill & bar
    facade(c, 118, 144, 30, '#efa56c', '#c97a45');
    for (const ax of [130, 164, 198, 232]) arch(c, ax, 66, 22, 40);
    sign(c, 150, 96, 92, 'GRILL & BAR', '#14110f', '#f4e3a1');
    arch(c, 128, 150, 24, GROUND - 156, '#f6c97a');
    arch(c, 200, 150, 24, GROUND - 156, '#f6c97a');

    // 3. Dark wood cafe storefront with tile base
    facade(c, 282, 90, 50, '#ead9b8', '#7a5a3a');
    fr(c, 282, 124, 90, GROUND - 130, '#3b2418');
    for (let i = 0; i < 3; i++) {
      const px = 287 + i * 29;
      fr(c, px, 130, 24, 62, '#f0b060');
      fr(c, px, 130, 24, 8, '#ffd38a');
      fr(c, px + 4, 150, 5, 14, '#5a3a22');
      fr(c, px + 14, 146, 6, 18, '#6b4a2e');
      fr(c, px + 11, 130, 2, 62, '#3b2418');
    }
    for (let i = 0; i < 90; i += 6) fr(c, 282 + i, GROUND - 14, 5, 14, (i / 6) % 2 ? '#3f5a4c' : '#1f2e28');
    sign(c, 296, 100, 62, 'CAFE', '#2d1d14', '#f4e3a1');
    stringLights(c, 300, 372, 58, 5);

    // 4. Sand stucco with pink awning and outdoor dining
    facade(c, 372, 108, 40, '#e6cc9c', '#b89a68');
    arch(c, 386, 82, 22, 40);
    arch(c, 428, 82, 22, 40);
    fr(c, 384, 158, 84, GROUND - 164, '#3e4f5a');
    fr(c, 384, 158, 84, 6, '#2a363e');
    fr(c, 386, 166, 80, 2, '#7fa6bb');
    fence(c, 380, 96);
    patioHeater(c, 398);
    patioHeater(c, 470);
    patioHeater(c, 868);
    banner(c, 712);

    // Block B (x 480..960)
    // 5. Bookstore with green awning
    facade(c, 480, 100, 36, '#f4efe4', '#9b9284');
    sign(c, 492, 118, 76, 'BOOKS', '#1e5a3d', '#f4efe4');
    win(c, 492, 84, 36, 28);
    win(c, 534, 84, 34, 28);
    fr(c, 492, 158, 76, GROUND - 164, '#33464f');
    arch(c, 550, 150, 22, GROUND - 156, '#2d3a44');

    // 6. White Spanish block with red tile roof
    facade(c, 580, 120, 40, '#f5efe2', '#d8c9ab');
    tileRoof(c, 578, 34, 124);
    for (const wx of [592, 626, 660]) arch(c, wx, 72, 24, 44);
    arch(c, 618, 156, 22, GROUND - 162, '#2d3a44');
    sign(c, 592, 124, 86, 'STATE ST', '#1b1b1b', '#f4e3a1');
    stringLights(c, 600, 690, 60, 7);

    // 7. Second orange stucco arcade with iron balcony
    facade(c, 700, 130, 30, '#efa56c', '#c97a45');
    for (const ax of [712, 744, 776]) arch(c, ax, 66, 22, 40);
    sign(c, 716, 96, 92, 'PLAZA BAR', '#14110f', '#f4e3a1');
    arch(c, 712, 150, 24, GROUND - 156, '#f6c97a');
    arch(c, 790, 150, 24, GROUND - 156, '#f6c97a');

    // 8. Cream cafe with red umbrellas
    facade(c, 830, 130, 36, '#efe2c6', '#b59a6a');
    arch(c, 842, 82, 22, 40);
    arch(c, 880, 82, 22, 40);
    arch(c, 918, 82, 22, 40);
    fr(c, 842, 158, 96, GROUND - 164, '#3e4f5a');

    // Sidewalk, then platforms, then street furniture and trees
    sidewalk(c);
    for (const p of PLATFORMS) drawPlatform(c, p);

    clockTower(c, 268);
    umbrella(c, 404, GROUND, '#c94f5a', '#f7e6d0');
    umbrella(c, 452, GROUND, '#c94f5a', '#f7e6d0');
    umbrella(c, 866, GROUND, '#8b2d3a', '#f0e6d2');
    umbrella(c, 924, GROUND, '#8b2d3a', '#f0e6d2');
    palm(c, 236, GROUND, 96, 0.6);
    palm(c, 470, GROUND, 110, -0.5);
    palm(c, 690, GROUND, 104, -0.6);
    palm(c, 930, GROUND, 96, 0.4);
    sycamore(c, 60, GROUND, 26);
    sycamore(c, 340, GROUND, 20);
    sycamore(c, 640, GROUND, 24);
    lamp(c, 96);
    lamp(c, 586);
    lamp(c, 812);
  }

  // Surfboard outline: half-width at t (0 = nose, 1 = tail). Pointed nose, rounded tail.
  function surfHalfWidth(t) {
    if (t < 0.42) return 0.6 + 2.5 * Math.pow(t / 0.42, 0.7);
    if (t < 0.72) return 3.1;
    return Math.max(0.9, 3.1 - 2.3 * Math.pow((t - 0.72) / 0.28, 1.7));
  }

  // Upright surfboard standing on its tail at (hx, bottom): nose up, white stringer, dark fin.
  function surfUpright(c, hx, bottom, hex) {
    const len = 31;
    const top = bottom - len;
    for (let i = 0; i <= len; i++) {
      const hw = surfHalfWidth(i / len);
      const w = Math.max(1, Math.round(hw * 2));
      const x = Math.round(hx - w / 2);
      const y = top + i;
      fr(c, x, y, w, 1, hex);
      fr(c, x, y, 1, 1, '#ffffff');
      fr(c, x + w - 1, y, 1, 1, shade(hex, -40));
      if (i > 2 && i < len - 2) fr(c, Math.round(hx), y, 1, 1, 'rgba(255,255,255,0.85)');
    }
    fr(c, Math.round(hx) - 1, bottom - 6, 2, 4, '#1d1d1d');
  }

  function lifeguardTower(c, x) {
    fr(c, x, GROUND - 26, 3, 26, '#ece7da');
    fr(c, x + 14, GROUND - 26, 3, 26, '#ece7da');
    fr(c, x - 4, GROUND - 28, 24, 3, '#c83c3c');
    fr(c, x - 3, GROUND - 44, 22, 16, '#f5f3ec');
    fr(c, x - 3, GROUND - 44, 22, 3, '#c83c3c');
    fr(c, x + 1, GROUND - 40, 14, 6, '#2e6f9a');
    fr(c, x + 1, GROUND - 40, 14, 1, '#9fd0e6');
    fr(c, x - 5, GROUND - 47, 26, 3, '#c83c3c');
  }

  // Beach: ocean and foam behind wet and dry sand, a green bluff, palms, a lifeguard tower, umbrellas.
  function buildBeach(c) {
    for (let y = 150; y < 188; y++) fr(c, 0, y, SEG, 1, y < 166 ? '#3fb3cf' : '#2a93b8');
    fr(c, 0, 150, SEG, 1, '#c4ecf5');
    // Wave sets: dark troughs, bright crests and foam dashes that get closer to the shore
    for (let row = 0; row < 4; row++) {
      const y0 = 156 + row * 8;
      for (let x = 0; x < SEG; x += 2) {
        const k = Math.sin(x * 0.05 + row * 1.7) * 0.5 + 0.5;
        if (k > 0.6) fr(c, x, y0 + Math.round(k * 2), 2, 1, row > 1 ? '#8fdcee' : '#6fcbe4');
      }
    }
    for (let i = 0; i < 60; i++) {
      const y = 156 + Math.floor(rnd() * 28);
      fr(c, Math.floor(rnd() * SEG), y, 8 + Math.floor(rnd() * 18), 1, y > 176 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.7)');
    }
    // Green bluff on the left, like the cliffs in the reference photos
    for (let x = 0; x < 170; x++) {
      const top = 158 + Math.round(x * 0.16);
      fr(c, x, top, 1, 188 - top, '#6f9d52');
      fr(c, x, top, 1, 2, '#9cc476');
    }
    // Wet sand, shoreline foam, dry sand
    fr(c, 0, 188, SEG, 6, '#c9a676');
    fr(c, 0, 188, SEG, 2, '#f4f8fa');
    fr(c, 0, 194, SEG, H - 194, '#e6cba0');
    speckle(c, 0, 194, SEG, H - 194, '#d4b086', 0.08);
    speckle(c, 0, 194, SEG, H - 194, '#f5e2bd', 0.04);
    speckle(c, 0, 194, SEG, H - 194, '#a67c52', 0.02);
    // Wet sand shine and footprint-like ripples
    for (let y = 192; y < H; y += 9) fr(c, 0, y, SEG, 1, 'rgba(160,120,70,0.14)');
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(rnd() * SEG);
      const y = 198 + Math.floor(rnd() * 60);
      fr(c, x, y, 6 + Math.floor(rnd() * 8), 1, 'rgba(255,255,255,0.35)');
      fr(c, x, y + 1, 6 + Math.floor(rnd() * 8), 1, 'rgba(120,80,40,0.18)');
    }

    palm(c, 60, GROUND, 88, 0.3);
    palm(c, 250, GROUND, 96, 0.6);
    palm(c, 420, GROUND, 110, -0.5);
    palm(c, 640, GROUND, 100, -0.6);
    palm(c, 870, GROUND, 104, 0.4);
    lifeguardTower(c, 520);
    umbrella(c, 330, GROUND, '#2e8bd6', '#f7f5ef');
    umbrella(c, 372, GROUND, '#f0a53c', '#f7f5ef');
    umbrella(c, 760, GROUND, '#c83c3c', '#f7f5ef');
    surfUpright(c, 600, GROUND, '#e8643a');
    for (const p of BEACH_PLATFORMS) drawPlatform(c, p);
  }

  // Santa Barbara pier at dusk: sunset water, string lights, flags, wharf buildings, railing and pilings.
  function buildPier(c) {
    for (let y = 168; y < H; y++) {
      const t = (y - 168) / (H - 168);
      fr(c, 0, y, SEG, 1, shade('#8c3a58', -Math.round(t * 60)));
    }
    for (let i = 0; i < 80; i++) {
      fr(c, Math.floor(rnd() * SEG), 172 + Math.floor(rnd() * 90), 4 + Math.floor(rnd() * 16), 1, rnd() < 0.5 ? '#ff8a5a' : '#ffb070');
    }
    for (let x = 0; x < SEG; x += 3) {
      if (rnd() < 0.35) fr(c, x, 160 + Math.floor(rnd() * 3), 2, 1, '#ffd27a');
    }

    // Wharf buildings with warm windows
    facade(c, 40, 200, 124, '#f2efe6', '#c9bfa8');
    tileRoof(c, 36, 116, 208);
    for (let x = 54; x < 232; x += 30) win(c, x, 140, 16, 22, '#ffd27a');
    facade(c, 300, 130, 136, '#ece6d6', '#b9ad93');
    for (let x = 314; x < 420; x += 28) win(c, x, 158, 14, 20, '#ffcf6a');
    facade(c, 560, 180, 130, '#f2efe6', '#c9bfa8');
    tileRoof(c, 556, 122, 188);
    for (let x = 576; x < 730; x += 30) win(c, x, 146, 16, 22, '#ffd27a');

    stringLights(c, 0, 470, 120, 10);
    stringLights(c, 480, 950, 120, 10);
    for (const x of [150, 400, 640, 880]) lamp(c, x);

    // Flags on poles (US, Spain, England, Mexico style colours)
    const flags = [
      ['#b22234', '#ffffff', '#3c3b6e'],
      ['#c8102e', '#f1bf00', '#c8102e'],
      ['#ffffff', '#c8102e', '#ffffff'],
      ['#006847', '#ffffff', '#ce1126'],
    ];
    [[438, 0], [452, 1], [466, 2], [480, 3], [740, 1], [754, 3], [768, 0]].forEach(([x, k]) => {
      fr(c, x, 96, 1, 46, '#e5e5e5');
      for (let s = 0; s < 3; s++) fr(c, x + 1, 96 + s * 2, 9, 2, flags[k][s]);
    });

    // Railing, deck, cross beam, and pilings standing in the water
    for (let x = 0; x < SEG; x += 6) fr(c, x, GROUND - 14, 1, 12, '#cfc7b4');
    fr(c, 0, GROUND - 16, SEG, 2, '#e6e0d0');
    fr(c, 0, GROUND, SEG, 12, '#8a5a3b');
    fr(c, 0, GROUND, SEG, 1, '#c08a5a');
    for (let x = 0; x < SEG; x += 10) fr(c, x, GROUND + 1, 1, 11, '#6b4226');
    fr(c, 0, GROUND + 12, SEG, 2, '#3e2a1a');
    for (let x = 6; x < SEG; x += 22 + Math.floor(rnd() * 8)) {
      fr(c, x, GROUND + 14, 4, H - GROUND - 14, '#4a2f1d');
      fr(c, x, GROUND + 14, 1, H - GROUND - 14, '#6b4a2e');
      fr(c, x + 3, GROUND + 14, 1, H - GROUND - 14, '#2e1c10');
      // barnacle band and water line
      for (let y = GROUND + 40; y < H; y += 9) fr(c, x - 1, y, 6, 2, '#8a8270');
      fr(c, x - 1, 232, 6, 1, '#f0a070');
    }
    // Sunset glints on the water between pilings
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rnd() * SEG);
      const y = 232 + Math.floor(rnd() * 36);
      fr(c, x, y, 3 + Math.floor(rnd() * 5), 1, rnd() < 0.5 ? '#ffd27a' : '#ffb070');
    }
    // Deck plank seams
    for (let x = 0; x < SEG; x += 20) fr(c, x, GROUND + 1, 1, 11, '#5a3822');
  }

  // ---------- sprites ----------
  // Surfer is built from pixel-art parts (head, torso, limbs) and posed every frame.
  const HEAD_ROWS = [
    '...hhhhhh...',
    '..hHhhhhhhd.',
    '.hHhhhhhhhhd',
    'hHhhhhhhhhhd',
    'hhkkkkkkkkhd',
    'hkkkkkkkkkkh',
    'hkkeekkeekkh',
    'hkkkkkkkkkkh',
    'hkkkkknkkkkh',
    '.kkkkkkkkkk.',
    '..kkKmmKkk..',
    '...KKKKKK...',
  ];
  const HEAD_PAL = {
    h: '#e7b84a', H: '#fff0a0', d: '#a8741a',
    k: COL.skin, K: '#b87850', e: '#2a1a12', n: '#b97a52', m: '#8a4a3a',
  };

  // Near-side skin is lit, far-side skin is in shade.
  const SK = { base: COL.skin, light: '#f3c08f', shade: '#c4855b', deep: '#8f4f33' };
  const SK_FAR = { base: '#c98a5e', light: '#dfa27a', shade: '#a86c49', deep: '#7a4128' };

  // Torso half-width per row, neck (0) to waistband (19). Wide shoulders, narrow waist.
  const TORSO_HW = [3, 6, 8, 9, 9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 5, 5, 5, 5, 5, 5];

  // Pose fields: lean/bob (pixels), thighs/knees/upper arms/elbows (degrees).
  // Angles are measured from straight down; positive swings forward (toward facing).
  const POSE_KEYS = ['lean', 'bob', 'fT', 'fK', 'bT', 'bK', 'fA', 'fE', 'bA', 'bE'];
  const POSE_START = { lean: 0, bob: 0, fT: 2, fK: 3, bT: -3, bK: 5, fA: 6, fE: 34, bA: -8, bE: 20 };

  const deg = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const seg = (angle, len) => [Math.sin(deg(angle)) * len, Math.cos(deg(angle)) * len];

  // Builds a small pixel sprite canvas from a character grid and palette.
  function makeSprite(rows, pal) {
    const w = Math.max(...rows.map((r) => r.length));
    const cv = makeLayer(w, rows.length);
    const cc = cv.getContext('2d');
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const col = pal[row[x]];
        if (col && row[x] !== '.') fr(cc, x, y, 1, 1, col);
      }
    });
    return cv;
  }

  // Linear interpolation over [[t, value], ...] keyframes.
  function keyframes(t, pts) {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [t1, v1] = pts[i];
      if (t <= t1) {
        const [t0, v0] = pts[i - 1];
        return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
      }
    }
    return pts[pts.length - 1][1];
  }

  // Tapered pixel limb along a line. Each square gets a lit corner and a shaded corner.
  function limb(c, x0, y0, x1, y1, wa, wb, bulge, col, lightCol, shadeCol) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = Math.max(1, Math.round(wa + (wb - wa) * t + bulge * Math.sin(Math.PI * t)));
      const x = Math.round(x0 + dx * t - w / 2);
      const y = Math.round(y0 + dy * t - w / 2);
      fr(c, x, y, w, w, col);
      fr(c, x, y, 1, 1, lightCol);
      fr(c, x + w - 1, y + w - 1, 1, 1, shadeCol);
    }
  }

  // Torso with lean shear, pecs, six-pack abs, obliques, and jeans waistband.
  function drawTorso(c, top, lean, waist) {
    const last = TORSO_HW.length - 1;
    for (let i = 0; i <= last; i++) {
      const y = Math.round(top + i);
      const s = Math.round((lean * (last - i)) / last);
      const hw = TORSO_HW[i];
      const x0 = -hw + s;
      const w = hw * 2;
      fr(c, x0, y, w, 1, SK.base);
      fr(c, x0, y, 1, 1, SK.deep);
      fr(c, x0 + w - 1, y, 1, 1, SK.shade);

      // Deltoid highlights
      if (i === 2 || i === 3) fr(c, x0 + 2, y, 3, 1, SK.light);

      // Pecs
      if (i >= 4 && i <= 6) fr(c, s, y, 1, 1, SK.shade);
      if (i === 5) fr(c, x0 + 3, y, 3, 1, SK.light);
      if (i === 6) fr(c, x0 + 3, y, w - 6, 1, SK.shade);

      // Abs: centre line and blocks
      if (i >= 11 && i <= 18) {
        fr(c, s, y, 1, 1, SK.shade);
        fr(c, x0 + 2, y, 1, 1, SK.shade);
        fr(c, x0 + w - 3, y, 1, 1, SK.shade);
      }
      if (i === 12 || i === 15) fr(c, -3 + s, y, 6, 1, SK.shade);
      if (i === 11 || i === 13 || i === 16) {
        fr(c, -2 + s, y, 1, 1, SK.light);
        fr(c, 1 + s, y, 1, 1, SK.light);
      }

      if (i === last) fr(c, x0, y, w, 1, waist);
    }
  }

  // Joint positions for one leg, relative to the hip.
  function legOffsets(hx, thigh, knee) {
    const [tx, ty] = seg(thigh, 9);
    const [sx, sy] = seg(thigh - knee, 9);
    return { kx: hx + tx, ky: ty, ax: hx + tx + sx, ay: ty + sy };
  }

  // Shorts sit over the upper thigh. Sport shorts add two white side stripes and a white hem.
  function drawShorts(c, hx, hipY, thigh, knee, t, sport) {
    const g = legOffsets(hx, thigh, knee);
    const ex = hx + (g.kx - hx) * 0.62;
    const ey = hipY + g.ky * 0.62;
    limb(c, hx, hipY, ex, ey, 7, 6, 0.8, t.base, t.light, t.shade);
    if (!sport) return;
    const dx = ex - hx;
    const dy = ey - hipY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let s = 0; s <= len; s++) {
      const u = s / len;
      for (const k of [-1, 2]) {
        fr(c, Math.round(hx + dx * u + nx * k), Math.round(hipY + dy * u + ny * k), 1, 1, '#f4f4f4');
      }
    }
    for (let k = -3; k <= 3; k++) fr(c, Math.round(ex + nx * k), Math.round(ey + ny * k), 1, 1, '#f4f4f4');
  }

  // One leg. With shorts, the leg underneath is skin and the shorts overlay the upper thigh.
  function drawLeg(c, hx, hipY, thigh, knee, legT, shorts) {
    const g = legOffsets(hx, thigh, knee);
    limb(c, hx, hipY, g.kx, hipY + g.ky, 6, 5, 1, legT.base, legT.light, legT.shade);
    limb(c, g.kx, hipY + g.ky, g.ax, hipY + g.ay, 5, 3.5, 0.8, legT.base, legT.light, legT.shade);
    if (shorts) drawShorts(c, hx, hipY, thigh, knee, shorts.t, shorts.sport);
    fr(c, g.ax - 2, hipY + g.ay - 1, 6, 2, COL.sandal);
    fr(c, g.ax + 1, hipY + g.ay - 2, 1, 1, COL.sandal);
  }

  function armPoints(sx, sy, a, e) {
    const [ux, uy] = seg(a, 8);
    const [fx, fy] = seg(a + e, 7);
    return { ex: sx + ux, ey: sy + uy, hx: sx + ux + fx, hy: sy + uy + fy };
  }

  // sleeve (optional tones) covers the upper arm; sleeve.full also covers the forearm. The hand stays skin.
  function drawArm(c, sx, sy, a, e, tone, sleeve) {
    const p = armPoints(sx, sy, a, e);
    const up = sleeve || tone;
    limb(c, sx, sy, p.ex, p.ey, 5, 4, 1.2, up.base, up.light, up.shade);
    const fore = sleeve && sleeve.full ? sleeve : tone;
    limb(c, p.ex, p.ey, p.hx, p.hy, 4, 3, 0.3, fore.base, fore.light, fore.shade);
    blob(c, p.hx, p.hy, 2, tone.base);
    fr(c, p.hx - 1, p.hy - 1, 1, 1, tone.light);
  }

  // Shirt over the torso: neck skin, crew collar, shoulder highlight, hem. Hoodie adds zip, pocket and hood strings.
  function drawShirtTorso(c, top, lean, t, hoodie) {
    const last = TORSO_HW.length - 1;
    for (let i = 0; i <= last; i++) {
      const y = Math.round(top + i);
      const s = Math.round((lean * (last - i)) / last);
      const hw = TORSO_HW[i];
      const x0 = -hw + s;
      const w = hw * 2;
      if (i === 0) {
        fr(c, s - 2, y, 4, 1, SK.base);
        continue;
      }
      fr(c, x0, y, w, 1, t.base);
      fr(c, x0, y, 1, 1, t.deep);
      fr(c, x0 + w - 1, y, 1, 1, t.shade);
      if (i === 1 || i === 2) fr(c, x0 + 2, y, 3, 1, t.light);
      if (i === last) fr(c, x0, y, w, 1, t.deep);
      if (hoodie) {
        fr(c, s, y, 1, 1, t.deep);
        if (i === 2 || i === 3) {
          fr(c, s - 2, y, 1, 1, '#f4f4f4');
          fr(c, s + 2, y, 1, 1, '#f4f4f4');
        }
        if (i === 12) fr(c, -4 + s, y, 8, 1, t.deep);
        if (i >= 12 && i <= 15) {
          fr(c, -4 + s, y, 1, 1, t.deep);
          fr(c, 3 + s, y, 1, 1, t.deep);
        }
        if (i === 15) fr(c, -4 + s, y, 8, 1, t.deep);
      } else if (i === 1) {
        fr(c, s - 2, y, 4, 1, t.deep);
      }
    }
  }

  // Hood behind the head for the hoodie. The head is drawn over it, leaving a rim.
  function drawHood(c, lean, hipY, t) {
    const x = Math.round(lean) - 7;
    const y = hipY - 31;
    fr(c, x, y, 14, 11, t.deep);
    fr(c, x + 1, y + 1, 12, 9, t.base);
  }

  // Hat grids, 16 px wide. Row 0 is 4 px above the top of the head; column 2 lines up with the head's left edge.
  // c = hat colour, s = light shade, S = deep shade, b = band.
  const HATS = {
    1: [
      '.....cccccc.....', '.....cccccc.....', '.....cccccc.....', '.....bbbbbb.....',
      '..ssssssssssss..', '.ssssssssssssss.', 'cccccccccccccccc', '.SSSSSSSSSSSSSS.',
    ],
    2: [
      '....cccccc......', '...cccccccc.....', '...cccccccccc...', '...ssssssssssss.',
      '...ccccccccccccc', '...SSSSSSSSSSSS.',
    ],
    3: [
      '......cccccc....', '.....cccccccc...', '....cccccccccc..', '....ssssssssssss',
      '.ccccccccccccc..', '.SSSSSSSSSSSS...',
    ],
  };

  function drawHat(c, kind, hex, lean, hipY) {
    const rows = HATS[kind];
    if (!rows) return;
    const map = { c: hex, s: shade(hex, 18), S: shade(hex, -40), b: shade(hex, -60) };
    const x0 = Math.round(lean) - 8;
    const y0 = hipY - 34;
    rows.forEach((row, r) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== '.') fr(c, x0 + x, y0 + r, 1, 1, map[row[x]]);
      }
    });
  }

  function drawBoardInHand(c, hx) {
    surfUpright(c, hx, -2, boardHex());
  }

  // Target pose for the current state: throw, air, landing, walk, or idle.
  function poseTarget() {
    const p = player;
    const T = {};
    if (p.throwF >= 0) {
      const f = p.throwF;
      T.lean = keyframes(f, [[0, 0], [3, -2], [6, 3], [9, 2], [15, 0]]);
      T.bob = 0;
      T.fT = 8; T.bT = -8; T.fK = 6; T.bK = 6;
      T.fA = keyframes(f, [[0, 6], [3, -75], [6, p.aimA], [9, p.aimA], [15, 6]]);
      T.fE = keyframes(f, [[0, 34], [3, 80], [6, 2], [9, 2], [15, 34]]);
      T.bA = keyframes(f, [[0, -8], [3, 40], [6, -30], [15, -8]]);
      T.bE = keyframes(f, [[0, 20], [3, 50], [6, 10], [15, 20]]);
    } else if (!p.onGround) {
      if (p.vy < 0) {
        // Rising: knees tuck, arms reach up
        T.lean = -1; T.bob = 0;
        T.fT = 50; T.fK = 70; T.bT = -22; T.bK = 32;
        T.fA = 140; T.fE = 12; T.bA = 160; T.bE = 12;
      } else {
        // Falling: legs reach down, arms spread for balance
        T.lean = 0.5; T.bob = 0;
        T.fT = 22; T.fK = 26; T.bT = -18; T.bK = 14;
        T.fA = 96; T.fE = 30; T.bA = -30; T.bE = 12;
      }
    } else if (p.landT > 0) {
      // Landing crouch
      T.lean = 2; T.bob = 2;
      T.fT = 16; T.fK = 42; T.bT = -12; T.bK = 40;
      T.fA = 8; T.fE = 40; T.bA = -10; T.bE = 22;
    } else if (Math.abs(p.vx) > 0.1) {
      // Run cycle: legs alternate, arms swing opposite, board arm steadies
      const s = Math.sin(p.walkT);
      const c2 = Math.cos(p.walkT);
      T.lean = 1.5;
      T.bob = -Math.abs(s) * 1.5;
      T.fT = 26 * s; T.bT = -26 * s;
      T.fK = 4 + 34 * Math.max(0, c2);
      T.bK = 4 + 34 * Math.max(0, -c2);
      T.fA = 6 - 4 * s; T.fE = 36;
      T.bA = 22 * s; T.bE = 24;
    } else {
      // Idle with slow breathing
      const br = Math.sin(p.animT * 0.08);
      T.lean = br * 0.3; T.bob = br * 0.4;
      T.fT = 2; T.fK = 3; T.bT = -3; T.bK = 5;
      T.fA = 6 + br * 1.5; T.fE = 34;
      T.bA = -8; T.bE = 20;
    }
    return T;
  }

  // Ease pose toward target. Also records the throw angle from the aim vector.
  function updatePose() {
    const a = aimVector();
    player.aimA = toDeg(Math.atan2(Math.abs(a.nx), a.ny));
    const T = poseTarget();
    for (const k of POSE_KEYS) player.pose[k] += (T[k] - player.pose[k]) * 0.5;
  }

  // Robber top half, painted at 1 px: hooded hoodie with shading, drawstrings, balaclava, eyes, money sack.
  // Local origin is the neck. The torso runs y 0..8 and the head sits above it.
  function paintRobber(c) {
    const HOOD = '#4a4f5c';
    const HOOD_D = '#2a2f39';
    const HOOD_L = '#6c7282';
    for (let y = 0; y <= 8; y++) {
      const hw = Math.round(7 - y * 0.12);
      fr(c, -hw, y, hw * 2, 1, HOOD);
      fr(c, -hw, y, 1, 1, HOOD_D);
      fr(c, hw - 1, y, 1, 1, HOOD_D);
      if (y < 3) fr(c, -hw + 2, y, hw - 3, 1, HOOD_L);
    }
    fr(c, -5, 4, 10, 1, HOOD_D);
    fr(c, -3, 5, 6, 2, '#353a46');
    fr(c, -3, 5, 6, 1, '#3f4553');
    fr(c, -2, 1, 1, 5, '#e9e6dc');
    fr(c, 1, 1, 1, 5, '#e9e6dc');
    // Hood behind the head
    blob(c, 0, -7, 6, HOOD_D);
    blob(c, 0, -7, 5, HOOD);
    fr(c, -4, -11, 3, 1, HOOD_L);
    // Face and lit cheek
    blob(c, 0, -6, 4.5, '#c98f63');
    fr(c, 2, -5, 2, 4, '#9c6a46');
    // Black balaclava over the lower face
    fr(c, -4, -3, 8, 1, '#1d1d22');
    fr(c, -4, -2, 8, 2, '#1d1d22');
    fr(c, -3, 0, 6, 1, '#1d1d22');
    fr(c, -4, -3, 1, 1, '#34343c');
    // Eyes and scowl
    fr(c, -3, -7, 2, 2, '#ffffff');
    fr(c, 1, -7, 2, 2, '#ffffff');
    fr(c, -2, -7, 1, 2, '#111111');
    fr(c, 2, -7, 1, 2, '#111111');
    fr(c, -3, -9, 3, 1, '#2a1a10');
    fr(c, 1, -9, 3, 1, '#2a1a10');
    // Money sack over the back shoulder
    blob(c, -10, 2, 3.2, '#e8e0c8');
    fr(c, -12, 1, 4, 1, '#bfb391');
    fr(c, -11, -2, 2, 2, '#9c8a5a');
    fr(c, -10, 2, 1, 2, '#e8b13a');
  }

  // Dark outline around a sprite canvas. The result is one pixel larger, so the sprite origin shifts by +1.
  function outlineCanvas(src, col = '#0b0912') {
    const w = src.width;
    const h = src.height;
    const sil = makeLayer(w, h);
    const sc = sil.getContext('2d');
    sc.drawImage(src, 0, 0);
    sc.globalCompositeOperation = 'source-in';
    sc.fillStyle = col;
    sc.fillRect(0, 0, w, h);
    const out = makeLayer(w + 2, h + 2);
    const oc = out.getContext('2d');
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) oc.drawImage(sil, dx + 1, dy + 1);
    oc.drawImage(src, 1, 1);
    return out;
  }

  const robberTop = (() => {
    const cv = makeLayer(30, 30);
    const cc = cv.getContext('2d');
    cc.translate(15, 15);
    paintRobber(cc);
    return outlineCanvas(cv);
  })();

  const HEART_ROWS = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

  // ---------- game state ----------
  const keys = new Set();
  const mouse = { x: 0, y: 0, inside: false };
  const state = { lives: MAX_LIVES, score: 0, wave: 0, over: false, invuln: 0, banner: '', bannerT: 0, waveTimer: 150, screen: 'menu', level: 0, spawned: 0, levelWave: 0, transT: 0, won: false };
  const menu = { sel: 0, scroll: 0 };
  let player;
  let robbers = [];
  let boards = [];
  let particles = [];
  let camX = 0;
  let throwCooldown = 0;
  let jumpBuffer = 0;
  let coyote = 0;
  let jumpQueued = false;
  let throwQueued = false;

  function camR() {
    return Math.round(camX);
  }

  function resetGame() {
    player = {
      x: 40, y: GROUND, vx: 0, vy: 0, kb: 0, onGround: true, facing: 1,
      walkT: 0, animT: 0, landT: 0, wasOnGround: true,
      throwF: -1, aimA: 0, pose: { ...POSE_START },
    };
    robbers = [];
    boards = [];
    particles = [];
    camX = 0;
    throwCooldown = 0;
    jumpBuffer = 0;
    coyote = 0;
    jumpQueued = false;
    throwQueued = false;
    state.lives = MAX_LIVES;
    state.score = 0;
    state.wave = 0;
    state.over = false;
    state.won = false;
    state.invuln = 60;
    state.transT = 0;
    state.bannerT = 0;
    flow.phase = 'play';
    flow.t = 0;
    fight.active = false;
    fight.punchQ = false;
    fight.blockHeld = false;
    fight.koWho = '';
    fight.msg = '';
    startLevel(0);
  }

  // Starts level i: resets the spawn count and clears the field. Robbers come out in waves from here.
  function startLevel(i) {
    state.level = i;
    state.spawned = 0;
    state.levelWave = 0;
    state.waveTimer = 200;
    state.banner = `LEVEL ${i + 1}: ${LEVELS[i].name}`;
    state.bannerT = 180;
    robbers = [];
    boards = [];
  }

  // ---------- input ----------
  addEventListener('keydown', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (secret.open) {
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (e.code === 'Escape') secret.open = false;
      else if (digit >= 0) chooseSecret(SEC_OPTS[digit].id);
      return;
    }
    if (state.screen !== 'play') {
      menuKey(e.code);
      return;
    }
    if (e.code === 'Escape') {
      enterMenu('menu', 0);
      return;
    }
    keys.add(e.code);
    if (e.code === 'KeyW' || e.code === 'Space' || e.code === 'ArrowUp') {
      // In the fight Space ducks (read from keys each frame) and does not jump.
      if (finished()) resetGame();
      else if (flow.phase === 'play') jumpQueued = true;
    }
    if (e.code === 'KeyR' && finished()) resetGame();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => {
    keys.clear();
    fight.blockHeld = false;
    fight.punchQ = false;
  });

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2 && state.screen === 'play' && flow.phase === 'fight') {
      e.preventDefault();
      fight.blockHeld = true;
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.focus();
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
    if (handleSecretClick(p)) return;
    if (state.screen !== 'play') {
      const hit = menuLayout().find((b) => inRect(p.x, p.y, b));
      if (hit) activateMenu(hit.id);
      return;
    }
    if (finished()) {
      resetGame();
      return;
    }
    if (flow.phase === 'fight') {
      fight.punchQ = true;
      return;
    }
    if (flow.phase !== 'play') return;
    throwQueued = true;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 2) fight.blockHeld = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- aiming ----------
  function aimVector() {
    const ox = player.x + 7 + player.facing * 6;
    const oy = player.y - 28;
    let dx;
    let dy;
    if (mouse.inside) {
      dx = mouse.x + camR() - ox;
      dy = mouse.y - oy;
    } else {
      dx = player.facing;
      dy = -0.5;
    }
    const d = Math.hypot(dx, dy) || 1;
    return { ox, oy, nx: dx / d, ny: dy / d, dx };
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
      for (const s of solidsAround(player.x, player.x + 14)) {
        if (player.x + 14 > s.x && player.x < s.x + s.w && prevY <= s.y && player.y >= s.y) {
          player.y = s.y;
          player.vy = 0;
          player.onGround = true;
          break;
        }
      }
    }
  }

  function burst(x, y, colA, colB, n = 10) {
    for (let i = 0; i < n; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 3,
        vy: -Math.random() * 2.5,
        life: 24 + Math.random() * 12,
        c: Math.random() < 0.5 ? colA : colB,
      });
    }
  }

  function startThrow() {
    player.throwF = 0;
    throwCooldown = THROW_COOLDOWN_FRAMES;
  }

  function launchBoard() {
    const a = aimVector();
    const vx = a.nx * THROW_SPEED + player.vx * 0.5;
    const vy = a.ny * THROW_SPEED;
    boards.push({
      x: a.ox, y: a.oy, vx, vy,
      angle: 0,
      spin: (vx >= 0 ? 1 : -1) * 0.2,
      bounces: 0,
      life: 0,
    });
    if (boards.length > MAX_BOARDS) boards.shift();
  }

  function killRobber(r) {
    r.alive = false;
    state.score++;
    burst(r.x, GROUND - 14, '#4a4f5c', '#c98f63');
  }

  function updateBoards() {
    for (const b of boards) {
      b.life++;
      const prevY = b.y;
      b.vy += BOARD_GRAVITY;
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
          const s = landingSolid(b.x, prevY, b.y);
          if (s) {
            b.y = s.y - 3;
            landed = true;
          }
        }
      }
      if (landed) {
        b.vy = -b.vy * 0.45;
        if (Math.abs(b.vy) < 0.8 * S) b.vy = 0;
        b.vx *= 0.8;
        b.spin *= 0.6;
        b.bounces++;
      }

      for (const r of robbers) {
        if (!r.alive || r.delay > 0) continue;
        if (Math.abs(b.x - r.x) < 10 && b.y > GROUND - 30 && b.y < GROUND + 2) {
          killRobber(r);
          b.vx *= 0.7;
        }
      }
    }
    boards = boards.filter((b) => b.life < 300 && b.bounces < 4 && Math.abs(b.x - player.x) < 700);
  }

  function spawnWave() {
    const L = LEVELS[state.level];
    state.wave++;
    const k = state.levelWave++;
    // Ramped levels (the pier) grow each wave: ramp.start, then +ramp.step per wave, capped at waveMax.
    const want = L.ramp
      ? Math.min(L.waveMax, L.ramp.start + k * L.ramp.step)
      : L.waveMin + Math.floor(Math.random() * (L.waveMax - L.waveMin + 1));
    const n = Math.min(want, L.total - state.spawned);
    state.spawned += n;
    state.banner = `WAVE ${state.wave}`;
    state.bannerT = 120;
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      robbers.push({
        x: player.x + 7 + side * (W / 2 + 40 + Math.random() * 90),
        dir: -side,
        speed: (1.1 + Math.random() * 0.6) * S * L.speed,
        legT: Math.random() * 6,
        delay: i * 18 + Math.floor(Math.random() * 14),
        alive: true,
      });
    }
  }

  function nextWaveFrames() {
    const L = LEVELS[state.level];
    return L.gapBase + Math.floor(Math.random() * L.gapJitter);
  }

  // Robbers come out until the level total has spawned. The level ends once the field is clear.
  function updateLevelFlow() {
    const L = LEVELS[state.level];
    if (state.transT > 0) {
      // Beach clear banner: count down, then load the pier.
      state.transT--;
      if (state.transT === 0) startLevel(state.level + 1);
      return;
    }
    if (state.spawned < L.total) {
      state.waveTimer--;
      if (state.waveTimer <= 0) {
        spawnWave();
        state.waveTimer = nextWaveFrames();
      }
    } else if (robbers.length === 0) {
      if (state.level === 0) startVictory();          // State Street: victory card, then the surf ride to the beach
      else if (state.level === 1) {                    // Beach: short banner, straight to the pier
        state.transT = 150;
        state.banner = `${L.name} CLEAR`;
        state.bannerT = 150;
      } else startCutscene();                          // Pier: cutscene, then the boss fight
    }
  }

  function enemiesLeft() {
    return LEVELS[state.level].total - state.spawned + robbers.filter((r) => r.alive).length;
  }

  function updateRobbers() {
    for (const r of robbers) {
      if (!r.alive) continue;
      if (r.delay > 0) {
        r.delay--;
        continue;
      }
      const px = player.x + 7;
      r.dir = px >= r.x ? 1 : -1;
      r.x += r.dir * r.speed;
      r.legT += r.speed * 0.3;
      if (Math.abs(px - r.x) > 700) {
        r.alive = false;
        continue;
      }
      const hitX = player.x + 2 < r.x + 6 && player.x + 12 > r.x - 6;
      const hitY = player.y > GROUND - 28;
      if (hitX && hitY && state.invuln === 0) {
        state.lives--;
        state.invuln = INVULN_FRAMES;
        player.kb = -r.dir * 4;
        r.alive = false;
        burst(r.x, GROUND - 14, '#4a4f5c', '#b3262e');
        if (state.lives <= 0) state.over = true;
      }
    }
    robbers = robbers.filter((r) => r.alive);
  }

  function updateParticles() {
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15;
      p.life--;
    }
    particles = particles.filter((p) => p.life > 0);
  }

  function update() {
    if (state.screen !== 'play') {
      menu.scroll += 0.4;
      player.animT++;
      updatePose();
      return;
    }
    if (flow.phase === 'victory' || flow.phase === 'surf') {
      updateTransition();
      return;
    }
    if (flow.phase === 'cutscene') {
      updateCutscene();
      return;
    }
    if (flow.phase === 'fight') {
      updateParticles();
      fightStep();
      return;
    }

    if (finished()) {
      updateParticles();
      return;
    }

    if (mouse.inside) {
      const aim = aimVector();
      if (Math.abs(aim.dx) > 3) player.facing = Math.sign(aim.dx);
    }

    const move = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    player.vx = move * RUN_SPEED;
    if (move && !mouse.inside) player.facing = move;
    player.kb *= 0.85;
    player.x = Math.max(0, player.x + player.vx + player.kb);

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
    if (player.onGround && move) player.walkT += 0.35;
    if (player.onGround && !player.wasOnGround) player.landT = 8;
    player.wasOnGround = player.onGround;
    if (player.landT > 0) player.landT--;
    player.animT++;

    if (throwCooldown > 0) throwCooldown--;
    if (throwQueued && throwCooldown === 0 && player.throwF < 0) startThrow();
    throwQueued = false;
    if (player.throwF >= 0) {
      if (player.throwF === THROW_RELEASE) launchBoard();
      player.throwF++;
      if (player.throwF > 15) player.throwF = -1;
    }
    updatePose();

    updateBoards();
    updateRobbers();
    updateParticles();

    if (state.invuln > 0) state.invuln--;
    if (state.bannerT > 0) state.bannerT--;
    updateLevelFlow();

    const target = Math.max(0, player.x - CAM_LEAD);
    camX += (target - camX) * 0.2;
  }

  // ---------- render ----------
  function drawWrapped(layer, offset) {
    const o = ((Math.round(offset) % SEG) + SEG) % SEG;
    ctx.drawImage(layer, -o, 0);
    ctx.drawImage(layer, SEG - o, 0);
  }

  function drawAimPreview(cam) {
    const a = aimVector();
    let x = a.ox;
    let y = a.oy;
    let vx = a.nx * THROW_SPEED + player.vx * 0.5;
    let vy = a.ny * THROW_SPEED;
    for (let i = 0; i < 70; i++) {
      vy += BOARD_GRAVITY;
      const prevY = y;
      x += vx;
      y += vy;
      vx *= 0.995;
      if (y >= GROUND - 3) break;
      if (landingSolid(x, prevY, y)) break;
      if (i % 3 === 0) {
        fr(ctx, x - cam, y, 2, 2, `rgba(255,255,255,${(0.9 - i / 90).toFixed(2)})`);
      }
    }
  }

  function drawRobber(r, cam) {
    ctx.save();
    ctx.translate(Math.round(r.x - cam), GROUND);
    ctx.scale(r.dir, 1);
    const sw = Math.round(Math.sin(r.legT) * 3);
    fr(ctx, -4 + sw, -12, 4, 12, COL.robberPants);
    fr(ctx, -sw, -12, 4, 12, COL.robberPants);
    fr(ctx, -5 + sw, -1, 6, 1, COL.robberShoe);
    fr(ctx, -1 - sw, -1, 6, 1, COL.robberShoe);
    ctx.drawImage(robberTop, -16, -36);
    ctx.restore();
  }

  function drawSurfer(cx, cy = Math.round(player.y)) {
    if (state.invuln > 0 && Math.floor(state.invuln / 4) % 2 === 0) return;
    const P = player.pose;
    const fy = cy;

    // Feet sit at local y = -2 regardless of pose. The lowest ankle sets the hip height.
    const fLeg = legOffsets(2, P.fT, P.fK);
    const bLeg = legOffsets(-2, P.bT, P.bK);
    const hipY = Math.round(-2 - Math.max(fLeg.ay, bLeg.ay) + P.bob);
    const shoulderY = hipY - 18;
    const nearSh = { x: 5 + P.lean * 0.8, y: shoulderY };
    const farSh = { x: -5 + P.lean * 0.8, y: shoulderY };
    const hand = armPoints(nearSh.x, nearSh.y, P.fA, P.fE);

    // Shirt: 0 shirtless, 1 tee, 2 long sleeve, 3 hoodie.
    const shirtOn = custom.shirt > 0;
    const hoodie = custom.shirt === 3;
    const shirtHex = PALETTE[custom.shirtColor].hex;
    const shirtNear = shirtOn ? tones(shirtHex) : null;
    const shirtFar = shirtOn ? tones(shirtHex, -28) : null;
    const sleeveFull = custom.shirt >= 2;

    // Legwear: 0 jeans, 1 solid shorts, 2 sport shorts with white stripes. Shorts sit over skin.
    const legHex = PALETTE[custom.legsColor].hex;
    const shorts = custom.legs > 0;
    const sport = custom.legs === 2;
    const legNear = shorts ? SK : tones(legHex);
    const legFar = shorts ? SK_FAR : tones(legHex, -28);
    const shortsNear = shorts ? { t: tones(legHex), sport } : null;
    const shortsFar = shorts ? { t: tones(legHex, -28), sport } : null;
    const waist = tones(legHex).base;

    ctx.save();
    ctx.translate(cx, fy);
    ctx.scale(player.facing, 1);

    // Far side first, so the near side draws over it
    drawArm(ctx, farSh.x, farSh.y, P.bA, P.bE, SK_FAR, shirtFar ? { ...shirtFar, full: sleeveFull } : null);
    drawLeg(ctx, -2, hipY, P.bT, P.bK, legFar, shortsFar);
    drawLeg(ctx, 2, hipY, P.fT, P.fK, legNear, shortsNear);
    if (shirtOn) drawShirtTorso(ctx, hipY - 20, P.lean, shirtNear, hoodie);
    else drawTorso(ctx, hipY - 20, P.lean, waist);
    if (hoodie) drawHood(ctx, P.lean, hipY, shirtNear);
    ctx.drawImage(headImg, Math.round(P.lean) - 6, hipY - 30);
    if (custom.hat > 0) drawHat(ctx, custom.hat, PALETTE[custom.hatColor].hex, P.lean, hipY);

    // The board is in hand until the throw releases it. The hand stays empty through the cooldown.
    const handFull = player.throwF >= 0 ? player.throwF < THROW_RELEASE : throwCooldown === 0;
    if (handFull) drawBoardInHand(ctx, hand.hx);
    drawArm(ctx, nearSh.x, nearSh.y, P.fA, P.fE, SK, shirtNear ? { ...shirtNear, full: sleeveFull } : null);

    ctx.restore();
  }

  // Thrown board: surfboard outline seen from above the water, nose toward +x.
  function drawBoard(b, cam) {
    ctx.save();
    ctx.translate(Math.round(b.x - cam), Math.round(b.y));
    ctx.rotate(b.angle);
    const hex = boardHex();
    for (let x = -13; x <= 13; x++) {
      const hw = surfHalfWidth((13 - x) / 26);
      const h = Math.max(2, Math.round(hw * 2));
      const top = Math.round(-hw);
      fr(ctx, x, top, 1, h, hex);
      fr(ctx, x, top, 1, 1, '#ffffff');
      fr(ctx, x, top + h - 1, 1, 1, shade(hex, -40));
    }
    fr(ctx, -12, 0, 24, 1, 'rgba(255,255,255,0.8)');
    fr(ctx, -9, 2, 3, 4, '#1d1d1d');
    ctx.restore();
  }

  function drawParticles(cam) {
    for (const p of particles) fr(ctx, p.x - cam, p.y, 2, 2, p.c);
  }

  function drawReticle() {
    const x = Math.round(mouse.x);
    const y = Math.round(mouse.y);
    const arms = [[-6, 0, 4, 1], [2, 0, 4, 1], [0, -6, 1, 4], [0, 2, 1, 4]];
    for (const [dx, dy, w, h] of arms) fr(ctx, x + dx - 1, y + dy - 1, w + 2, h + 2, 'rgba(0,0,0,0.7)');
    for (const [dx, dy, w, h] of arms) fr(ctx, x + dx, y + dy, w, h, '#ffffff');
    fr(ctx, x, y, 1, 1, '#ff5a5a');
  }

  function text(str, x, y, align = 'left', size = 10, color = '#fff6d8') {
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = align;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(str, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  function drawHUD() {
    for (let i = 0; i < MAX_LIVES; i++) {
      ctx.globalAlpha = i < state.lives ? 1 : 0.25;
      ctx.drawImage(heartImg, 8 + i * 12, 8);
    }
    ctx.globalAlpha = 1;
    fr(ctx, 8, 26, 60, 4, 'rgba(0,0,0,0.5)');
    const ready = throwCooldown === 0;
    fr(ctx, 8, 26, Math.round(60 * (1 - throwCooldown / THROW_COOLDOWN_FRAMES)), 4, ready ? '#7CFC7C' : '#ffb347');
    text(`SCORE ${state.score}`, W - 8, 16, 'right');
    text(`WAVE ${state.wave}`, W - 8, 28, 'right', 9);
    text(`${LEVELS[state.level].name} · ${enemiesLeft()} LEFT`, W - 8, 40, 'right', 8, '#d9cfa8');
    if (state.bannerT > 0) {
      fr(ctx, 60, 46, W - 120, 22, 'rgba(12,8,24,0.72)');
      text(state.banner, W / 2, 62, 'center', 16, '#ffe08a');
    }
  }

  function drawWin() {
    fr(ctx, 0, 0, W, H, 'rgba(0,0,0,0.6)');
    text('ALL LEVELS CLEARED', W / 2, H / 2 - 30, 'center', 22, '#ffe08a');
    text(`Robbers stopped: ${state.score}`, W / 2, H / 2 + 4, 'center', 12);
    text('Click, Space, or R to ride again  ·  Esc for menu', W / 2, H / 2 + 28, 'center', 9);
  }

  function drawGameOver() {
    fr(ctx, 0, 0, W, H, 'rgba(0,0,0,0.6)');
    text('WIPED OUT', W / 2, H / 2 - 30, 'center', 28);
    text(`Robbers stopped: ${state.score}`, W / 2, H / 2 + 4, 'center', 12);
    text('Click, Space, or R to ride again  ·  Esc for menu', W / 2, H / 2 + 28, 'center', 9);
  }

  function finished() {
    return state.over || state.won;
  }

  function render() {
    if (state.screen !== 'play') {
      renderMenu();
      return;
    }
    if (flow.phase === 'fight' || flow.phase === 'end') {
      drawFightScreen();
      if (state.won) drawWin();
      return;
    }
    if (flow.phase === 'cutscene') {
      drawCutscene();
      return;
    }
    if (flow.phase === 'surf') {
      drawSurfTransit();
      return;
    }
    const cam = camR();
    const art = levelArt[state.level];
    ctx.drawImage(art.sky, 0, 0);
    drawWrapped(art.mountain, cam * 0.3);
    drawWrapped(art.scene, cam);
    if (mouse.inside && !finished()) drawAimPreview(cam);
    for (const r of robbers) drawRobber(r, cam);
    for (const b of boards) drawBoard(b, cam);
    drawSurfer(Math.round(player.x + 7 - cam));
    drawParticles(cam);
    if (mouse.inside && !finished()) drawReticle();
    drawHUD();
    if (state.over) drawGameOver();
    if (state.won) drawWin();
    if (flow.phase === 'victory') drawVictory();
  }

  // ---------- build assets ----------
  // Beach strip has two crates to jump onto.
  const BEACH_PLATFORMS = [
    { type: 'rock', x: 210, y: 188, w: 36 },
    { type: 'rock', x: 690, y: 188, w: 24 },
  ];

  // The three levels. total = robbers that come out in the level. Waves hold waveMin..waveMax robbers,
  // with gapBase + random(gapJitter) frames between waves.
  const LEVELS = [
    { name: 'STATE STREET', total: 30, waveMin: 4, waveMax: 7, gapBase: 300, gapJitter: 120, speed: 1.0,
      platforms: PLATFORMS, sky: SKY_STREET, sunMode: 'sun', mtn: MTN_STREET, scene: buildCity },
    { name: 'BEACH', total: 60, waveMin: 4, waveMax: 7, gapBase: 230, gapJitter: 110, speed: 1.1,
      platforms: BEACH_PLATFORMS, sky: SKY_BEACH, sunMode: 'sun', mtn: MTN_BEACH, scene: buildBeach },
    { name: 'SANTA BARBARA PIER', total: 70, waveMin: 3, waveMax: 10, ramp: { start: 3, step: 1 }, gapBase: 400, gapJitter: 160, speed: 1.0,
      platforms: [], sky: SKY_DUSK, sunMode: 'dusk', mtn: MTN_DUSK, scene: buildPier },
  ];

  // Pre-rendered sky, mountain and scene layers for each level.
  const levelArt = LEVELS.map((L) => {
    const sky = makeLayer(W, H);
    buildSky(sky.getContext('2d'), L.sky, L.sunMode);
    const mountain = makeLayer(SEG, H);
    buildMountains(mountain.getContext('2d'), L.mtn);
    const scene = makeLayer(SEG, H);
    L.scene(scene.getContext('2d'));
    return { sky, mountain, scene };
  });

  const headImg = makeSprite(HEAD_ROWS, HEAD_PAL);
  const heartImg = spriteCanvas(HEART_ROWS, { X: '#e0484f' });

  // ---------- main menu and customize ----------
  function inRect(x, y, b) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  // Customize rows. Hat, shirt and legs have style arrows. The board row only has a colour.
  const LOOK_ROWS = ['hat', 'shirt', 'legs', 'board', 'back'];
  const STYLE_OF = { hat: HAT_STYLES, shirt: SHIRT_STYLES, legs: LEG_STYLES };
  const COLOR_KEY = { hat: 'hatColor', shirt: 'shirtColor', legs: 'legsColor', board: 'boardColor' };
  const ROW_Y = { hat: 92, shirt: 140, legs: 186, board: 226 };
  const ROW_LABEL = { hat: 'HAT', shirt: 'SHIRT', legs: 'LEGS', board: 'BOARD' };
  const SAVE_KEY = 'sbsurf-look-v2';

  function menuItems() {
    return state.screen === 'menu' ? ['play', 'customize'] : LOOK_ROWS;
  }

  // Colour swatches apply to the hat, shirt, legs and board. A hat or shirt needs a real style first.
  function colorApplies(row) {
    if (row === 'hat') return custom.hat > 0;
    if (row === 'shirt') return custom.shirt > 0;
    return row === 'legs' || row === 'board';
  }

  function menuLayout() {
    if (state.screen === 'menu') {
      return [
        { id: 'play', x: 170, y: 124, w: 140, h: 26, label: 'PLAY' },
        { id: 'customize', x: 170, y: 160, w: 140, h: 26, label: 'CUSTOMIZE' },
      ];
    }
    const out = [];
    for (const row of ['hat', 'shirt', 'legs']) {
      out.push({ id: `row:${row}`, row, x: 8, y: ROW_Y[row] - 12, w: 128, h: 30 });
      out.push({ id: `${row}:-1`, row, x: 150, y: ROW_Y[row] - 8, w: 16, h: 16, label: '<' });
      out.push({ id: `${row}:1`, row, x: 314, y: ROW_Y[row] - 8, w: 16, h: 16, label: '>' });
    }
    out.push({ id: 'row:board', row: 'board', x: 8, y: ROW_Y.board - 12, w: 128, h: 26 });
    const cur = LOOK_ROWS[menu.sel];
    if (cur && colorApplies(cur)) {
      PALETTE.forEach((c, i) => out.push({ id: `sw:${i}`, x: 152 + i * 20, y: 250, w: 16, h: 14, color: c.hex, idx: i }));
    }
    out.push({ id: 'back', x: 380, y: 244, w: 84, h: 20, label: 'BACK' });
    return out;
  }

  function styleStep(row, dir) {
    const n = STYLE_OF[row].length;
    custom[row] = (custom[row] + dir + n) % n;
    saveCustom();
  }

  function colorStep(row, dir) {
    const k = COLOR_KEY[row];
    custom[k] = (custom[k] + dir + PALETTE.length) % PALETTE.length;
    saveCustom();
  }

  function setColor(row, i) {
    custom[COLOR_KEY[row]] = i;
    saveCustom();
  }

  function enterMenu(screen, sel) {
    state.screen = screen;
    menu.sel = sel;
    keys.clear();
    jumpQueued = false;
    throwQueued = false;
    player.x = 40;
    player.y = GROUND;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.wasOnGround = true;
    player.landT = 0;
    player.throwF = -1;
    player.facing = 1;
    state.invuln = 0;
    flow.phase = 'play';
    flow.t = 0;
    fight.active = false;
    fight.punchQ = false;
    fight.blockHeld = false;
    boards = [];
    robbers = [];
    particles = [];
  }

  function startGame() {
    state.screen = 'play';
    resetGame();
  }

  function activateMenu(id) {
    if (id === 'play') startGame();
    else if (id === 'customize') enterMenu('customize', 0);
    else if (id === 'back') enterMenu('menu', 1);
    else if (id.startsWith('row:')) menu.sel = LOOK_ROWS.indexOf(id.slice(4));
    else if (id.startsWith('sw:')) {
      const row = LOOK_ROWS[menu.sel];
      if (colorApplies(row)) setColor(row, Number(id.slice(3)));
    } else {
      const [row, dir] = id.split(':');
      if (STYLE_OF[row]) styleStep(row, Number(dir));
    }
  }

  function menuKey(code) {
    const items = menuItems();
    const n = items.length;
    const cur = items[menu.sel];
    const dir = code === 'ArrowRight' || code === 'KeyD' ? 1 : code === 'ArrowLeft' || code === 'KeyA' ? -1 : 0;
    if (code === 'ArrowUp' || code === 'KeyW') menu.sel = (menu.sel + n - 1) % n;
    else if (code === 'ArrowDown' || code === 'KeyS') menu.sel = (menu.sel + 1) % n;
    else if (dir && STYLE_OF[cur]) styleStep(cur, dir);
    else if (dir && cur === 'board') colorStep('board', dir);
    else if ((code === 'KeyQ' || code === 'KeyE') && colorApplies(cur)) colorStep(cur, code === 'KeyE' ? 1 : -1);
    else if (code === 'Enter' || code === 'Space') {
      if (STYLE_OF[cur]) styleStep(cur, 1);
      else if (cur === 'board') colorStep('board', 1);
      else activateMenu(cur);
    } else if (code === 'Escape' && state.screen !== 'menu') {
      enterMenu('menu', 1);
    }
  }

  function saveCustom() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(custom));
    } catch (e) {
      // Storage unavailable: choices last only for this visit.
    }
  }

  function loadCustom() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!s) return;
      for (const k of Object.keys(custom)) {
        if (Number.isInteger(s[k]) && s[k] >= 0 && s[k] < ITEM_COUNT[k]) custom[k] = s[k];
      }
    } catch (e) {
      // Bad saved data: keep the defaults.
    }
  }

  function drawButton(b, label, hot) {
    fr(ctx, b.x - 1, b.y - 1, b.w + 2, b.h + 2, '#0b0a12');
    fr(ctx, b.x, b.y, b.w, b.h, hot ? '#f2c94c' : '#2b2233');
    fr(ctx, b.x, b.y, b.w, 1, 'rgba(255,255,255,0.35)');
    text(label, b.x + b.w / 2, b.y + b.h / 2 + 4, 'center', 11, hot ? '#1b1020' : '#fff6d8');
  }

  function drawArrow(b, hot) {
    fr(ctx, b.x - 1, b.y - 1, b.w + 2, b.h + 2, '#0b0a12');
    fr(ctx, b.x, b.y, b.w, b.h, hot ? '#f2c94c' : '#2b2233');
    text(b.label, b.x + b.w / 2, b.y + b.h - 4, 'center', 11, hot ? '#1b1020' : '#fff6d8');
  }

  function rowText(row) {
    if (row === 'hat') return HAT_STYLES[custom.hat];
    if (row === 'shirt') return SHIRT_STYLES[custom.shirt];
    if (row === 'legs') return LEG_STYLES[custom.legs];
    return '';
  }

  function renderMenu() {
    const bg = levelArt[0];
    const cam = Math.round(menu.scroll);
    if (state.screen === 'menu') {
      ctx.drawImage(bg.sky, 0, 0);
      drawWrapped(bg.mountain, cam * 0.3);
      drawWrapped(bg.scene, cam);
      fr(ctx, 0, 0, W, H, 'rgba(12,8,24,0.6)');
    } else {
      // Plain stage so the clothing reads clearly
      fr(ctx, 0, 0, W, H, '#1d1a2b');
      fr(ctx, 0, 0, W, 40, '#2a2540');
      fr(ctx, 0, 232, W, H - 232, '#3a3347');
      fr(ctx, 0, 232, W, 1, '#5a5270');
    }

    const cur = menuItems()[menu.sel];
    const hovering = (b) => mouse.inside && inRect(mouse.x, mouse.y, b);

    if (state.screen === 'menu') {
      text('SANTA BARBARA', W / 2, 60, 'center', 22, '#ffe08a');
      text('SURF PLATFORMER', W / 2, 82, 'center', 12);
      for (const b of menuLayout()) drawButton(b, b.label, hovering(b) || cur === b.id);
      text('Click, or W/S then Enter', W / 2, 244, 'center', 9, '#d9cfa8');
      drawSurfer(400);
      return;
    }

    text('CUSTOMIZE', W / 2, 30, 'center', 18, '#ffe08a');
    text('W/S row · A/D change · Q/E colour · Esc back', W / 2, 44, 'center', 8, '#d9cfa8');

    // Base figure drawn at 3x. Feet sit at y = 232.
    ctx.save();
    ctx.translate(240, 232);
    ctx.scale(3, 3);
    drawSurfer(0, 0);
    ctx.restore();

    // Row labels with the current style and colour
    for (const row of ['hat', 'shirt', 'legs', 'board']) {
      const y = ROW_Y[row];
      const sel = cur === row;
      text(`${sel ? '>' : ' '}${ROW_LABEL[row]}`, 8, y - 4, 'left', 9, sel ? '#ffe08a' : '#d9cfa8');
      if (row !== 'board') text(rowText(row), 14, y + 6, 'left', 8, '#fff6d8');
      text(PALETTE[custom[COLOR_KEY[row]]].name, 14, y + (row === 'board' ? 6 : 16), 'left', 7, '#9fd0e6');
    }

    for (const b of menuLayout()) {
      if (b.label === '<' || b.label === '>') {
        drawArrow(b, hovering(b) || cur === b.row);
      } else if (b.color) {
        const chosen = custom[COLOR_KEY[cur]] === b.idx;
        const outline = chosen ? '#ffe08a' : hovering(b) ? '#ffffff' : '#0b0a12';
        fr(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, outline);
        fr(ctx, b.x, b.y, b.w, b.h, b.color);
      } else if (b.label) {
        drawButton(b, b.label, hovering(b) || cur === b.id);
      }
    }
    if (!colorApplies(cur)) {
      text(cur === 'back' ? 'Pick a row to change its colour' : 'No colour for this style', 240, 258, 'center', 8, '#d9cfa8');
    }
  }

  // ---------- fight: fighter painter ----------
  // Each fighter is painted at 1 px per unit into a 120x130 canvas with its feet at (60, 128).
  // The canvas then gets a dark outline and is drawn to the screen at its feet.
  const FW = 120;
  const FH = 130;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const fCanvas = makeLayer(FW, FH);
  const fCtx = fCanvas.getContext('2d');
  const fSil = makeLayer(FW, FH);
  const fSilCtx = fSil.getContext('2d');
  const fOut = makeLayer(FW, FH);
  const fOutCtx = fOut.getContext('2d');
  [fCtx, fSilCtx, fOutCtx].forEach((x) => { x.imageSmoothingEnabled = false; });

  const BOSS_SKIN = { base: '#c98a5e', light: '#e2a77c', shade: '#a6684a', deep: '#6e3a24' };
  const BOSS_FAR = { base: '#a86c49', light: '#c98a5e', shade: '#8a5238', deep: '#5e2f1d' };
  const BOSS_PANTS = '#141414';   // jumpsuit base colour, with white bands
  const CHAD_JEANS = '#2f5b8f';

  // Joint positions in fighter space. Feet sit at y = 0 and the fighter faces +x. s is the body scale.
  function fighterJoints(f, s) {
    const c = f.crouch;
    const lean = f.lean - f.recoil * 5;
    const hipY = lerp(-46, -26, c) * s;
    const shY = hipY - 34 * s;
    const walk = Math.sin(f.step) * 5 * (1 - c);
    const kneeY = lerp(-24, -12, c) * s;
    return {
      lean,
      hipY,
      shY,
      headX: lean * 0.8,
      headY: shY - 15 * s,
      hipF: [7 * s, hipY],
      hipB: [-7 * s, hipY],
      kneeF: [lerp(9, 20, c) * s, kneeY],
      kneeB: [lerp(-8, 14, c) * s, kneeY],
      ankleF: [lerp(9, 13, c) * s + walk, -3],
      ankleB: [lerp(-10, -15, c) * s - walk, -3],
    };
  }

  // Arm targets relative to the shoulder: elbow (e) and fist (h). side +1 is the near arm, -1 the far arm.
  function armTargets(f, side) {
    if (f.victory) return side > 0 ? { e: [9, -12], h: [11, -30] } : { e: [-9, -12], h: [-11, -30] };
    if (f.guard) return side > 0 ? { e: [8, 3], h: [11, -12] } : { e: [-3, 4], h: [3, -15] };
    if (side < 0) return { e: [-7, 12], h: [3, 6] };
    const e = f.extend;
    return { e: [lerp(7, 16, e), lerp(12, 3, e)], h: [lerp(13, 34, e), lerp(4, f.low ? 9 : -1, e)] };
  }

  // One leg: skin underneath, then jeans, or shorts over the upper leg (with white stripes for sport shorts), then a boot.
  // look.stripe adds horizontal white bands (boss jumpsuit); look.bare draws a bare foot (Chad).
  function paintLeg(c, hip, knee, ankle, skin, pants, shorts, sport, s, look = {}) {
    limb(c, hip[0], hip[1], knee[0], knee[1], 6 * s, 5 * s, 1, skin.base, skin.light, skin.shade);
    limb(c, knee[0], knee[1], ankle[0], ankle[1], 5 * s, 3.5 * s, 0.8, skin.base, skin.light, skin.shade);
    if (shorts) {
      const ex = lerp(hip[0], knee[0], 0.55);
      const ey = lerp(hip[1], knee[1], 0.55);
      limb(c, hip[0], hip[1], ex, ey, 8 * s, 7 * s, 1, pants.base, pants.light, pants.shade);
      if (sport) {
        const dx = ex - hip[0];
        const dy = ey - hip[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * 2.5;
        const ny = (dx / len) * 2.5;
        for (let i = 0; i <= len; i++) {
          const u = i / len;
          for (const k of [-1, 1]) fr(c, hip[0] + dx * u + nx * k, hip[1] + dy * u + ny * k, 1, 1, '#f4f4f4');
        }
      }
    } else {
      limb(c, hip[0], hip[1], knee[0], knee[1], 8 * s, 7 * s, 1, pants.base, pants.light, pants.shade);
      limb(c, knee[0], knee[1], ankle[0], ankle[1], 7 * s, 5.5 * s, 1, pants.base, pants.light, pants.shade);
      if (look.stripe) {
        const dx = ankle[0] - hip[0];
        const dy = ankle[1] - hip[1];
        const len = Math.hypot(dx, dy) || 1;
        for (let i = 0; i <= len; i++) {
          if (Math.floor(i / 3) % 2 === 0) continue;
          const u = i / len;
          fr(c, Math.round(hip[0] + dx * u - 4 * s), Math.round(hip[1] + dy * u), Math.round(8 * s), 1, '#f0f0ea');
        }
      }
    }
    if (look.bare) {
      fr(c, ankle[0] - 3, -4, 9, 4, skin.base);
      fr(c, ankle[0] - 3, -1, 10, 1, skin.shade);
    } else {
      fr(c, ankle[0] - 3, -4, 9, 4, '#2a1f18');
      fr(c, ankle[0] - 3, -1, 10, 1, '#0b0908');
    }
  }

  // Torso rows from shoulders to waist, with pecs and abs for bare or tee-shirt torsos.
  // The boss wears a horizontal black and white sleeveless jumpsuit top.
  function paintTorso(c, J, s, boss, pants, skin, shirtHex) {
    const top = Math.round(J.shY);
    const bot = Math.round(J.hipY - 3 * s);
    const rows = Math.max(6, bot - top);
    const base = (boss ? 16 : 11) * s;
    const T = shirtHex ? tones(shirtHex) : skin;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const y = top + i;
      const hw = Math.round(base * (1 - 0.18 * t) + (t < 0.2 ? 2 * Math.sin((Math.PI * t) / 0.2) : 0));
      const cx = Math.round(J.lean * (1 - t) * 0.7);
      const x0 = cx - hw;
      const w = hw * 2;
      if (boss) {
        fr(c, x0, y, w, 1, Math.floor(i / 2) % 2 ? '#f0f0ea' : '#141414');
        fr(c, x0, y, 1, 1, '#2a2a2a');
        fr(c, x0 + w - 1, y, 1, 1, '#2a2a2a');
      } else {
        fr(c, x0, y, w, 1, T.base);
        fr(c, x0, y, 1, 1, T.deep);
        fr(c, x0 + w - 1, y, 1, 1, T.shade);
        if (t < 0.3) fr(c, x0 + 2, y, Math.max(2, Math.round(hw * 0.7)), 1, T.light);
        if (!shirtHex) {
          if (t > 0.14 && t < 0.3) {
            fr(c, x0 + 3, y, w - 6, 1, T.shade);
            fr(c, cx, y, 1, 1, T.deep);
          }
          if (t > 0.42 && t < 0.92) {
            fr(c, cx, y, 1, 1, T.shade);
            fr(c, x0 + 2, y, 2, 1, T.shade);
            fr(c, x0 + w - 4, y, 2, 1, T.shade);
            if (i % 5 === 0) fr(c, x0 + 3, y, w - 6, 1, T.shade);
          }
        } else if (t > 0.93) {
          fr(c, x0, y, w, 1, T.deep);
        }
      }
    }
    const wb = Math.round(base * 0.82);
    fr(c, -wb, bot, wb * 2, 2, pants.deep);
  }

  // Head with hair, face shading and eyes. The boss wears sunglasses and a scowl.
  function paintHead(c, J, s, boss) {
    const hx = Math.round(J.headX);
    const hy = Math.round(J.headY);
    const r = Math.round(9 * s);
    const skin = boss ? BOSS_SKIN : SK;
    const hair = boss ? '#2a1d14' : '#261208';
    const hairHi = boss ? '#4a3626' : '#4a2a18';
    const hairDk = boss ? '#17100a' : '#120804';
    blob(c, hx - 1, hy - 2, r + 1.5, hair);
    if (!boss) {
      fr(c, hx - 5, hy - r - 3, 4, 2, hairHi);
      fr(c, hx - 1, hy - r - 2, 3, 1, hairHi);
    }
    blob(c, hx + 1, hy + 2, r - 1, skin.base);
    fr(c, hx - r + 1, hy + 2, 3, 4, skin.shade);
    fr(c, hx - r + 2, hy + r - 2, 2 * r - 4, 1, skin.shade);
    if (!boss) {
      // Red headband across the forehead, tail hanging behind.
      fr(c, hx - r + 1, hy - 4, 2 * r, 2, '#c81818');
      fr(c, hx - r - 4, hy - 4, 5, 2, '#c81818');
      fr(c, hx - r - 3, hy - 2, 3, 2, '#9a1010');
    }
    if (boss) {
      fr(c, hx - 2, hy - 1, 8, 3, '#0e0e12');
      fr(c, hx - 1, hy, 2, 1, '#5a6a84');
      fr(c, hx + 4, hy, 2, 1, '#5a6a84');
      fr(c, hx + 2, hy - 3, 3, 1, hairDk);
      fr(c, hx + 4, hy - 2, 2, 1, hairDk);
    } else {
      fr(c, hx + 2, hy, 2, 2, '#f7f7f2');
      fr(c, hx + 3, hy, 1, 1, '#1d2a3a');
      fr(c, hx - 2, hy, 2, 2, '#e4e4dc');
      fr(c, hx - 1, hy, 1, 1, '#1d2a3a');
      fr(c, hx + 2, hy - 2, 3, 1, hairDk);
    }
    fr(c, hx + 5, hy + 2, 1, 3, skin.shade);
    if (boss) {
      fr(c, hx + 2, hy + 6, 3, 1, skin.deep);
      fr(c, hx + 5, hy + 5, 1, 1, skin.deep);
    } else {
      fr(c, hx + 2, hy + 6, 3, 1, '#8a3a2a');
    }
  }

  // One arm: upper arm (sleeve colour if given), forearm and fist. Boss arms are bare and muscled.
  function paintArm(c, sx, sy, tg, s, skin, sleeve, recoil, boss) {
    const drop = recoil * 5 * s;
    const ex = sx + tg.e[0] * s;
    const ey = sy + tg.e[1] * s + drop * 0.5;
    const hx = sx + tg.h[0] * s;
    const hy = sy + tg.h[1] * s + drop;
    const up = sleeve || skin;
    limb(c, sx, sy, ex, ey, (boss ? 7 : 6) * s, 5 * s, boss ? 2 : 1, up.base, up.light, up.shade);
    limb(c, ex, ey, hx, hy, 5 * s, 4 * s, 0.6, skin.base, skin.light, skin.shade);
    if (boss) fr(c, Math.round((sx + ex) / 2) - 1, Math.round((sy + ey) / 2) - 1, 2, 2, skin.light);
    blob(c, hx, hy, 3.5 * s, skin.base);
    fr(c, Math.round(hx) + 1, Math.round(hy) - 2, 2, 3, skin.shade);
  }

  // Paints one fighter in local space. Chad is shirtless in jeans, barefoot, with a red headband.
  // The boss wears a horizontal black and white sleeveless jumpsuit.
  function paintFighter(c, f) {
    const boss = f.kind === 'boss';
    const s = boss ? 1.12 : 1;
    const J = fighterJoints(f, s);
    const skin = boss ? BOSS_SKIN : SK;
    const farSkin = boss ? BOSS_FAR : SK_FAR;
    const legHex = boss ? BOSS_PANTS : CHAD_JEANS;
    const pants = tones(legHex);
    const pantsFar = tones(legHex, -28);
    const look = boss ? { stripe: true } : { bare: true };
    const shoulderY = J.shY + 4 * s;
    const farX = J.lean * 0.6 - 10 * s;
    const nearX = J.lean * 0.6 + 10 * s;

    paintLeg(c, J.hipB, J.kneeB, J.ankleB, farSkin, pantsFar, false, false, s, look);
    paintArm(c, farX, shoulderY, armTargets(f, -1), s, farSkin, null, f.recoil, boss);
    paintLeg(c, J.hipF, J.kneeF, J.ankleF, skin, pants, false, false, s, look);
    // Neck: skin column from the jaw down into the shoulders. Drawn before the torso so the collar covers its base.
    const nx = Math.round(J.headX);
    const ny = Math.round(J.headY + 6 * s);
    const nb = Math.round(J.shY + 3 * s);
    fr(c, nx - 3, ny, 6, nb - ny, skin.base);
    fr(c, nx + 1, ny, 2, nb - ny, skin.shade);
    paintTorso(c, J, s, boss, pants, skin, null);
    paintHead(c, J, s, boss);
    paintArm(c, nearX, shoulderY, armTargets(f, 1), s, skin, null, f.recoil, boss);
  }

  // Paints a fighter, adds a dark outline and a hit flash, then draws it with its feet at (x, floorY).
  function drawFighter(f, x, floorY) {
    fCtx.clearRect(0, 0, FW, FH);
    fCtx.save();
    fCtx.translate(FW / 2, FH - 2);
    fCtx.rotate(f.tilt || 0);
    fCtx.scale(f.facing, 1);
    paintFighter(fCtx, f);
    fCtx.restore();
    if (f.flash > 0 && f.flash % 2 === 0) {
      fCtx.globalCompositeOperation = 'source-atop';
      fCtx.fillStyle = 'rgba(255,255,255,0.75)';
      fCtx.fillRect(0, 0, FW, FH);
      fCtx.globalCompositeOperation = 'source-over';
    }
    fSilCtx.clearRect(0, 0, FW, FH);
    fSilCtx.drawImage(fCanvas, 0, 0);
    fSilCtx.globalCompositeOperation = 'source-in';
    fSilCtx.fillStyle = '#0b0912';
    fSilCtx.fillRect(0, 0, FW, FH);
    fSilCtx.globalCompositeOperation = 'source-over';
    fOutCtx.clearRect(0, 0, FW, FH);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) fOutCtx.drawImage(fSil, dx, dy);
    fOutCtx.drawImage(fCanvas, 0, 0);
    ctx.drawImage(fOut, Math.round(x - FW / 2), Math.round(floorY - (FH - 2)));
  }


  // ---------- fight: Chad vs Crime Boss ----------
  // Rules: punches are high. Duck dodges high attacks. Sweeps are low and hit a ducking fighter.
  // Block (right-click held) cuts damage to a fifth and stops every hit.
  const FIGHT_FLOOR = 226;
  const ATK = {
    punch: { wind: 3, active: [4, 7], rec: 8, range: 44, dmg: 6 },
    jab: { wind: 8, active: [9, 12], rec: 12, range: 46, dmg: 7 },
    hook: { wind: 16, active: [17, 22], rec: 20, range: 52, dmg: 12 },
    sweep: { wind: 14, active: [15, 20], rec: 18, range: 50, dmg: 9, low: true },
  };
  const flow = { phase: 'play', t: 0 };
  const cut = { chad: null, boss: null, board: null, fall: 0, shake: 0, tackled: false, crash: 0, tank: 0 };
  const fight = {
    active: false, intro: 0, flashIn: 0, timer: 99, timerF: 0,
    punchQ: false, blockHeld: false, koT: 0, koWho: '', msg: '',
    p: null, b: null, fish: [], bubbles: [],
  };

  function newFighter(kind, x, facing) {
    return {
      kind, x, facing, hp: 100, lag: 100, st: 'idle', t: 0, wait: 30,
      crouch: 0, lean: 0, recoil: 0, step: 0, extend: 0, kick: 0,
      hit: false, flash: 0, victory: false, tilt: 0, guard: false, low: false,
    };
  }

  function setSt(f, st) {
    f.st = st;
    f.t = 0;
    f.extend = 0;
    f.kick = 0;
    f.hit = false;
    f.lean = 0;
  }

  // Shared per-frame body state: crouch easing, recoil decay, timers, health lag.
  function tickBody(f) {
    const cT = f.st === 'duck' ? 1 : f.st === 'sweep' ? 0.6 : 0;
    f.crouch += (cT - f.crouch) * 0.3;
    f.guard = f.st === 'block';
    f.low = f.st === 'sweep';
    f.recoil *= 0.82;
    if (f.flash > 0) f.flash--;
    if (f.st === 'walk') f.step += 0.35;
    if (!ATK[f.st]) f.t++;
    if (f.st === 'ko') f.tilt = -f.facing * Math.min(1.45, (f.t / 25) * 1.45);
    f.lag = f.hp < f.lag ? f.lag + (f.hp - f.lag) * 0.04 : f.hp;
  }

  function spark(x, y, col) {
    burst(x, y, '#ffffff', col, 8);
  }

  // Resolves one attack against a defender.
  function resolveHit(att, def, a) {
    if (def.st === 'ko') return;
    if (!a.low && def.st === 'duck') {
      burst(def.x, FIGHT_FLOOR - 30, '#ffffff', '#cfe9f5', 4);
      return;
    }
    const blocked = def.st === 'block';
    const dmg = blocked ? Math.ceil(a.dmg * 0.2) : a.dmg;
    def.hp = Math.max(0, def.hp - dmg);
    def.flash = blocked ? 4 : 8;
    spark(def.x, FIGHT_FLOOR - 40, blocked ? '#9fe0ff' : '#ffe27a');
    if (blocked) {
      def.recoil = 0.25;
      return;
    }
    def.recoil = 1;
    if (def.hp <= 0) {
      setSt(def, 'ko');
      fight.koT = 0;
      fight.koWho = def.kind;
      return;
    }
    setSt(def, 'hurt');
    def.x = clampN(def.x + att.facing * 6, 24, W - 24);
  }

  // Advances an attack. The hit check runs once, during the active frames.
  function stepStrike(f, opp) {
    const a = ATK[f.st];
    f.t++;
    const T = f.t;
    f.extend = T < a.active[0] ? T / a.active[0] : T <= a.active[1] ? 1 : Math.max(0, 1 - (T - a.active[1]) / a.rec);
    if (a.low) f.kick = f.extend;
    f.lean = T >= a.active[0] && T <= a.active[1] ? 4 : 0;
    if (!f.hit && T >= a.active[0] && T <= a.active[1] && Math.abs(opp.x - f.x) <= a.range) {
      f.hit = true;
      resolveHit(f, opp, a);
    }
    if (T >= a.active[1] + a.rec) setSt(f, 'idle');
  }

  function playerFightStep() {
    const p = fight.p;
    const b = fight.b;
    const move = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    p.facing = b.x >= p.x ? 1 : -1;
    if (p.st === 'hurt') {
      if (p.t >= 16) setSt(p, 'idle');
    } else if (p.st === 'punch') {
      stepStrike(p, b);
    } else if (p.st !== 'ko') {
      if (fight.blockHeld) setSt(p, 'block');
      else if (fight.punchQ) {
        setSt(p, 'punch');
        stepStrike(p, b);
      } else if (keys.has('Space')) setSt(p, 'duck');
      else if (move) setSt(p, 'walk');
      else setSt(p, 'idle');
      if (p.st === 'walk') p.x += move * RUN_SPEED * 0.8;
    }
    fight.punchQ = false;
    p.x = clampN(p.x, 24, W - 24);
  }

  function bossStep() {
    const b = fight.b;
    const p = fight.p;
    const d = Math.abs(p.x - b.x);
    b.facing = p.x >= b.x ? 1 : -1;
    if (b.st === 'hurt') {
      if (b.t >= 18) {
        setSt(b, 'idle');
        b.wait = 10 + Math.floor(Math.random() * 14);
      }
    } else if (ATK[b.st]) {
      stepStrike(b, p);
    } else if (b.st === 'block' || b.st === 'duck') {
      if (b.t >= 26) {
        setSt(b, 'idle');
        b.wait = 10 + Math.floor(Math.random() * 16);
      }
    } else if (b.st === 'walk') {
      if (d <= 44) {
        setSt(b, 'idle');
        b.wait = 6;
      } else b.x += b.facing * 1.5;
    } else if (b.st === 'idle') {
      if (p.st === 'punch' && p.t === 1 && d < 64) {
        // Reacts to a punch that just started
        const r = Math.random();
        if (r < 0.4) setSt(b, 'block');
        else if (r < 0.6) setSt(b, 'duck');
      } else if (b.t >= b.wait) {
        const r = Math.random();
        if (d > 46) setSt(b, 'walk');
        else if (r < 0.32) setSt(b, 'jab');
        else if (r < 0.5) setSt(b, 'hook');
        else if (r < 0.7) setSt(b, 'sweep');
        else if (r < 0.84) setSt(b, 'duck');
        else setSt(b, 'block');
      }
    }
    if (b.st !== 'ko' && Math.abs(p.x - b.x) < 28) b.x = p.x - 28 * b.facing;
    b.x = clampN(b.x, 24, W - 24);
  }

  function startFight() {
    flow.phase = 'fight';
    flow.t = 0;
    fight.active = true;
    fight.intro = 0;
    fight.flashIn = 30;
    fight.timer = 99;
    fight.timerF = 0;
    fight.koWho = '';
    fight.koT = 0;
    fight.msg = '';
    fight.punchQ = false;
    fight.blockHeld = false;
    fight.p = newFighter('chad', 130, 1);
    fight.b = newFighter('boss', 340, -1);
    fight.fish = [];
    for (let i = 0; i < 7; i++) {
      fight.fish.push({
        x: Math.random() * W, y: 40 + Math.random() * 130,
        dir: Math.random() < 0.5 ? 1 : -1, sp: 0.3 + Math.random() * 0.6,
        col: ['#ff8a3a', '#f4f4f4', '#ffd23a', '#7fd0ff'][i % 4],
      });
    }
    fight.bubbles = [];
    for (let i = 0; i < 14; i++) {
      fight.bubbles.push({ x: Math.random() * W, y: Math.random() * FIGHT_FLOOR, r: 1 + Math.floor(Math.random() * 2), sp: 0.3 + Math.random() * 0.5 });
    }
  }

  // Intro, then the round runs. KO and timeout decide the fight.
  function fightStep() {
    const p = fight.p;
    const b = fight.b;
    tickBody(p);
    tickBody(b);
    if (fight.flashIn > 0) fight.flashIn--;
    fight.msg = '';
    for (const f of fight.fish) {
      f.x += f.dir * f.sp;
      if (f.x < -12) f.x = W + 12;
      if (f.x > W + 12) f.x = -12;
    }
    for (const bb of fight.bubbles) {
      bb.y -= bb.sp;
      if (bb.y < 14) {
        bb.y = FIGHT_FLOOR - 4;
        bb.x = Math.random() * W;
      }
    }
    if (fight.intro < 120) {
      fight.intro++;
      fight.msg = fight.intro < 60 ? 'ROUND 1' : 'FIGHT!';
      if (p.st !== 'idle') setSt(p, 'idle');
      if (b.st !== 'idle') setSt(b, 'idle');
      fight.punchQ = false;
      return;
    }
    if (fight.koWho) {
      fight.koT++;
      if (fight.koT < 60) fight.msg = 'K.O.';
      if (fight.koT > 120) {
        if (fight.koWho === 'boss') winFight();
        else startFight();
      }
      return;
    }
    playerFightStep();
    bossStep();
    if (++fight.timerF >= 60) {
      fight.timerF = 0;
      fight.timer--;
      if (fight.timer <= 0) {
        fight.koT = 0;
        if (p.hp >= b.hp) {
          fight.koWho = 'boss';
          setSt(b, 'ko');
        } else {
          fight.koWho = 'chad';
          setSt(p, 'ko');
        }
      }
    }
  }

  function winFight() {
    fight.active = false;
    flow.phase = 'end';
    state.won = true;
  }


  // ---------- fight stage: aquarium ----------
  const mixHex = (a, b, t) => {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const A = rgb(a);
    const B = rgb(b);
    const k = clampN(t, 0, 1);
    const m = (j) => Math.round(lerp(A[j], B[j], k));
    return `rgb(${m(0)},${m(1)},${m(2)})`;
  };

  let aquaArt = null;

  // Static tank: teal water, light rays, glass pillars, seaweed, coral and a tiled floor at FIGHT_FLOOR.
  function buildAquarium() {
    const cv = makeLayer(W, H);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let y = 0; y < FIGHT_FLOOR; y++) {
      const t = y / FIGHT_FLOOR;
      fr(c, 0, y, W, 1, t < 0.5 ? mixHex('#2a9ab5', '#1a6e8c', t * 2) : mixHex('#1a6e8c', '#0b3550', (t - 0.5) * 2));
    }
    c.fillStyle = 'rgba(200,250,255,0.08)';
    for (let i = 0; i < 6; i++) {
      const x = 30 + i * 84;
      c.beginPath();
      c.moveTo(x, 10);
      c.lineTo(x + 24, 10);
      c.lineTo(x + 70, FIGHT_FLOOR);
      c.lineTo(x + 40, FIGHT_FLOOR);
      c.closePath();
      c.fill();
    }
    for (let x = 0; x < W; x += 120) {
      fr(c, x, 10, 5, FIGHT_FLOOR - 10, 'rgba(180,240,255,0.20)');
      fr(c, x + 5, 10, 1, FIGHT_FLOOR - 10, 'rgba(255,255,255,0.14)');
    }
    fr(c, 0, 0, W, 8, '#1b2f3a');
    fr(c, 0, 8, W, 2, '#4a7584');
    fr(c, 0, 10, W, 1, '#0a1a22');
    for (let i = 0; i < 9; i++) {
      const x = 14 + i * 56 + (i % 2) * 9;
      const h = 46 + ((i * 37) % 40);
      for (let y = 0; y < h; y++) {
        const sx = x + Math.round(Math.sin(y * 0.22 + i) * 3);
        fr(c, sx, FIGHT_FLOOR - 1 - y, 3, 1, y % 9 < 2 ? '#49b07a' : '#2e8b57');
      }
    }
    [[58, '#ff7f6e'], [176, '#f2a04a'], [300, '#e0557a'], [424, '#ff9b8a']].forEach(([x, col]) => {
      blob(c, x, FIGHT_FLOOR - 3, 5, col);
      blob(c, x + 3, FIGHT_FLOOR - 6, 3, shade(col, 30));
    });
    for (let y = FIGHT_FLOOR; y < H; y++) {
      fr(c, 0, y, W, 1, y === FIGHT_FLOOR ? '#f3e6c2' : mixHex('#c9b38a', '#9c8562', (y - FIGHT_FLOOR) / (H - FIGHT_FLOOR)));
    }
    for (let row = FIGHT_FLOOR + 7; row < H; row += 8) fr(c, 0, row, W, 1, '#7d6b4e');
    for (let row = FIGHT_FLOOR + 1; row < H; row += 8) {
      const off = (Math.floor((row - FIGHT_FLOOR) / 8) % 2) * 16;
      for (let x = off; x < W; x += 32) fr(c, x, row, 1, 6, '#7d6b4e');
    }
    return cv;
  }

  function initAquarium() {
    fight.fish = [];
    for (let i = 0; i < 7; i++) {
      fight.fish.push({
        x: Math.random() * W, y: 40 + Math.random() * 130,
        dir: Math.random() < 0.5 ? 1 : -1, sp: 0.3 + Math.random() * 0.6,
        col: ['#ff8a3a', '#f4f4f4', '#ffd23a', '#7fd0ff'][i % 4],
      });
    }
    fight.bubbles = [];
    for (let i = 0; i < 14; i++) {
      fight.bubbles.push({ x: Math.random() * W, y: Math.random() * FIGHT_FLOOR, r: 1 + Math.floor(Math.random() * 2), sp: 0.3 + Math.random() * 0.5 });
    }
  }

  function stepAquarium() {
    for (const f of fight.fish) {
      f.x += f.dir * f.sp;
      if (f.x < -12) f.x = W + 12;
      if (f.x > W + 12) f.x = -12;
    }
    for (const bb of fight.bubbles) {
      bb.y -= bb.sp;
      if (bb.y < 14) {
        bb.y = FIGHT_FLOOR - 4;
        bb.x = Math.random() * W;
      }
    }
  }

  function drawFish(f) {
    const x = Math.round(f.x);
    const y = Math.round(f.y);
    const d = f.dir;
    const tailX = d > 0 ? x - 7 : x + 4;
    const eyeX = d > 0 ? x + 2 : x - 3;
    fr(ctx, tailX, y, 3, 4, shade(f.col, -35));
    fr(ctx, x - 4, y, 8, 4, f.col);
    fr(ctx, x - 4, y + 1, 8, 1, 'rgba(255,255,255,0.35)');
    fr(ctx, x - 1, y - 1, 2, 1, shade(f.col, -20));
    fr(ctx, eyeX, y + 1, 1, 1, '#111111');
  }

  function drawAquarium() {
    if (!aquaArt) aquaArt = buildAquarium();
    ctx.drawImage(aquaArt, 0, 0);
    for (const f of fight.fish) drawFish(f);
    for (const bb of fight.bubbles) fr(ctx, Math.round(bb.x), Math.round(bb.y), bb.r, bb.r, 'rgba(230,250,255,0.75)');
  }

  // SF2-style bars: lagged white damage trail, yellow health with orange lower half. Names and round timer.
  function drawFightHUD() {
    const p = fight.p;
    const b = fight.b;
    const BW = 186;
    const BH = 12;
    const BY = 18;
    const bar = (x, f, left) => {
      fr(ctx, x - 2, BY - 2, BW + 4, BH + 4, '#06060a');
      fr(ctx, x, BY, BW, BH, '#4a0c0c');
      const lagW = Math.round((BW * f.lag) / 100);
      const hpW = Math.round((BW * f.hp) / 100);
      const lx = left ? x : x + BW - lagW;
      fr(ctx, lx, BY, lagW, BH, '#f4f4f4');
      const hx = left ? x : x + BW - hpW;
      fr(ctx, hx, BY, hpW, BH / 2, '#ffef5a');
      fr(ctx, hx, BY + BH / 2, hpW, BH / 2, '#e09a1a');
    };
    bar(12, p, true);
    bar(W - 12 - BW, b, false);
    text('Chad', 12, 44, 'left', 10, '#ffe08a');
    text('Crime Boss', W - 12, 44, 'right', 10, '#ffe08a');
    fr(ctx, W / 2 - 20, 12, 40, 24, '#06060a');
    fr(ctx, W / 2 - 18, 14, 36, 20, '#2a1a0a');
    text(String(Math.max(0, fight.timer)).padStart(2, '0'), W / 2, 30, 'center', 16, '#ffef5a');
    if (fight.msg) {
      fr(ctx, 0, 108, W, 40, 'rgba(12,8,24,0.55)');
      const ko = fight.msg === 'K.O.';
      text(fight.msg, W / 2, 137, 'center', ko ? 28 : 24, ko ? '#ff5a4a' : '#ffef5a');
    }
  }

  function drawFightScreen() {
    drawAquarium();
    const p = fight.p;
    const b = fight.b;
    fr(ctx, Math.round(p.x) - 14, FIGHT_FLOOR - 1, 28, 2, 'rgba(0,0,0,0.35)');
    fr(ctx, Math.round(b.x) - 16, FIGHT_FLOOR - 1, 32, 2, 'rgba(0,0,0,0.35)');
    drawFighter(p, p.x, FIGHT_FLOOR);
    drawFighter(b, b.x, FIGHT_FLOOR);
    drawParticles(0);
    drawFightHUD();
  }

  // ---------- pier cutscene ----------
  // Beats: Chad raises his arms, the boss runs in from off-screen and tackles him, the board flies off,
  // both fall, and the scene fades into the aquarium where the fight starts.
  function startCutscene() {
    flow.phase = 'cutscene';
    flow.t = 0;
    robbers = [];
    boards = [];
    keys.clear();
    jumpQueued = false;
    throwQueued = false;
    cut.chad = newFighter('chad', 210, 1);
    cut.chad.victory = true;
    cut.boss = newFighter('boss', W + 60, -1);
    cut.boss.st = 'walk';
    cut.board = { x: 231, y: GROUND - 100, vx: 0, vy: 0, angle: -Math.PI / 2, spin: 0, held: true };
    cut.tackled = -1;
    cut.shake = 0;
    cut.crash = -1;
    cut.tank = 0;
    initAquarium();
  }

  function updateCutscene() {
    const T = ++flow.t;
    const c = cut.chad;
    const b = cut.boss;
    tickBody(c);
    tickBody(b);
    stepAquarium();
    updateParticles();
    if (cut.tackled < 0) {
      // Beat 1 (0-90): Chad has beaten everyone and raises his arms. The board stays raised.
      // Beat 2: the boss runs in from off-screen to the right.
      if (T >= 90) {
        b.x -= 4.4;
        if (b.x <= c.x + 36) {
          cut.tackled = T;
          b.x = c.x + 36;
          b.st = 'idle';
          b.lean = 8;
          b.extend = 1;
          c.victory = false;
          c.lean = -6;
          // Beat 4: the board leaves Chad's hands.
          cut.board = { x: c.x + 21, y: GROUND - 100, vx: 2.6, vy: -4.8, angle: cut.board.angle, spin: 0.22, held: false };
          cut.shake = 7;
          burst(c.x, GROUND - 20, '#ffffff', '#c8d8e0', 10);
        }
      }
    } else {
      const k = T - cut.tackled;
      // Chad and the boss go over backwards together, to the left.
      // Tilt is capped so the pair topples back onto the deck instead of sprawling through it.
      c.tilt = Math.max(-0.9, c.tilt - 0.03);
      b.tilt = Math.max(-0.7, b.tilt - 0.025);
      if (k < 30) {
        c.x -= 0.6;
        b.x -= 0.6;
      }
      if (cut.board && !cut.board.held) {
        cut.board.x += cut.board.vx;
        cut.board.y += cut.board.vy;
        cut.board.vy += 0.18;
        cut.board.angle += cut.board.spin;
      }
      cut.shake *= 0.88;
      // Beat 5: both crash into the aquarium. The scene fades to the tank and the fight starts.
      if (k >= 50) {
        if (cut.crash < 0) {
          cut.crash = 0;
          burst(c.x, FIGHT_FLOOR - 40, '#ffffff', '#9fe0ff', 14);
          cut.shake = 9;
        }
        cut.crash++;
        cut.tank = Math.min(1, cut.crash / 40);
        cut.shake *= 0.9;
        if (cut.crash >= 50) {
          startFight();
          return;
        }
      }
    }
    if (cut.board && cut.board.held) {
      cut.board.x = c.x + 21;
      cut.board.y = GROUND - 100;
    }
    c.x = clampN(c.x, 40, W);
    b.x = clampN(b.x, 40, W + 80);
  }

  function drawCutscene() {
    const floor = lerp(GROUND, FIGHT_FLOOR, cut.tank);
    ctx.save();
    if (cut.shake > 0.5) {
      ctx.translate(Math.round((Math.random() - 0.5) * cut.shake), Math.round((Math.random() - 0.5) * cut.shake));
    }
    const art = levelArt[2];
    ctx.drawImage(art.sky, 0, 0);
    drawWrapped(art.mountain, 0);
    drawWrapped(art.scene, 0);
    if (cut.tank > 0) {
      ctx.globalAlpha = cut.tank;
      drawAquarium();
      ctx.globalAlpha = 1;
    }
    const c = cut.chad;
    const b = cut.boss;
    fr(ctx, Math.round(c.x) - 14, Math.round(floor) - 1, 28, 2, 'rgba(0,0,0,0.35)');
    fr(ctx, Math.round(b.x) - 16, Math.round(floor) - 1, 32, 2, 'rgba(0,0,0,0.35)');
    drawFighter(c, c.x, floor);
    if (cut.board) drawBoard(cut.board, 0);
    drawFighter(b, b.x, floor);
    drawParticles(0);
    ctx.restore();
  }

  // ---------- victory card and surf transit ----------
  function startVictory() {
    flow.phase = 'victory';
    flow.t = 0;
    // The next level is fixed here, so a level change during the ride cannot push the index past the end.
    flow.next = Math.min(state.level + 1, LEVELS.length - 1);
    robbers = [];
    boards = [];
    keys.clear();
    jumpQueued = false;
    throwQueued = false;
  }

  function startSurf() {
    flow.phase = 'surf';
    flow.t = 0;
    flow.ride = true;
    state.invuln = 0;
    robbers = [];
    boards = [];
  }

  // Starts level i with the surfer back on the sand at the left edge.
  function enterLevel(i) {
    flow.phase = 'play';
    flow.t = 0;
    flow.ride = false;
    startLevel(i);
    player.x = 40;
    player.y = GROUND;
    player.vx = 0;
    player.vy = 0;
    player.kb = 0;
    player.onGround = true;
    player.wasOnGround = true;
    player.landT = 0;
    player.throwF = -1;
    player.facing = 1;
    camX = 0;
    throwCooldown = 0;
    jumpBuffer = 0;
    coyote = 0;
    jumpQueued = false;
    throwQueued = false;
    particles = [];
    state.invuln = 60;
  }

  function updateTransition() {
    flow.t++;
    updateParticles();
    updatePose();
    player.animT++;
    if (flow.phase === 'victory' && flow.t >= 150) startSurf();
    else if (flow.phase === 'surf' && flow.t >= 480) enterLevel(flow.next);
  }

  function drawVictory() {
    const a = Math.min(1, flow.t / 30);
    fr(ctx, 0, 0, W, H, `rgba(8,4,16,${(0.55 * a).toFixed(2)})`);
    text('VICTORY!', W / 2, H / 2 - 14, 'center', 38, '#ffe08a');
    text(`${LEVELS[state.level].name} CLEARED`, W / 2, H / 2 + 12, 'center', 12, '#fff6d8');
    text(`Robbers stopped: ${state.score}`, W / 2, H / 2 + 30, 'center', 10, '#d9cfa8');
  }

  // Surfer rides a wave along the coast toward the next level.
  function drawSurfTransit() {
    const T = flow.t;
    const nextIdx = Math.min(state.level + 1, LEVELS.length - 1);
    const next = levelArt[nextIdx];
    ctx.drawImage(next.sky, 0, 0);
    drawWrapped(next.mountain, T * 0.4);
    const off = T * 2.4;
    const waveY = (x) => Math.round(160 + Math.sin((x + off) * 0.03) * 4 + Math.sin((x + off) * 0.11 + 1.3) * 1.5);
    for (let x = 0; x < W; x += 2) {
      const y0 = waveY(x);
      fr(ctx, x, y0, 2, H - y0, '#2a7fb8');
      fr(ctx, x, y0 + 8, 2, H - y0 - 8, '#1d64a0');
      fr(ctx, x, y0, 2, 2, '#f4fbff');
      fr(ctx, x, y0 + 2, 2, 1, '#a9dcf2');
    }
    const cx = 150;
    const sy = waveY(cx) - 1;
    drawBoard({ x: cx, y: sy + 2, angle: 0 }, 0);
    player.facing = 1;
    drawSurfer(cx, sy);
    if (T % 2 === 0) {
      fr(ctx, cx - 14 - Math.floor(Math.random() * 8), sy - Math.floor(Math.random() * 6), 1, 1, '#ffffff');
    }
    text('SURFING THE COAST', W / 2, 30, 'center', 14, '#ffe08a');
    text(`NEXT: ${LEVELS[nextIdx].name}`, W / 2, 46, 'center', 10, '#fff6d8');
    fr(ctx, 60, 250, W - 120, 6, 'rgba(0,0,0,0.4)');
    fr(ctx, 60, 250, Math.round(((W - 120) * T) / 480), 6, '#ffe08a');
    if (T > 440) fr(ctx, 0, 0, W, H, `rgba(0,0,0,${Math.min(1, (T - 440) / 40).toFixed(2)})`);
  }


  // ---------- secret level select ----------
  // Small SECRET button in the bottom-left corner. It opens a panel that jumps to any level or the boss fight.
  const secret = { open: false };
  const SEC_BTN = { x: 6, y: 250, w: 60, h: 14 };
  const SEC_OPTS = [
    { id: 0, label: 'STATE STREET' },
    { id: 1, label: 'BEACH' },
    { id: 2, label: 'SANTA BARBARA PIER' },
    { id: 'fight', label: 'BOSS FIGHT' },
  ];
  const SEC_PANEL = { x: 130, y: 70, w: 220, h: 118 };
  const secOptRect = (i) => ({ x: SEC_PANEL.x + 12, y: SEC_PANEL.y + 26 + i * 22, w: SEC_PANEL.w - 24, h: 18 });

  // Hidden while a cutscene, victory card or surf ride is running, so those cannot be cut short.
  function secretAvailable() {
    return state.screen !== 'play' || flow.phase === 'play' || flow.phase === 'fight';
  }

  function chooseSecret(id) {
    secret.open = false;
    keys.clear();
    jumpQueued = false;
    throwQueued = false;
    fight.punchQ = false;
    fight.blockHeld = false;
    startGame();
    if (id === 'fight') {
      enterLevel(2);
      startFight();
    } else {
      enterLevel(id);
    }
  }

  // Returns true when the click was used by the secret button or its panel, so it does not also punch or throw.
  function handleSecretClick(p) {
    if (!secretAvailable()) return false;
    if (secret.open) {
      const i = SEC_OPTS.findIndex((o, k) => inRect(p.x, p.y, secOptRect(k)));
      if (i >= 0) chooseSecret(SEC_OPTS[i].id);
      else secret.open = false;
      return true;
    }
    if (inRect(p.x, p.y, SEC_BTN)) {
      secret.open = true;
      return true;
    }
    return false;
  }

  function drawSecret() {
    if (!secretAvailable()) return;
    const b = SEC_BTN;
    const hot = (mouse.inside && inRect(mouse.x, mouse.y, b)) || secret.open;
    fr(ctx, b.x - 1, b.y - 1, b.w + 2, b.h + 2, '#0b0a12');
    fr(ctx, b.x, b.y, b.w, b.h, hot ? '#f2c94c' : '#2b2233');
    text('SECRET', b.x + b.w / 2, b.y + 10, 'center', 8, hot ? '#1b1020' : '#fff6d8');
    if (!secret.open) return;
    fr(ctx, 0, 0, W, H, 'rgba(8,4,16,0.45)');
    const P = SEC_PANEL;
    fr(ctx, P.x - 2, P.y - 2, P.w + 4, P.h + 4, '#0b0a12');
    fr(ctx, P.x, P.y, P.w, P.h, '#1d1a2b');
    fr(ctx, P.x, P.y, P.w, 2, '#f2c94c');
    text('LEVEL SELECT', W / 2, P.y + 16, 'center', 11, '#ffe08a');
    SEC_OPTS.forEach((o, i) => {
      const r = secOptRect(i);
      const hover = mouse.inside && inRect(mouse.x, mouse.y, r);
      fr(ctx, r.x, r.y, r.w, r.h, hover ? '#f2c94c' : '#2b2233');
      text(`${i + 1}. ${o.label}`, r.x + 8, r.y + 12, 'left', 9, hover ? '#1b1020' : '#fff6d8');
    });
    text('1-4 or click · click outside to close', W / 2, P.y + P.h - 8, 'center', 7, '#d9cfa8');
  }

  // ---------- loop ----------
  // ?debug=1 exposes state for the browser tests only.
  if (new URLSearchParams(location.search).has('debug')) {
    window.sbDebug = {
      state, LEVELS, startLevel, startGame, flow, fight, cut, startFight, startCutscene, startVictory, enterLevel,
      ATK, newFighter, resolveHit, fightStep,
      get robbers() { return robbers; }, get player() { return player; }, get cooldown() { return throwCooldown; },
    };
  }
  loadCustom();
  resetGame();
  enterMenu('menu', 0);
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
    drawSecret();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
