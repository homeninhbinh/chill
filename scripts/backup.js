// Sao lưu cơ sở dữ liệu và ảnh vào DATA_DIR/sao-luu/<thời điểm>. Chạy được khi web đang mở.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = process.env.DATA_DIR ?? './data';
const source = join(dataDir, 'phong.db');
if (!existsSync(source)) {
  console.error(`Không thấy dữ liệu ở ${source}.`);
  process.exit(1);
}
const target = join(dataDir, 'sao-luu', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(target, { recursive: true });
const db = new DatabaseSync(source);
db.prepare('VACUUM INTO ?').run(join(target, 'phong.db'));
db.close();
cpSync(join(dataDir, 'anh'), join(target, 'anh'), { recursive: true });
console.log(`Đã sao lưu vào ${target}`);
