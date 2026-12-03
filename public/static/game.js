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

  // Customizable colours. The choice indexes are saved in localStorage.
  const BOARD_CHOICES = [
    { name: 'Ocean', hex: '#1f6fd1' },
    { name: 'Sunset', hex: '#e8643a' },
    { name: 'Lime', hex: '#5cc24a' },
    { name: 'Pink', hex: '#e75480' },
    { name: 'Gold', hex: '#e8b13a' },
    { name: 'Black', hex: '#2a2a2a' },
  ];
  const JEANS_CHOICES = [
    { name: 'Classic', hex: '#3b6ea8' },
    { name: 'Black', hex: '#2b2d33' },
    { name: 'Khaki', hex: '#a68a5b' },
    { name: 'Faded', hex: '#6f8fb0' },
    { name: 'Dark', hex: '#243a5c' },
    { name: 'White', hex: '#d9dde3' },
  ];
  const custom = { board: 0, jeans: 0 };
  const boardHex = () => BOARD_CHOICES[custom.board].hex;
  // Light and dark shades of a jeans colour. The far leg is darker so it reads as behind.
  function jeansSet(hex, far) {
    const a = far ? -28 : 0;
    return { j: shade(hex, a), jl: shade(hex, a + 30), jd: shade(hex, a - 40) };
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
      for (const p of PLATFORMS) out.push({ x: k * SEG + p.x, y: p.y, w: p.w });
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
  function buildSky(c) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#4f9fd6');
    g.addColorStop(0.55, '#b9e2f5');
    g.addColorStop(1, '#fbe0b5');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    blob(c, 400, 40, 26, 'rgba(255,250,220,0.35)');
    for (const [x, y, r] of [[90, 40, 12], [110, 36, 14], [130, 42, 10], [300, 28, 9], [320, 31, 11]]) {
      blob(c, x, y, r, 'rgba(255,255,255,0.85)');
    }
  }

  function buildMountains(c) {
    const layers = [
      { base: 92, amp: 12, col: '#b4a8d8' },
      { base: 124, amp: 8, col: '#7f8fbf' },
    ];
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

  function drawLeg(c, hx, hipY, thigh, knee, sh) {
    const g = legOffsets(hx, thigh, knee);
    limb(c, hx, hipY, g.kx, hipY + g.ky, 6, 5, 1, sh.j, sh.jl, sh.jd);
    limb(c, g.kx, hipY + g.ky, g.ax, hipY + g.ay, 5, 3.5, 0.8, sh.j, sh.jl, sh.jd);
    fr(c, g.ax - 2, hipY + g.ay - 1, 6, 2, COL.sandal);
    fr(c, g.ax + 1, hipY + g.ay - 2, 1, 1, COL.sandal);
  }

  function armPoints(sx, sy, a, e) {
    const [ux, uy] = seg(a, 8);
    const [fx, fy] = seg(a + e, 7);
    return { ex: sx + ux, ey: sy + uy, hx: sx + ux + fx, hy: sy + uy + fy };
  }

  function drawArm(c, sx, sy, a, e, tone) {
    const p = armPoints(sx, sy, a, e);
    limb(c, sx, sy, p.ex, p.ey, 5, 4, 1.2, tone.base, tone.light, tone.shade);
    limb(c, p.ex, p.ey, p.hx, p.hy, 4, 3, 0.3, tone.base, tone.light, tone.shade);
    blob(c, p.hx, p.hy, 2, tone.base);
    fr(c, p.hx - 1, p.hy - 1, 1, 1, tone.light);
  }

  // Upright board gripped at hand x. Bottom edge sits at the feet line.
  function drawBoardInHand(c, hx) {
    fr(c, hx - 2, -32, 4, 30, boardHex());
    fr(c, hx - 1, -32, 1, 30, '#ffffff');
    fr(c, hx - 2, -32, 4, 2, '#7fb6ff');
    fr(c, hx - 1, -4, 2, 2, '#222222');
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

  const ROBBER_ROWS = [
    '....bbbbbb....',
    '...bbbbbbbb...',
    '..bbbbbbbbbb..',
    '.bbbbbbbbbbbb.',
    '..bkkkkkkkkb..',
    '..bkyykkyykb..',
    '..bkkkkkkkkb..',
    '..bmmmmmmmmb..',
    '.gggGGgggGggg.',
    'gggggggggggggg',
    'gGggggggggggGg',
    'gGggggggggggGg',
    'gggggggggggggg',
    'gGggggggggggGg',
    '.gggggggggggg.',
    '..pppppppppp..',
  ];
  const ROBBER_PAL = { b: '#151515', k: '#c98f63', y: '#ffffff', m: '#b3262e', g: '#4a4f5c', G: '#353a46', p: COL.robberPants };

  const HEART_ROWS = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

  // ---------- game state ----------
  const keys = new Set();
  const mouse = { x: 0, y: 0, inside: false };
  const state = { lives: MAX_LIVES, score: 0, wave: 0, over: false, invuln: 0, banner: '', bannerT: 0, waveTimer: 150, screen: 'menu' };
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
    state.invuln = 60;
    state.banner = '';
    state.bannerT = 0;
    state.waveTimer = 150;
  }

  // ---------- input ----------
  addEventListener('keydown', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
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
      jumpQueued = true;
      if (state.over) resetGame();
    }
    if (e.code === 'KeyR' && state.over) resetGame();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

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
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.focus();
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
    if (state.screen !== 'play') {
      const hit = menuLayout().find((b) => inRect(p.x, p.y, b));
      if (hit) activateMenu(hit.id);
      return;
    }
    if (state.over) {
      resetGame();
      return;
    }
    throwQueued = true;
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
    state.wave++;
    const n = 4 + Math.floor(Math.random() * 4); // 4..7 robbers
    state.banner = `WAVE ${state.wave}`;
    state.bannerT = 120;
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      robbers.push({
        x: player.x + 7 + side * (W / 2 + 40 + Math.random() * 90),
        dir: -side,
        speed: (1.1 + Math.random() * 0.6) * S,
        legT: Math.random() * 6,
        delay: i * 18 + Math.floor(Math.random() * 14),
        alive: true,
      });
    }
  }

  function nextWaveFrames() {
    return Math.max(260, 500 - state.wave * 25) + Math.floor(Math.random() * 90);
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
    if (state.over) {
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
    state.waveTimer--;
    if (state.waveTimer <= 0) {
      spawnWave();
      state.waveTimer = nextWaveFrames();
    }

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
    ctx.drawImage(robberTop, -7, -28);
    // Money sack over the back shoulder
    fr(ctx, -11, -22, 5, 7, '#e8e0c8');
    fr(ctx, -11, -23, 5, 1, '#9c8a5a');
    fr(ctx, -10, -18, 3, 1, '#e8b13a');
    ctx.restore();
  }

  function drawSurfer(cx) {
    if (state.invuln > 0 && Math.floor(state.invuln / 4) % 2 === 0) return;
    const P = player.pose;
    const fy = Math.round(player.y);

    // Feet sit at local y = -2 regardless of pose. The lowest ankle sets the hip height.
    const fLeg = legOffsets(2, P.fT, P.fK);
    const bLeg = legOffsets(-2, P.bT, P.bK);
    const hipY = Math.round(-2 - Math.max(fLeg.ay, bLeg.ay) + P.bob);
    const shoulderY = hipY - 18;
    const nearSh = { x: 5 + P.lean * 0.8, y: shoulderY };
    const farSh = { x: -5 + P.lean * 0.8, y: shoulderY };
    const hand = armPoints(nearSh.x, nearSh.y, P.fA, P.fE);

    ctx.save();
    ctx.translate(cx, fy);
    ctx.scale(player.facing, 1);

    // Far side first, so the near side draws over it
    drawArm(ctx, farSh.x, farSh.y, P.bA, P.bE, SK_FAR);
    const jeans = JEANS_CHOICES[custom.jeans].hex;
    const nearJ = jeansSet(jeans, false);
    const farJ = jeansSet(jeans, true);
    drawLeg(ctx, -2, hipY, P.bT, P.bK, farJ);
    drawLeg(ctx, 2, hipY, P.fT, P.fK, nearJ);
    drawTorso(ctx, hipY - 20, P.lean, nearJ.j);
    ctx.drawImage(headImg, Math.round(P.lean) - 6, hipY - 30);

    // Board stays in hand until the release frame
    const inRelease = player.throwF >= THROW_RELEASE && player.throwF < THROW_RELEASE + 4;
    if (!inRelease) drawBoardInHand(ctx, hand.hx);
    drawArm(ctx, nearSh.x, nearSh.y, P.fA, P.fE, SK);

    ctx.restore();
  }

  function drawBoard(b, cam) {
    ctx.save();
    ctx.translate(Math.round(b.x - cam), Math.round(b.y));
    ctx.rotate(b.angle);
    fr(ctx, -7, -2, 14, 4, boardHex());
    fr(ctx, -7, -1, 14, 1, '#ffffff');
    fr(ctx, 5, -2, 2, 4, '#7fb6ff');
    fr(ctx, -1, 2, 3, 2, '#222222');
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
    if (state.bannerT > 0) text(state.banner, W / 2, 60, 'center', 16, '#ffe08a');
  }

  function drawGameOver() {
    fr(ctx, 0, 0, W, H, 'rgba(0,0,0,0.6)');
    text('WIPED OUT', W / 2, H / 2 - 30, 'center', 28);
    text(`Robbers stopped: ${state.score}`, W / 2, H / 2 + 4, 'center', 12);
    text('Click, Space, or R to ride again  ·  Esc for menu', W / 2, H / 2 + 28, 'center', 9);
  }

  function render() {
    if (state.screen !== 'play') {
      renderMenu();
      return;
    }
    const cam = camR();
    ctx.drawImage(skyLayer, 0, 0);
    drawWrapped(mountainLayer, cam * 0.3);
    drawWrapped(cityLayer, cam);
    if (mouse.inside && !state.over) drawAimPreview(cam);
    for (const r of robbers) drawRobber(r, cam);
    for (const b of boards) drawBoard(b, cam);
    drawSurfer(Math.round(player.x + 7 - cam));
    drawParticles(cam);
    if (mouse.inside && !state.over) drawReticle();
    drawHUD();
    if (state.over) drawGameOver();
  }

  // ---------- build assets ----------
  const skyLayer = makeLayer(W, H);
  buildSky(skyLayer.getContext('2d'));
  const mountainLayer = makeLayer(SEG, H);
  buildMountains(mountainLayer.getContext('2d'));
  const cityLayer = makeLayer(SEG, H);
  buildCity(cityLayer.getContext('2d'));
  const headImg = makeSprite(HEAD_ROWS, HEAD_PAL);
  const robberTop = spriteCanvas(ROBBER_ROWS, ROBBER_PAL);
  const heartImg = spriteCanvas(HEART_ROWS, { X: '#e0484f' });

  // ---------- main menu and customize ----------
  function inRect(x, y, b) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  function menuItems() {
    return state.screen === 'menu' ? ['play', 'customize'] : ['board', 'jeans', 'back'];
  }

  function menuLayout() {
    if (state.screen === 'menu') {
      return [
        { id: 'play', x: 170, y: 124, w: 140, h: 26, label: 'PLAY' },
        { id: 'customize', x: 170, y: 160, w: 140, h: 26, label: 'CUSTOMIZE' },
      ];
    }
    const out = [];
    BOARD_CHOICES.forEach((c, i) => out.push({ id: `board:${i}`, x: 112 + i * 44, y: 78, w: 36, h: 20, color: c.hex }));
    JEANS_CHOICES.forEach((c, i) => out.push({ id: `jeans:${i}`, x: 112 + i * 44, y: 138, w: 36, h: 20, color: c.hex }));
    out.push({ id: 'back', x: 190, y: 204, w: 100, h: 26, label: 'BACK' });
    return out;
  }

  function cycleChoice(row, dir) {
    if (row === 'board') custom.board = (custom.board + dir + BOARD_CHOICES.length) % BOARD_CHOICES.length;
    if (row === 'jeans') custom.jeans = (custom.jeans + dir + JEANS_CHOICES.length) % JEANS_CHOICES.length;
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
    else if (id.startsWith('board:')) {
      custom.board = Number(id.split(':')[1]);
      saveCustom();
    } else if (id.startsWith('jeans:')) {
      custom.jeans = Number(id.split(':')[1]);
      saveCustom();
    }
  }

  function menuKey(code) {
    const items = menuItems();
    const n = items.length;
    const cur = items[menu.sel];
    if (code === 'ArrowUp' || code === 'KeyW') menu.sel = (menu.sel + n - 1) % n;
    else if (code === 'ArrowDown' || code === 'KeyS') menu.sel = (menu.sel + 1) % n;
    else if (code === 'ArrowLeft' || code === 'KeyA') cycleChoice(cur, -1);
    else if (code === 'ArrowRight' || code === 'KeyD') cycleChoice(cur, 1);
    else if (code === 'Enter' || code === 'Space') {
      if (cur === 'board' || cur === 'jeans') cycleChoice(cur, 1);
      else activateMenu(cur);
    } else if (code === 'Escape' && state.screen !== 'menu') {
      enterMenu('menu', 1);
    }
  }

  function saveCustom() {
    try {
      localStorage.setItem('sbsurf-custom', JSON.stringify(custom));
    } catch (e) {
      // Storage unavailable: choices last only for this visit.
    }
  }

  function loadCustom() {
    try {
      const s = JSON.parse(localStorage.getItem('sbsurf-custom') || 'null');
      if (s && Number.isInteger(s.board) && s.board >= 0 && s.board < BOARD_CHOICES.length) custom.board = s.board;
      if (s && Number.isInteger(s.jeans) && s.jeans >= 0 && s.jeans < JEANS_CHOICES.length) custom.jeans = s.jeans;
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

  function drawRowLabel(label, y, selected) {
    if (selected) text('>', 96, y, 'left', 10, '#ffe08a');
    text(label, 112, y, 'left', 9, '#d9cfa8');
  }

  function renderMenu() {
    const cam = Math.round(menu.scroll);
    ctx.drawImage(skyLayer, 0, 0);
    drawWrapped(mountainLayer, cam * 0.3);
    drawWrapped(cityLayer, cam);
    fr(ctx, 0, 0, W, H, 'rgba(12,8,24,0.6)');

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

    text('CUSTOMIZE', W / 2, 36, 'center', 18, '#ffe08a');
    drawRowLabel('BOARD', 70, cur === 'board');
    drawRowLabel('JEANS', 130, cur === 'jeans');
    for (const b of menuLayout()) {
      if (b.color) {
        const idx = Number(b.id.split(':')[1]);
        const chosen = b.id.startsWith('board:') ? custom.board === idx : custom.jeans === idx;
        const outline = chosen ? '#ffe08a' : hovering(b) ? '#ffffff' : '#0b0a12';
        fr(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, outline);
        fr(ctx, b.x, b.y, b.w, b.h, b.color);
      } else {
        drawButton(b, b.label, hovering(b) || cur === b.id);
      }
    }
    text(BOARD_CHOICES[custom.board].name, W / 2, 114, 'center', 10);
    text(JEANS_CHOICES[custom.jeans].name, W / 2, 174, 'center', 10);
    text('A/D or click to change  ·  Esc back', W / 2, 250, 'center', 9, '#d9cfa8');
    drawSurfer(410);
  }

  // ---------- loop ----------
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
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
