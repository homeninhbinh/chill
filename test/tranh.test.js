import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { SIGHTS } from '../lib/geo.js';

test('mỗi điểm chơi và mỗi kiểu Home đều có tranh minh hoạ', () => {
  for (const name of [...SIGHTS.map(({ id }) => id), 'home-1', 'home-2', 'home-3', 'home-4']) {
    assert.ok(existsSync(join(import.meta.dirname, '../public/tranh', `${name}.svg`)), `Thiếu tranh ${name}`);
  }
});
