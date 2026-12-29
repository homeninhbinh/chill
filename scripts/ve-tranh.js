// Vẽ tranh minh hoạ cho web: trang chủ, từng điểm chơi, và chỗ ở chưa có ảnh.
// Tranh tự vẽ bằng mã nên không vướng bản quyền. Chạy lại: node scripts/ve-tranh.js
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(import.meta.dirname, '../public/tranh');
const n = (value) => String(Math.round(value * 10) / 10);

// Màu theo thời điểm trong ngày. `nui`: từ dãy xa tới dãy gần, mỗi dãy [màu, mặt khuất, mặt đón nắng].
const MOODS = {
  sang: { troi: ['#8fd3dc', '#fdeec6'], sun: '#fff7dc', khoi: '#f3efcf', nuoc: ['#a9dcd3', '#2f9a94'], lua: ['#f3c94b', '#d99a1e'], co: ['#7dbb62', '#3f8f52'],
    nui: [['#a5d0c8', '#93c4bd', '#b9dcd2'], ['#5fa795', '#4c9484', '#7dbda6'], ['#2b7c68', '#1c6455', '#4c9a7c']] },
  chieu: { troi: ['#f58e5c', '#fee2a0'], sun: '#fff1c4', khoi: '#fbd795', nuoc: ['#fbd08a', '#d9765a'], lua: ['#f6bf4a', '#c97f24'], co: ['#a3a54f', '#5d7a44'],
    nui: [['#e8a583', '#dc9478', '#f2b893'], ['#a56a6b', '#905a61', '#c1827a'], ['#5a4358', '#47344b', '#7c5a66']] },
  trua: { troi: ['#5dbce0', '#dff4ee'], sun: '#ffffff', khoi: '#dff2ea', nuoc: ['#9fe3dc', '#189aa3'], lua: ['#e6d257', '#b9a62c'], co: ['#86c85f', '#3e9a55'],
    nui: [['#9ccfd2', '#8ac1c6', '#b3dddb'], ['#54a590', '#41917e', '#77bd9f'], ['#1f7d5f', '#13644d', '#45a077']] },
  dem: { troi: ['#0c2440', '#2f6377'], sun: '#fdf0c0', khoi: '#3d7281', nuoc: ['#2d6076', '#0b2438'], lua: ['#8a7a3a', '#5a5226'], co: ['#25594f', '#123b38'],
    nui: [['#2b566c', '#254c62', '#34647a'], ['#1c4257', '#17384c', '#25536a'], ['#0f2f3f', '#0a2533', '#17404f']] },
};

function random(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const fade = (id, from, to, stops = [1, 1]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}" stop-opacity="${stops[0]}"/><stop offset="1" stop-color="${to}" stop-opacity="${stops[1]}"/></linearGradient>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const line = (d, color, width, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const at = (x, y, scale, body, flip = 1) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale * 10) / 10 * flip} ${n(scale * 10) / 10})">${body}</g>`;

// Một ngọn núi đá vôi: sườn dựng đứng, đỉnh tròn, nắng từ bên trái.
function karst(x, base, w, h, [body, shade, light], rand, rock) {
  const l = x - w / 2;
  const r = x + w / 2;
  const top = base - h;
  const lean = (rand() - 0.5) * w * 0.16;
  const p = (dx, dy) => `${n(x + dx * w + lean * dy)} ${n(base - dy * h)}`;
  let out = path(`M${n(l)} ${n(base)}C${p(-0.44, 0.3)} ${p(-0.4, 0.5)} ${p(-0.35, 0.62)}S${p(-0.3, 0.8)} ${p(-0.24, 0.88)}S${p(-0.08, 1.01)} ${p(0.01, 1)}S${p(0.2, 0.95)} ${p(0.25, 0.82)}S${p(0.33, 0.64)} ${p(0.36, 0.55)}S${p(0.44, 0.25)} ${n(r)} ${n(base)}Z`, body);
  out += path(`M${p(0.01, 1)}C${p(0.12, 1)} ${p(0.2, 0.95)} ${p(0.25, 0.82)}S${p(0.33, 0.64)} ${p(0.36, 0.55)}S${p(0.44, 0.25)} ${n(r)} ${n(base)}L${p(0.12, 0)}C${p(0.05, 0.2)} ${p(0.19, 0.32)} ${p(0.12, 0.48)}S${p(0.02, 0.62)} ${p(0.09, 0.76)}S${p(0.02, 0.92)} ${p(0.01, 1)}Z`, shade);
  out += path(`M${p(-0.35, 0.62)}C${p(-0.32, 0.72)} ${p(-0.3, 0.8)} ${p(-0.24, 0.88)}S${p(-0.08, 1.01)} ${p(0.01, 1)}C${p(-0.08, 0.95)} ${p(-0.15, 0.9)} ${p(-0.18, 0.8)}S${p(-0.28, 0.72)} ${p(-0.35, 0.62)}Z`, light);
  if (rock) {
    for (const [dx, dy, len] of [[-0.2, 0.62, 0.2], [-0.11, 0.7, 0.26], [-0.02, 0.56, 0.17], [-0.26, 0.36, 0.14]]) {
      out += path(`M${p(dx, dy)}q${n(w * 0.035)} ${n(h * len * 0.3)} ${n(w * 0.012)} ${n(h * len)}q${n(w * -0.055)} ${n(h * len * -0.4)} ${n(w * -0.012)} ${n(-h * len)}Z`, rock, ' opacity=".55"');
    }
  }
  return out;
}

// Dãy núi nối nhau từ x0 tới x1. `gap(x)` trả về tỉ lệ cao, để chừa khe cho sông.
function range(x0, x1, base, w, h, colors, seed, { gap = () => 1, rock } = {}) {
  const rand = random(seed);
  const tops = [];
  for (let x = x0; x <= x1; x += w * (0.5 + rand() * 0.35)) {
    const tall = gap(x) * h * (0.55 + rand() * 0.45);
    if (tall > h * 0.12) tops.push([x, w * (0.75 + rand() * 0.5), tall]);
  }
  return tops.sort((a, b) => b[2] - a[2]).map(([x, wide, tall]) => karst(x, base, wide, tall, colors, rand, tall > h * 0.6 ? rock : null)).join('');
}

function sky(W, H, mood, sun) {
  const m = MOODS[mood];
  const [sx, sy, sr] = sun ?? [W * 0.7, H * 0.3, H * 0.09];
  return `<rect width="${W}" height="${H}" fill="url(#troi)"/><circle cx="${n(sx)}" cy="${n(sy)}" r="${n(sr * 2.2)}" fill="${m.sun}" opacity=".22"/><circle cx="${n(sx)}" cy="${n(sy)}" r="${n(sr * 1.5)}" fill="${m.sun}" opacity=".3"/><circle cx="${n(sx)}" cy="${n(sy)}" r="${n(sr)}" fill="${m.sun}"/>`;
}
const haze = (W, y, h) => `<rect y="${n(y - h)}" width="${W}" height="${n(h)}" fill="url(#khoi)"/>`;
const cloud = (x, y, s, color = '#fff', opacity = 0.7) => path(`M${n(x)} ${n(y)}q${n(8 * s)} ${n(-13 * s)} ${n(24 * s)} ${n(-9 * s)}q${n(12 * s)} ${n(-17 * s)} ${n(32 * s)} ${n(-5 * s)}q${n(20 * s)} ${n(-5 * s)} ${n(26 * s)} ${n(14 * s)}Z`, color, ` opacity="${opacity}"`);
const water = (W, H, y) => `<rect y="${n(y)}" width="${W}" height="${n(H - y)}" fill="url(#nuoc)"/>`;
function ripples(x0, x1, y0, y1, count, seed, color = '#fff', opacity = 0.45) {
  const rand = random(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const far = rand();
    const len = 14 + far * 46;
    d += `M${n(x0 + rand() * (x1 - x0 - len))} ${n(y0 + far * (y1 - y0))}h${n(len)}`;
  }
  return line(d, color, 2, ` opacity="${opacity}"`);
}
const birds = (list, color = '#1f4b48') => line(list.map(([x, y, s = 1]) => `M${n(x - 9 * s)} ${n(y - 3 * s)}q${n(5 * s)} ${n(-4 * s)} ${n(9 * s)} ${n(3 * s)}q${n(4 * s)} ${n(-7 * s)} ${n(9 * s)} ${n(-3 * s)}`).join(''), color, 2);

// Thuyền nan có người chèo đội nón lá.
const boat = (x, y, s = 1, flip = 1) => at(x, y, s, `${path('M-66 9q66 13 132 0l-8 7q-58 9-116 0Z', '#0b3b3a', ' opacity=".25"')}${line('M14 -22 58 10', '#7a4a24', 3)}${path('M-64 -8Q-40 0 0 0T64 -9Q52 11 34 12H-34Q-54 11 -64 -8Z', '#8a5229')}${path('M-64 -8Q-40 0 0 0T64 -9Q61 -3 58 1 30 6 0 6T-59 1Z', '#b97a3e')}
${path('M-2 0q-4-24 9-26 13 1 11 26Z', '#c8402f')}${path('M8 -26q6 1 8 6l1 20h1q1-24-10-26Z', '#a22f25')}<circle cx="8" cy="-31" r="6" fill="#e9b48a"/>${path('M-10 -31 8 -45 26 -31Q8 -25 -10 -31Z', '#f8e3a6')}${path('M8 -45 26 -31Q17 -28 8 -28Z', '#dcb866')}
${path('M-36 -1q-2-19 7-20 10 1 9 21Z', '#f4f0e2')}<circle cx="-29" cy="-25" r="5" fill="#e9b48a"/>${path('M-43 -25 -29 -37 -15 -25Q-29 -20 -43 -25Z', '#f8e3a6')}${path('M-29 -37 -15 -25Q-22 -23 -29 -22Z', '#dcb866')}`, flip);

// Mái đình cong: hai đầu đao vểnh lên.
const roof = (x, y, w, h, [body, shade] = ['#b8472c', '#8f3322']) => path(`M${n(x - w / 2)} ${n(y - h * 0.32)}Q${n(x - w * 0.36)} ${n(y - h * 0.12)} ${n(x - w * 0.25)} ${n(y - h)}H${n(x + w * 0.25)}Q${n(x + w * 0.36)} ${n(y - h * 0.12)} ${n(x + w / 2)} ${n(y - h * 0.32)}Q${n(x + w * 0.42)} ${n(y + h * 0.04)} ${n(x + w * 0.36)} ${n(y)}H${n(x - w * 0.36)}Q${n(x - w * 0.42)} ${n(y + h * 0.04)} ${n(x - w / 2)} ${n(y - h * 0.32)}Z`, body)
  + path(`M${n(x - w / 2)} ${n(y - h * 0.32)}Q${n(x - w * 0.42)} ${n(y - h * 0.08)} ${n(x - w * 0.34)} ${n(y - h * 0.16)}H${n(x + w * 0.34)}Q${n(x + w * 0.42)} ${n(y - h * 0.08)} ${n(x + w / 2)} ${n(y - h * 0.32)}Q${n(x + w * 0.42)} ${n(y + h * 0.04)} ${n(x + w * 0.36)} ${n(y)}H${n(x - w * 0.36)}Q${n(x - w * 0.42)} ${n(y + h * 0.04)} ${n(x - w / 2)} ${n(y - h * 0.32)}Z`, shade)
  + `<rect x="${n(x - w * 0.26)}" y="${n(y - h * 1.07)}" width="${n(w * 0.52)}" height="${n(h * 0.13)}" rx="2" fill="${shade}"/>`;
function hall(x, base, w, h, doors = 3, { wall = '#f6dfae', wood = '#7a3b22', tiles } = {}) {
  const bw = w * 0.66;
  const step = bw / (doors * 2 + 1);
  let out = `<rect x="${n(x - bw / 2 - 8)}" y="${n(base - 7)}" width="${n(bw + 16)}" height="7" fill="#d9cdb0"/><rect x="${n(x - bw / 2)}" y="${n(base - h * 0.5)}" width="${n(bw)}" height="${n(h * 0.5 - 7)}" fill="${wall}"/><rect x="${n(x - bw / 2)}" y="${n(base - h * 0.5)}" width="${n(bw)}" height="${n(h * 0.1)}" fill="#000" opacity=".16"/>`;
  for (let i = 0; i < doors; i++) out += `<rect x="${n(x - bw / 2 + step * (i * 2 + 1))}" y="${n(base - h * 0.36)}" width="${n(step)}" height="${n(h * 0.36 - 7)}" fill="${wood}"/>`;
  return out + roof(x, base - h * 0.48, w, h * 0.52, tiles);
}
const tree = (x, y, s, [a, b, c]) => at(x, y, s, `<path d="M-3 0-2-30h4l1 30Z" fill="#6b4a2c"/><circle cx="0" cy="-46" r="24" fill="${a}"/><circle cx="-16" cy="-34" r="15" fill="${a}"/><circle cx="16" cy="-34" r="16" fill="${b}"/><path d="M6-69a24 24 0 0 1 4 45q-8-6-4-18t0-27Z" fill="${b}"/><circle cx="-8" cy="-52" r="10" fill="${c}"/>`);
const LEAF = ['#3f8f52', '#2c7544', '#6db560'];
const palm = (x, y, s, color = '#1c6455') => at(x, y, s, `${line('M0 0q4-40-3-78', '#7a5a35', 5)}${line('M-3-78q-20-16-38 2M-3-78q-14-26-34-24M-3-78q6-26 26-28M-3-78q24-14 38 6M-3-78q16-2 22 20M-3-78q-18 0-24 20', color, 7)}`);
const bush = (x, y, w, h, color) => path(`M${n(x)} ${n(y)}q${n(w * 0.02)} ${n(-h * 0.7)} ${n(w * 0.22)} ${n(-h * 0.6)}q${n(w * 0.1)} ${n(-h * 0.6)} ${n(w * 0.32)} ${n(-h * 0.3)}q${n(w * 0.2)} ${n(-h * 0.35)} ${n(w * 0.3)} ${n(h * 0.2)}q${n(w * 0.14)} ${n(h * 0.1)} ${n(w * 0.16)} ${n(h * 0.7)}Z`, color);

// Khóm lúa chín ở tiền cảnh.
function rice(x0, x1, y, h, seed, [top, low]) {
  const rand = random(seed);
  let stalks = '';
  let grains = '';
  for (let x = x0; x < x1; x += 11 + rand() * 9) {
    const tall = h * (0.6 + rand() * 0.5);
    const bend = (rand() - 0.3) * 26;
    stalks += `M${n(x)} ${n(y)}q${n(bend * 0.1)} ${n(-tall * 0.7)} ${n(bend)} ${n(-tall)}`;
    grains += `M${n(x + bend)} ${n(y - tall)}q${n(bend * 0.5 + 5)} ${n(4)} ${n(bend * 0.4 + 8)} ${n(16)}`;
  }
  return line(stalks, low, 3) + line(grains, top, 6);
}
// Ruộng nhìn chéo: các dải màu nối nhau về phía chân núi.
function fields(W, y, H, mood) {
  const { lua: [a, b], co: [c, d] } = MOODS[mood];
  const h = H - y;
  return `<rect y="${n(y)}" width="${W}" height="${n(h)}" fill="${c}"/>`
    + path(`M0 ${n(y + h * 0.1)}Q${n(W * 0.3)} ${n(y)} ${n(W * 0.55)} ${n(y + h * 0.08)}T${W} ${n(y + h * 0.04)}V${n(y + h * 0.3)}Q${n(W * 0.5)} ${n(y + h * 0.2)} 0 ${n(y + h * 0.36)}Z`, a)
    + path(`M0 ${n(y + h * 0.42)}Q${n(W * 0.5)} ${n(y + h * 0.22)} ${W} ${n(y + h * 0.36)}V${n(y + h * 0.62)}Q${n(W * 0.6)} ${n(y + h * 0.42)} 0 ${n(y + h * 0.74)}Z`, d)
    + path(`M0 ${n(y + h * 0.8)}Q${n(W * 0.6)} ${n(y + h * 0.46)} ${W} ${n(y + h * 0.68)}V${H}H0Z`, b);
}
// Sông uốn từ chân núi ra tiền cảnh.
const river = (x, y, H, w, sway = 60) => path(`M${n(x - 5)} ${n(y)}C${n(x + sway)} ${n(y + (H - y) * 0.25)} ${n(x - sway * 2)} ${n(y + (H - y) * 0.4)} ${n(x - w * 0.5)} ${n(H)}H${n(x + w * 0.62)}C${n(x + sway * 0.2)} ${n(y + (H - y) * 0.5)} ${n(x + sway * 2.2)} ${n(y + (H - y) * 0.3)} ${n(x + 9)} ${n(y)}Z`, 'url(#nuoc)');

const W = 640;
const H = 400;
const frame = (mood, body, w = W, h = H, defs = '') => {
  const m = MOODS[mood];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${fade('troi', ...m.troi)}${fade('nuoc', ...m.nuoc)}${fade('khoi', m.khoi, m.khoi, [0, 0.85])}${defs}</defs>${body}</svg>\n`;
};
const back = (mood, base, seed, { sun, near = true, gap, rock = '#e9e4cf' } = {}) => {
  const m = MOODS[mood];
  return sky(W, H, mood, sun) + range(-20, 660, base, 120, base * 0.5, m.nui[0], seed) + haze(W, base, base * 0.4)
    + range(-10, 660, base, 150, base * 0.6, m.nui[1], seed + 7, { gap }) + haze(W, base, base * 0.3)
    + (near ? range(-30, 690, base, 190, base * 0.72, m.nui[2], seed + 13, { gap, rock }) : '');
};
const valley = (center, wide) => (x) => Math.min(1, Math.max(0, (Math.abs(x - center) - wide) / 130));

const SCENES = {
  'hang-mua': () => {
    const m = MOODS.sang;
    const stairs = 'M332 330 296 304 344 282 304 258 350 234 314 210 356 186 330 162 362 138 350 116';
    return frame('sang', `${sky(W, H, 'sang', [130, 96, 32])}${cloud(40, 170, 1.2)}${cloud(500, 80, 1.1)}${range(-20, 660, 300, 120, 150, m.nui[0], 5)}${haze(W, 300, 110)}${range(-20, 200, 310, 130, 150, m.nui[1], 3)}${range(490, 680, 310, 130, 170, m.nui[1], 9)}${fields(W, 300, H, 'sang')}${river(120, 306, H, 120, 40)}
${karst(420, 336, 250, 190, m.nui[2], random(4), '#e9e4cf')}${karst(345, 340, 300, 250, m.nui[2], random(8), '#e9e4cf')}${line(stairs, '#0f4a3e', 11, ' opacity=".5"')}${line(stairs, '#fff6dd', 6)}
${at(344, 98, 1, `<rect x="-15" y="-16" width="4" height="24" fill="#7a3b22"/><rect x="11" y="-16" width="4" height="24" fill="#7a3b22"/><rect x="-22" y="6" width="44" height="6" fill="#efe3c4"/>${roof(0, -14, 58, 16)}${roof(0, -30, 36, 14)}`)}${bush(210, 350, 270, 34, '#1c6455')}${birds([[210, 90], [236, 104, 0.8], [540, 130, 0.9]])}${rice(0, 640, 408, 44, 6, m.lua)}`);
  },
  'tam-coc': () => {
    const m = MOODS.chieu;
    return frame('sang', `${back('sang', 236, 21, { sun: [322, 110, 34], gap: valley(320, 60) })}${fields(W, 234, H, 'sang')}${river(320, 236, H, 330, 46)}${ripples(210, 440, 290, 392, 16, 4)}${boat(330, 332, 1.25)}${boat(338, 266, 0.5)}${rice(0, 170, 408, 74, 3, m.lua)}${rice(490, 640, 408, 74, 5, m.lua)}`);
  },
  'trang-an': () => {
    const m = MOODS.trua;
    return frame('trua', `${back('trua', 220, 33, { sun: [250, 70, 24], gap: valley(300, 40) })}${water(W, H, 218)}${bush(210, 224, 190, 26, m.nui[2][0])}${hall(306, 216, 110, 58)}${path('M250 224h112l-10 26h-92Z', '#c65a3b', ' opacity=".25"')}${ripples(150, 520, 240, 380, 20, 8)}${boat(330, 318, 1.35)}
${path('M0 0H640V400H596C612 340 566 300 580 246 596 190 556 170 540 128 520 78 470 84 440 60 404 34 372 66 330 52 286 36 250 40 222 64 190 90 160 84 132 124 104 160 114 204 84 244 60 280 84 340 52 400H0Z', '#123b35')}${path('M0 0H640V400H630C640 330 590 300 606 240 622 180 580 160 560 116 536 62 480 70 446 44 404 14 372 46 330 34 280 22 240 22 208 48 176 74 140 70 112 112 84 150 92 200 62 240 36 280 60 340 28 400H0Z', '#0b2b28')}
${path('M214 66 222 108 232 58ZM300 44 309 96 320 48ZM408 46 416 82 428 54ZM476 74 482 108 494 80Z', '#0b2b28')}`);
  },
  'bich-dong': () => {
    const m = MOODS.sang;
    const lotus = (x, y, s) => at(x, y, s, `<ellipse rx="26" ry="7" cy="6" fill="#2c7a5c"/><path d="M0 4C-16 0-16-10-13-14-6-12-3-6 0-18 3-6 6-12 13-14 16-10 16 0 0 4Z" fill="#f08aa0"/><path d="M0 4C-6-2-5-12 0-18 5-12 6-2 0 4Z" fill="#f9b9c4"/>`);
    return frame('sang', `${sky(W, H, 'sang', [540, 80, 28])}${range(-20, 660, 270, 130, 130, m.nui[0], 12)}${haze(W, 270, 90)}${karst(110, 280, 300, 210, m.nui[1], random(2), '#e9e4cf')}${karst(340, 284, 420, 270, m.nui[2], random(5), '#e9e4cf')}${path('M250 192q10-46 50-44 46-2 52 44Z', '#0b3b34')}${hall(302, 194, 120, 62, 2)}
${water(W, H, 280)}${path('M170 288Q300 214 430 288H398Q300 244 202 288Z', '#d8ccb0')}${path('M170 288Q300 214 430 288l-6 0Q300 224 176 288Z', '#b8a986')}${at(300, 284, 1, `<rect x="-34" y="-66" width="10" height="42" fill="#cf9b52"/><rect x="24" y="-66" width="10" height="42" fill="#cf9b52"/>${roof(0, -64, 108, 26)}${roof(0, -86, 66, 20)}`)}${bush(430, 292, 210, 60, '#1c6455')}${bush(-20, 292, 200, 50, '#2b7c68')}
${ripples(30, 610, 306, 390, 16, 2)}${lotus(90, 340, 1.2)}${lotus(180, 372, 1.5)}${lotus(420, 330, 1)}${lotus(520, 368, 1.6)}${lotus(330, 384, 1.1)}`);
  },
  'hoa-lu': () => {
    const m = MOODS.chieu;
    return frame('chieu', `${back('chieu', 270, 40, { sun: [470, 90, 32] })}<rect y="268" width="640" height="140" fill="#dcae62"/>${path('M260 400 296 268h48l36 132Z', '#f7e2b1')}${hall(320, 282, 350, 150, 5)}${hall(96, 296, 150, 78, 2)}${hall(544, 296, 150, 78, 2)}
${tree(190, 316, 1.05, ['#6f8a45', '#566f3a', '#93a955'])}${tree(452, 316, 1.05, ['#6f8a45', '#566f3a', '#93a955'])}${at(320, 352, 1, '<path d="M-26 0h52l-6-12h-40Z" fill="#a08d6c"/><path d="M-18-12q18 8 36 0l-4-16h-28Z" fill="#8a7757"/><path d="M-6-32q6-10 0-18 12 6 8 18Z" fill="#fff" opacity=".6"/>')}${line('M36 330V210M604 330V210', '#7a3b22', 4)}${path('M36 212q30-8 44 6-14 8-10 24-18-8-34 2Z', '#d5392b')}${path('M604 212q-30-8-44 6 14 8 10 24 18-8 34 2Z', '#d5392b')}`);
  },
  'tuyet-tinh-coc': () => {
    const m = MOODS.trua;
    return frame('trua', `${sky(W, H, 'trua', [320, 66, 24])}${range(150, 500, 230, 130, 130, m.nui[0], 6)}${haze(W, 230, 90)}<rect y="228" width="640" height="172" fill="url(#ho)"/>${karst(250, 236, 190, 130, m.nui[1], random(3))}${karst(400, 236, 180, 116, m.nui[1], random(9))}${karst(560, 262, 320, 262, m.nui[2], random(2), '#e9e4cf')}${karst(70, 266, 330, 280, m.nui[2], random(7), '#e9e4cf')}
${path('M0 262h236q-50 26-236 30ZM640 258H404q60 28 236 34Z', '#0f6f73', ' opacity=".45"')}${at(330, 244, 1, `<rect x="-40" y="-4" width="80" height="8" fill="#efe3c4"/><rect x="-24" y="-34" width="5" height="32" fill="#7a3b22"/><rect x="19" y="-34" width="5" height="32" fill="#7a3b22"/>${roof(0, -32, 86, 24)}${roof(0, -52, 50, 17)}`)}${line('M370 246 470 262 560 292', '#efe3c4', 6)}${path('M294 254h76l-10 46h-54Z', '#b8472c', ' opacity=".2"')}
${ripples(80, 560, 290, 384, 22, 5)}${bush(-20, 408, 220, 70, '#13644d')}${bush(470, 408, 200, 60, '#1f7d5f')}`, W, H, fade('ho', '#8be8dc', '#0795a4'));
  },
  'bai-dinh': () => {
    const m = MOODS.chieu;
    const floors = Array.from({ length: 9 }, (_, i) => {
      const w = 78 - i * 5;
      const y = 262 - i * 22;
      return `<rect x="${n(452 - w * 0.32)}" y="${y - 22}" width="${n(w * 0.64)}" height="22" fill="#e9b973"/><path d="M446 ${y - 14}h12v14h-12Z" fill="#7a3b22"/>${roof(452, y - 14, w, 13, ['#9c4a33', '#7a3626'])}`;
    }).join('');
    return frame('chieu', `${back('chieu', 276, 52, { sun: [140, 90, 34], near: false })}${path('M0 300Q180 236 340 262T640 250V400H0Z', '#7d7c48')}${floors}<path d="M452 72 448 52 452 28 456 52Z" fill="#f6d27a"/>${hall(210, 296, 300, 124, 5, { tiles: ['#8f4a34', '#6f3627'] })}${roof(210, 200, 190, 44, ['#a5573d', '#7f4030'])}${path('M0 312Q200 290 640 300V400H0Z', '#5d7a44')}${path('M176 400 196 296h28l22 104Z', '#f7dfae')}${line('M190 330h42M186 352h50M181 376h60', '#d9b87a', 3)}
${tree(60, 352, 1.3, ['#6f8a45', '#4f6a3a', '#93a955'])}${tree(340, 346, 1.1, ['#6f8a45', '#4f6a3a', '#93a955'])}${tree(586, 356, 1.5, ['#6f8a45', '#4f6a3a', '#93a955'])}`);
  },
  'thung-ui': () => {
    const m = MOODS.sang;
    return frame('sang', `${sky(W, H, 'sang', [470, 84, 28])}${range(-20, 660, 240, 120, 140, m.nui[0], 61)}${haze(W, 240, 90)}${range(-30, 680, 250, 150, 170, m.nui[1], 64)}${fields(W, 246, H, 'sang')}${path('M120 300C180 256 300 280 390 262S600 280 560 322 430 372 300 360 60 350 120 300Z', '#e9dca0')}${path('M136 302C190 264 300 288 390 270S584 284 546 320 430 362 300 350 84 344 136 302Z', 'url(#nuoc)')}${path('M250 306q40-18 80 0-40 14-80 0Z', '#3f8f52')}${tree(290, 306, 0.6, LEAF)}${ripples(170, 520, 292, 342, 10, 3)}
${karst(20, 344, 260, 250, m.nui[2], random(6), '#e9e4cf')}${karst(620, 344, 240, 230, m.nui[2], random(3), '#e9e4cf')}${bush(-10, 408, 300, 60, '#1c6455')}${bush(380, 408, 290, 54, '#2b7c68')}${birds([[220, 110], [250, 124, 0.8]])}`);
  },
  'thung-nham': () => {
    const flock = Array.from({ length: 22 }, (_, i) => [90 + i * 23 + (i % 3) * 9, 70 + ((i * 53) % 110), 0.7 + (i % 4) * 0.22]);
    return frame('chieu', `${back('chieu', 236, 71, { sun: [320, 150, 46], near: false })}${water(W, H, 234)}${path('M250 240h140l-24 100h-92Z', '#fff1c4', ' opacity=".4"')}${bush(-20, 246, 290, 70, '#5a4358')}${bush(400, 246, 270, 80, '#5a4358')}${birds(flock, '#fffaf0')}
${ripples(40, 600, 254, 380, 22, 3)}${at(500, 300, 1.2, `${line('M0 70Q-6 20 6-30M4 10Q30-10 34-34M2 0Q-26-14-30-40', '#47344b', 6)}<g fill="#fffaf0"><path d="M6-30q-10-22 4-26l14-2-9 6q2 12 9 20Z"/><path d="M34-34q-10-22 4-26l14-2-9 6q2 12 9 20Z"/><path d="M-30-40q10-22-4-26l-14-2 9 6q-2 12-9 20Z"/></g>`)}${boat(220, 322, 1.1)}${rice(0, 640, 412, 40, 9, ['#8a5a4a', '#47344b'])}`);
  },
  'thien-ha': () => {
    const rand = random(17);
    let down = '';
    let up = '';
    for (let x = 0; x < 640; x += 26) {
      const near = Math.abs(x - 320) / 320;
      const w = 14 + rand() * 20;
      down += `M${n(x)} 0h${n(w)}q-2 ${n(30 + rand() * 60 + near * 90)} ${n(-w / 2)} ${n(60 + rand() * 80 + near * 70)}q${n(-w / 2)} -40 ${n(-w / 2)} ${n(-(60 + rand() * 40))}Z`;
      if (near > 0.45) up += `M${n(x)} 300q${n(w / 2)} ${n(-40 - rand() * 60)} ${n(w)} 0Z`;
    }
    return frame('dem', `<rect width="640" height="400" fill="#2a2347"/><ellipse cx="320" cy="210" rx="300" ry="170" fill="#4a3a78"/><ellipse cx="320" cy="214" rx="210" ry="126" fill="#8a4f9b"/><ellipse cx="320" cy="220" rx="130" ry="84" fill="#e58a6e"/><ellipse cx="320" cy="226" rx="66" ry="46" fill="#ffe3a1"/>${path(down, '#1a1633')}${path(up, '#1a1633')}
${path('M0 0H640V60Q560 40 520 90T420 50 320 40 210 60 110 80 0 60Z', '#120f26')}<rect y="272" width="640" height="128" fill="#2b3f78"/>${path('M250 272h140l60 128H190Z', '#f2a77c', ' opacity=".45"')}${ripples(60, 580, 286, 390, 26, 4, '#ffe3a1', 0.45)}${boat(320, 326, 1.2)}${path('M0 400V250q50 20 70 70t60 80ZM640 400V240q-46 26-66 76t-64 84Z', '#120f26')}`);
  },
  'pho-co-hoa-lu': () => {
    const lamp = (x, y, s, c = '#f6573f') => at(x, y, s, `<circle r="24" fill="#ffcf6b" opacity=".22"/><ellipse rx="12" ry="14" fill="${c}"/><ellipse rx="5" ry="14" fill="#ffd27a" opacity=".75"/><path d="M-6-14h12M-6 14h12M0 14v10" stroke="#ffd27a" stroke-width="2.5"/>`);
    const houses = [[60, 150, 96], [176, 132, 78], [500, 140, 86], [604, 150, 104]].map(([x, w, h]) => hall(x, 262, w, h, 2, { wall: '#d99540', wood: '#ffdf8e', tiles: ['#7a3230', '#5a2529'] })).join('');
    const tower = [0, 1, 2, 3].map((i) => `<rect x="${304 + i * 4}" y="${206 - i * 36}" width="${72 - i * 8}" height="38" fill="#e7a548"/><rect x="${330}" y="${214 - i * 36}" width="20" height="24" fill="#fff0b3"/>${roof(340, 210 - i * 36, 120 - i * 17, 20, ['#8d3b33', '#64292c'])}`).join('');
    return frame('dem', `${back('dem', 256, 81, { sun: [110, 70, 22], near: false })}<rect y="254" width="640" height="150" fill="url(#nuoc)"/>${houses}<rect x="292" y="238" width="96" height="22" fill="#c9883a"/>${tower}<path d="M340 78v-22" stroke="#ffd27a" stroke-width="4"/>${path('M300 262h80l14 120H286Z', '#ffc35c', ' opacity=".28"')}${path('M0 262h130v70H0ZM440 262h200v70H440Z', '#ffb14a', ' opacity=".16"')}
${ripples(20, 620, 276, 390, 34, 6, '#ffd98c', 0.5)}${line('M0 40Q150 110 300 30M360 24Q500 104 640 30', '#0a2533', 2.5)}${lamp(60, 86, 1)}${lamp(140, 98, 1.2, '#f6b91a')}${lamp(226, 82, 1)}${lamp(440, 80, 1.1, '#f6b91a')}${lamp(520, 92, 1.2)}${lamp(596, 72, 1)}${boat(180, 340, 1)}`);
  },
  'quang-truong': () => {
    const flag = (x) => `${line(`M${x} 330V170`, '#c9d6d3', 4)}${path(`M${x} 172q22-8 44 2v28q-22-10-44-2Z`, '#d5302b')}${path(`M${x + 22} 178l3 7h7l-6 5 3 7-7-5-7 5 3-7-6-5h7Z`, '#ffd93b')}`;
    return frame('trua', `${sky(W, H, 'trua', [520, 76, 26])}${cloud(60, 110, 1.4)}${cloud(400, 70, 1)}${range(-20, 660, 288, 120, 120, MOODS.trua.nui[0], 91)}${haze(W, 288, 70)}${bush(-20, 300, 260, 50, '#54a590')}${bush(420, 300, 250, 50, '#54a590')}<rect y="296" width="640" height="104" fill="#ead9b4"/>${line('M320 300 60 400M320 300 200 400M320 300 440 400M320 300 580 400M0 330h640M0 362h640', '#d3bd90', 3)}
${path('M210 338h220l-14-18H224ZM232 320h176l-10-16H242Z', '#bfae8b')}${path('M264 304h112l-10-92h-92Z', '#d9ccab')}${path('M330 304h46l-10-92h-36Z', '#bfae8b')}${path('M256 214h128v-12H256Z', '#cfc09a')}
${at(320, 202, 1, '<path d="M-24 0q6-40 2-66 2-22 22-24 20 2 22 24-4 26 2 66Z" fill="#6f5b3e"/><path d="M4 0V-90q16 4 18 24-4 26 2 66Z" fill="#574630"/><circle cy="-100" r="11" fill="#6f5b3e"/><path d="M-13-108h26l-4-12h-18Z" fill="#574630"/><path d="M20-68 44-92l5 5-24 32Z" fill="#6f5b3e"/>')}${flag(90)}${flag(170)}${flag(440)}${flag(520)}${tree(30, 346, 1, LEAF)}${tree(610, 346, 1, LEAF)}`);
  },
  'go-ninh-binh': () => frame('trua', `${sky(W, H, 'trua', [110, 80, 26])}${cloud(180, 110, 1.3)}${cloud(440, 80, 1.5)}${range(-20, 660, 280, 110, 90, MOODS.trua.nui[0], 97)}${haze(W, 280, 60)}<rect y="300" width="640" height="100" fill="#6f8790"/><rect y="296" width="640" height="16" fill="#d8dfd6"/>
<rect x="80" y="170" width="480" height="130" fill="#f7f3e6"/><rect x="80" y="150" width="480" height="38" fill="#e2412f"/><rect x="226" y="118" width="188" height="182" fill="#e2412f"/><rect x="360" y="118" width="54" height="182" fill="#bd3023"/><path d="M286 190v-14a34 34 0 0 1 68 0v14" fill="none" stroke="#fff" stroke-width="9"/><path d="M268 184h104l-9 54h-86Z" fill="#fff"/><rect x="262" y="252" width="116" height="48" fill="#a9dbe4"/><path d="M320 252v48M290 252v48M350 252v48" stroke="#fff" stroke-width="3"/>
${[100, 150, 430, 480, 516].map((x) => `<rect x="${x}" y="212" width="36" height="60" fill="#a9dbe4"/><path d="M${x} 272l36-60v60Z" fill="#8ccbd8"/>`).join('')}${line('M40 356h70M170 356h70M300 356h70M430 356h70M560 356h70', '#fff', 5)}${tree(50, 316, 1.1, LEAF)}${tree(596, 316, 1.1, LEAF)}
${at(470, 342, 1, '<path d="M-52 8q-2-22 14-24l12-20h40q14 8 20 20 18 2 18 24Z" fill="#f6b91a"/><path d="M-18-18l8-12h14v12ZM8-18v-12h6q8 4 12 12Z" fill="#dff4f8"/><circle cx="-28" cy="8" r="11" fill="#22363a"/><circle cx="30" cy="8" r="11" fill="#22363a"/>')}${at(180, 340, 1, '<circle cx="-22" cy="10" r="12" fill="none" stroke="#22363a" stroke-width="5"/><circle cx="24" cy="10" r="12" fill="none" stroke="#22363a" stroke-width="5"/><path d="M-22 8q4-20 22-14h12l8-16h6l2 20-4 10h-18l-8-4Z" fill="#1d8a86"/><path d="M-8-6q-4-28 8-30 12 4 8 28Z" fill="#f4f0e2"/><circle cx="2" cy="-44" r="9" fill="#e2412f"/>')}`),
  'van-long': () => {
    const m = MOODS.sang;
    const reeds = (x, count, h, seed) => {
      const rand = random(seed);
      return line(Array.from({ length: count }, () => `M${n(x + rand() * 120)} 404q${n(rand() * 10 - 5)} ${n(-h * 0.6)} ${n(rand() * 34 - 17)} ${n(-h * (0.6 + rand() * 0.6))}`).join(''), '#2b7c68', 4);
    };
    const back1 = `${range(-20, 660, 210, 130, 110, m.nui[0], 101)}${haze(W, 210, 70)}${range(60, 420, 214, 150, 130, m.nui[1], 103)}`;
    return frame('sang', `${sky(W, H, 'sang', [250, 70, 26])}${back1}${water(W, H, 212)}<g transform="matrix(1 0 0 -.55 0 330)" opacity=".28">${range(60, 420, 214, 150, 130, m.nui[1], 103)}</g>${karst(560, 262, 320, 250, m.nui[2], random(2), '#e9e4cf')}
${at(500, 128, 1.05, '<path d="M-22 40h70l-8 12h-54Z" fill="#cfc7ac"/><path d="M20 38q34 20 26 66" fill="none" stroke="#17201f" stroke-width="7" stroke-linecap="round"/><path d="M-10 40q-6-34 10-40 24 2 24 40Z" fill="#17201f"/><path d="M-6 42q-2-20 10-20t16 20Z" fill="#fff"/><circle cx="2" cy="-8" r="12" fill="#17201f"/><path d="M-3-18 2-32 8-18Z" fill="#17201f"/><path d="M-8-4q4 8 14 2l-2-6Z" fill="#f4f0e2"/><path d="M-6 10-22 34" stroke="#17201f" stroke-width="7" stroke-linecap="round"/>')}${ripples(20, 460, 232, 370, 20, 3)}${boat(230, 304, 1.2)}${reeds(-10, 22, 110, 4)}${reeds(400, 14, 70, 8)}${reeds(530, 24, 110, 6)}${birds([[330, 80], [360, 96, 0.8]])}`);
  },
  'cuc-phuong': () => {
    const fly = (x, y, s, c, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 0C-8-22-28-20-24-4-22 6-8 6 0 0-10 4-14 16-6 18 0 16 0 8 0 0Z" fill="${c}"/><path d="M0 0C8-22 28-20 24-4 22 6 8 6 0 0 10 4 14 16 6 18 0 16 0 8 0 0Z" fill="${c}" opacity=".78"/><path d="M0-6V12" stroke="#4a3320" stroke-width="3" stroke-linecap="round"/></g>`;
    const trunk = (x, w, c, d) => path(`M${x - w} 400Q${x - w * 0.45} 340 ${x - w * 0.42} 220V0H${x + w * 0.42}V220Q${x + w * 0.5} 340 ${x + w * 1.1} 400Z`, c) + path(`M${x + w * 0.1} 400Q${x + w * 0.02} 260 ${x + w * 0.12} 0H${x + w * 0.42}V220Q${x + w * 0.5} 340 ${x + w * 1.1} 400Z`, d);
    return frame('trua', `<rect width="640" height="400" fill="#cdeaa6"/><circle cx="340" cy="130" r="150" fill="#f4f7c8" opacity=".8"/>${[70, 210, 300, 420, 590].map((x) => `<rect x="${x}" width="20" height="330" fill="#94c587"/>`).join('')}${bush(-30, 330, 360, 110, '#86c07a')}${bush(300, 330, 380, 120, '#7ab672')}${path('M290 -10 420 -10 560 400H360Z', '#fdfbd4', ' opacity=".35"')}
<rect y="322" width="640" height="80" fill="#4f9c58"/>${path('M290 400q40-50 20-80h40q50 36 70 80Z', '#e6cf93')}${trunk(140, 62, '#7a5636', '#5e4028')}${trunk(530, 50, '#6d4c30', '#523722')}${path('M0 0H640V54Q600 92 556 62 520 104 470 66 430 92 392 52 350 80 312 48 270 86 226 58 190 106 140 74 90 112 52 70 20 90 0 70Z', '#1f7d5f')}${path('M0 0H640V26Q590 56 540 32 480 62 430 30 370 52 320 24 250 52 200 30 140 66 90 36 40 58 0 36Z', '#13644d')}
${bush(-20, 408, 180, 60, '#1f7d5f')}${bush(470, 408, 200, 66, '#13644d')}${fly(320, 180, 1.3, '#ffffff', -14)}${fly(400, 240, 1, '#f6b91a', 16)}${fly(262, 256, 1, '#f08a4b', 10)}${fly(366, 118, 0.8, '#f6d34a', -20)}${fly(446, 160, 0.9, '#ffffff', 24)}${fly(340, 300, 0.9, '#ffffff', -8)}`);
  },
  'bao-ton-gau': () => frame('trua', `<rect width="640" height="400" fill="#bfe5c0"/>${range(-20, 660, 270, 130, 150, ['#9dd0b0', '#8dc3a4', '#b0dcbd'], 111)}${bush(-30, 300, 360, 100, '#6fb478')}${bush(300, 300, 380, 110, '#62a86e')}<rect y="296" width="640" height="104" fill="#5aa75a"/>${tree(70, 330, 2, LEAF)}${tree(580, 330, 2.1, LEAF)}
${at(320, 290, 1.5, '<ellipse cy="52" rx="92" ry="10" fill="#2f6b3c" opacity=".5"/><path d="M-62 52Q-78-20-40-52H40Q78-20 62 52Z" fill="#1d2424"/><path d="M12 52Q40-10 26-52h14Q78-20 62 52Z" fill="#111717"/><circle cx="-34" cy="-104" r="17" fill="#1d2424"/><circle cx="34" cy="-104" r="17" fill="#1d2424"/><circle cx="-34" cy="-103" r="8" fill="#4a4240"/><circle cx="34" cy="-103" r="8" fill="#4a4240"/><circle cy="-76" r="43" fill="#1d2424"/><ellipse cy="-62" rx="21" ry="16" fill="#c79b72"/><path d="M-8-70h16l-8 9Z" fill="#111"/><path d="M0-61v6m-7 2q7 5 14 0" stroke="#111" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="-17" cy="-84" r="4.5" fill="#fff"/><circle cx="17" cy="-84" r="4.5" fill="#fff"/><circle cx="-16" cy="-83" r="2.6" fill="#111"/><circle cx="16" cy="-83" r="2.6" fill="#111"/><path d="M-38-30Q0 22 38-30 0-4-38-30Z" fill="#f9ecc0"/><path d="M-54 0q-16 26 2 46h18q-10-24-6-46ZM54 0q16 26-2 46H34q10-24 6-46Z" fill="#2a3333"/>')}${bush(-20, 410, 230, 50, '#2c7544')}${bush(430, 410, 230, 50, '#2c7544')}`),
  'phat-diem': () => {
    const stone = { wall: '#d8cdb4', wood: '#5b5146', tiles: ['#7d6f5d', '#5f5447'] };
    const cross = (x, y) => line(`M${x} ${y}v-26M${x - 8} ${y - 18}h16`, '#4b4238', 4);
    const arches = (x, w, y, h, count) => Array.from({ length: count }, (_, i) => { const a = w / count; const l = x - w / 2 + a * i + a * 0.2; return `<path d="M${n(l)} ${y}v${-h}a${n(a * 0.3)} ${n(a * 0.3)} 0 0 1 ${n(a * 0.6)} 0v${h}Z" fill="#5b5146"/>`; }).join('');
    return frame('sang', `${sky(W, H, 'sang', [120, 90, 30])}${cloud(440, 90, 1.5)}${cloud(30, 160, 1)}<rect y="290" width="640" height="110" fill="#7dbb62"/>${bush(-20, 296, 240, 60, '#3f8f52')}${bush(430, 296, 240, 60, '#3f8f52')}
<rect x="120" y="186" width="400" height="110" fill="#d8cdb4"/><rect x="120" y="186" width="400" height="12" fill="#b8ab90"/>${arches(320, 400, 296, 62, 5)}<rect x="250" y="120" width="140" height="70" fill="#e3d9c1"/>${arches(320, 120, 190, 34, 3)}${roof(320, 122, 220, 44, stone.tiles)}<rect x="284" y="62" width="72" height="22" fill="#e3d9c1"/>${roof(320, 64, 118, 30, stone.tiles)}${cross(320, 34)}
<rect x="134" y="140" width="76" height="48" fill="#e3d9c1"/>${arches(172, 60, 188, 26, 2)}${roof(172, 142, 124, 32, stone.tiles)}${cross(172, 110)}<rect x="430" y="140" width="76" height="48" fill="#e3d9c1"/>${arches(468, 60, 188, 26, 2)}${roof(468, 142, 124, 32, stone.tiles)}${cross(468, 110)}
${path('M0 322Q320 296 640 322V400H0Z', 'url(#nuoc)')}${path('M130 318h380l-20 60H150Z', '#8f836d', ' opacity=".25"')}${ripples(40, 600, 330, 390, 16, 7)}${palm(60, 316, 1.3)}${palm(588, 316, 1.4)}`);
  },
  'tam-chuc': () => {
    const m = MOODS.sang;
    return frame('sang', `${back('sang', 236, 121, { sun: [330, 80, 30], near: false })}${water(W, H, 232)}${[[90, 120, 74], [170, 90, 50], [500, 130, 84], [590, 110, 60]].map(([x, w, h], i) => karst(x, 262 + (i % 2) * 14, w, h, m.nui[2], random(i + 3), '#e9e4cf')).join('')}
${bush(220, 268, 220, 40, '#2b7c68')}${hall(330, 258, 220, 92, 5)}${roof(330, 180, 130, 32)}${path('M232 272h196l-26 62H258Z', '#b8472c', ' opacity=".22"')}<rect x="226" y="262" width="208" height="9" fill="#efe3c4"/>${line('M330 270Q330 330 250 400', '#efe3c4', 9)}${ripples(30, 610, 280, 388, 26, 9)}${boat(480, 336, 1.15, -1)}${bush(-30, 408, 200, 50, '#1c6455')}${birds([[180, 90], [206, 102, 0.8], [470, 70, 0.9]])}`);
  },
  'den-tran': () => frame('chieu', `${sky(W, H, 'chieu', [330, 120, 48])}${cloud(60, 120, 1.3, '#fff', 0.4)}${cloud(470, 90, 1.2, '#fff', 0.4)}${bush(-20, 270, 340, 110, '#a3914f')}${bush(300, 270, 370, 110, '#978848')}<rect y="262" width="640" height="60" fill="#e6bd74"/>${hall(320, 276, 300, 116, 5)}
${[[-1, 152], [1, 488]].map(([, x]) => `<rect x="${x - 11}" y="150" width="22" height="130" fill="#f3dfae"/><rect x="${x + 2}" y="150" width="9" height="130" fill="#d9bd80"/><rect x="${x - 16}" y="142" width="32" height="10" fill="#c98f48"/><path d="M${x - 10} 142q-4-20 10-26 14 6 10 26Z" fill="#c98f48"/>`).join('')}${hall(70, 280, 116, 66, 2)}${hall(570, 280, 116, 66, 2)}${path('M0 290H640V400H0Z', 'url(#nuoc)')}<rect y="284" width="640" height="9" fill="#efdcae"/>${path('M200 294h240l-24 70H224Z', '#8f3322', ' opacity=".25"')}${ripples(30, 610, 306, 390, 24, 12)}
${tree(222, 296, 0.8, ['#8b8b45', '#6b7039', '#aaa558'])}${tree(420, 296, 0.8, ['#8b8b45', '#6b7039', '#aaa558'])}${line('M112 290V170M528 290V170', '#7a3b22', 4)}${path('M112 172q26-8 40 6-12 8-8 22-16-8-32 2Z', '#f6b91a')}${path('M528 172q-26-8-40 6 12 8 8 22 16-8 32 2Z', '#d5392b')}`),
};

// Chỗ ở chưa có ảnh: bốn kiểu nhà, web chọn theo mã Home.
const HOMES = [
  (m) => `${back('sang', 250, 131, { sun: [500, 84, 28] })}${fields(W, 250, H, 'sang')}${palm(150, 316, 1.7)}<rect x="210" y="222" width="230" height="86" fill="#f7e6bd"/><rect x="352" y="222" width="88" height="86" fill="#e3c98f"/><rect x="300" y="244" width="36" height="64" fill="#7a3b22"/><rect x="232" y="244" width="44" height="36" fill="#ffd77a"/><rect x="368" y="244" width="50" height="36" fill="#ffd77a"/><path d="M254 244v36M232 262h44M393 244v36M368 262h50" stroke="#7a3b22" stroke-width="3"/>${path('M176 228 226 156H424L474 228Z', '#c98f3f')}${path('M350 156h74l50 72H384Z', '#a8722c')}<rect x="200" y="306" width="250" height="10" fill="#c7b58a"/>${bush(440, 322, 160, 50, '#2b7c68')}${rice(0, 640, 410, 58, 4, m.lua)}`,
  (m) => `${back('chieu', 250, 137, { sun: [150, 100, 34], near: false })}<rect y="248" width="640" height="160" fill="#5d7a44"/><rect x="170" y="150" width="300" height="160" fill="#f7dcae"/><rect x="370" y="150" width="100" height="160" fill="#dfb67c"/><rect x="160" y="224" width="320" height="8" fill="#7a3b22"/>${line('M170 206h300M190 206v20M230 206v20M270 206v20M310 206v20M350 206v20M390 206v20M430 206v20', '#7a3b22', 4)}${[196, 286, 392].map((x) => `<rect x="${x}" y="170" width="46" height="54" fill="#ffd77a"/><rect x="${x}" y="246" width="46" height="${x === 286 ? 64 : 40}" fill="${x === 286 ? '#7a3b22' : '#ffd77a'}"/>`).join('')}${roof(320, 154, 420, 66)}${path('M280 400 296 310h40l30 90Z', '#f3dfae')}${tree(90, 346, 1.6, ['#6f8a45', '#4f6a3a', '#93a955'])}${tree(556, 350, 1.8, ['#6f8a45', '#4f6a3a', '#93a955'])}`,
  (m) => `${back('trua', 236, 141, { sun: [440, 70, 24] })}${water(W, H, 234)}${line('M230 330V290M300 330V290M370 330V290M440 330V290', '#5e4028', 8)}<rect x="196" y="276" width="280" height="12" fill="#b97a3e"/><rect x="230" y="200" width="190" height="76" fill="#d99f58"/><rect x="340" y="200" width="80" height="76" fill="#b97a3e"/><rect x="250" y="216" width="60" height="60" fill="#ffe08f"/><rect x="354" y="216" width="44" height="34" fill="#ffe08f"/>${path('M192 208 262 128H388L458 208Z', '#d5a24d')}${path('M340 128h48l70 80H372Z', '#ab7a30')}${line('M476 282 640 300', '#b97a3e', 9)}${ripples(30, 610, 254, 386, 26, 5)}${boat(130, 326, 1.1)}${bush(500, 408, 190, 70, '#1f7d5f')}${palm(590, 330, 1.5)}`,
  (m) => `${back('dem', 256, 151, { sun: [480, 80, 24], near: false })}<rect y="254" width="640" height="150" fill="#123b38"/><rect x="180" y="214" width="280" height="94" fill="#c98a48"/><rect x="374" y="214" width="86" height="94" fill="#a56c37"/>${[200, 262, 324, 394].map((x) => `<rect x="${x}" y="236" width="42" height="${x === 324 ? 72 : 44}" fill="#ffe08f"/>`).join('')}${roof(320, 220, 400, 74, ['#7a3230', '#5a2529'])}${path('M180 310h280l60 90H130Z', '#ffcf6b', ' opacity=".2"')}${[142, 498].map((x) => `<path d="M${x} 206v18" stroke="#5a2529" stroke-width="3"/><circle cx="${x}" cy="236" r="26" fill="#ffcf6b" opacity=".22"/><ellipse cx="${x}" cy="236" rx="11" ry="13" fill="#f6573f"/><ellipse cx="${x}" cy="236" rx="4.5" ry="13" fill="#ffd27a"/>`).join('')}${tree(80, 340, 1.8, ['#1c4f47', '#123b38', '#2a665a'])}${tree(570, 344, 1.9, ['#1c4f47', '#123b38', '#2a665a'])}`,
];
const HOME_MOODS = ['sang', 'chieu', 'trua', 'dem'];

// Tranh lớn ở trang chủ. Bản ngang cho máy tính, bản dọc cho điện thoại.
function hero(w, h, { base, sun, center, size, boatAt, boatSize, left = 0.72, flock }) {
  const m = MOODS.sang;
  const gap = (x) => Math.min(1, Math.max(0, (Math.abs(x - center) - size * 0.32) / (size * 0.8)));
  // Núi bên trái thấp xuống để chừa trời cho chữ.
  const side = (x) => (x < center - size ? Math.min(1, left + 0.1) : 1);
  return frame('sang', `${sky(w, h, 'sang', sun)}${cloud(w * 0.52, h * 0.2, size / 130)}${cloud(w * 0.84, h * 0.14, size / 160)}${range(-40, w + 60, base, size, size * 1.25, m.nui[0], 201, { gap: side })}${haze(w, base, size * 0.8)}
${range(-40, w + 60, base, size * 1.15, size * 1.45, m.nui[1], 215, { gap: (x) => gap(x) * side(x) })}${haze(w, base, size * 0.6)}${range(-60, w + 90, base, size * 1.35, size * 1.75, m.nui[2], 233, { gap: (x) => gap(x) * (x < center ? left : 1), rock: '#e9e4cf' })}
${fields(w, base - 2, h, 'sang')}${river(center, base, h, w * 0.5, size * 0.5)}${ripples(center - size * 0.7, center + size * 0.8, base + (h - base) * 0.4, h - 30, 26, 8)}
${hall(center + size * 1.25, base + size * 0.12, size * 0.8, size * 0.42)}${bush(center + size * 0.8, base + size * 0.16, size * 0.34, size * 0.2, '#1c6455')}${bush(center + size * 1.6, base + size * 0.16, size * 0.5, size * 0.24, '#1c6455')}${boat(...boatAt, boatSize)}
${birds(flock)}${rice(0, center - size * 0.8, h + 10, size * 0.5, 7, m.lua)}${rice(center + size * 1.1, w, h + 10, size * 0.55, 11, m.lua)}`, w, h);
}

mkdirSync(OUT, { recursive: true });
const save = (name, svg) => writeFileSync(join(OUT, `${name}.svg`), svg.replace(/>\n</g, '><'));
for (const [id, draw] of Object.entries(SCENES)) save(id, draw());
HOMES.forEach((draw, i) => save(`home-${i + 1}`, frame(HOME_MOODS[i], draw(MOODS[HOME_MOODS[i]]))));
save('trang-chu', hero(1600, 800, { base: 585, sun: [1010, 290, 62], center: 1010, size: 220, boatAt: [1000, 715], boatSize: 2, left: 0.38, flock: [[1190, 170, 1.5], [1230, 190, 1.2], [1212, 150, 1]] }));
save('trang-chu-doc', hero(800, 1000, { base: 700, sun: [430, 480, 58], center: 430, size: 190, boatAt: [420, 878], boatSize: 2.1, flock: [[640, 440, 1.6], [684, 462, 1.3], [660, 416, 1]] }));
// Dải núi nằm trên chân trang.
save('chan-trang', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 150" width="1600" height="150">${range(-40, 1660, 150, 150, 130, ['#1d5a50', '#1d5a50', '#1d5a50'], 301)}${range(-40, 1660, 150, 170, 84, ['#0c332f', '#0c332f', '#0c332f'], 307)}</svg>\n`);
// Dấu cộng và dấu tích ở góc ô chọn điểm chơi.
const mark = (d, color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">${line(d, color, 3.4)}</svg>\n`;
save('cong', mark('M12 5v14M5 12h14', '#0c332f'));
save('tich', mark('M5 12.5 10 17.5 19 7', '#ffffff'));
