// Chỗ nào là nước, là đất, hay gần nhà cửa. Tệp cho-dat.bin.gz do scripts/ban-do-nen/ve-cho-dat.py tạo.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [WEST, SOUTH, WIDTH, HEIGHT, STEP] = [105.69, 20.06, 2408, 2652, 0.0002];
const LEVELS = gunzipSync(readFileSync(new URL('./cho-dat.bin.gz', import.meta.url)));
const LAT_M = 110720;
const LNG_M = 104400;

// 0: nước hoặc sát mép nước, 1: đất, 2: gần nhà cửa. Ngoài vùng có dữ liệu thì coi là đất.
export function groundAt({ lat, lng }) {
  const column = Math.floor((lng - WEST) / STEP);
  const row = Math.floor((lat - SOUTH) / STEP);
  if (column < 0 || column >= WIDTH || row < 0 || row >= HEIGHT) return 1;
  const at = row * WIDTH + column;
  return (LEVELS[at >> 2] >> ((at & 3) * 2)) & 3;
}

// Các ô vuông 21 m cách `place` từ `near` tới `far` mét, chia theo groundAt().
export function spotsAround(place, near, far) {
  const found = [[], [], []];
  const middle = (value, start, offset) => Number((start + (Math.floor((value - start) / STEP) + offset + 0.5) * STEP).toFixed(4));
  const rows = Math.ceil(far / (STEP * LAT_M)) + 1;
  const columns = Math.ceil(far / (STEP * LNG_M)) + 1;
  for (let y = -rows; y <= rows; y++) {
    for (let x = -columns; x <= columns; x++) {
      const spot = { lat: middle(place.lat, SOUTH, y), lng: middle(place.lng, WEST, x) };
      const away = Math.hypot((spot.lat - place.lat) * LAT_M, (spot.lng - place.lng) * LNG_M);
      if (away >= near && away <= far) found[groundAt(spot)].push(spot);
    }
  }
  return found;
}
