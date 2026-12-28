// Dịch câu cho bản tiếng Anh. Máy chủ (lib/tieng.js) và trình duyệt (tieng.js) dùng chung tệp này.
// Tiếng Việt viết thẳng trong mã: t`Ngày ${i}`. Bảng dịch tra theo câu đó, chỗ chèn giá trị ghi {0}, {1}.
// Trong câu tiếng Anh, {0} là giá trị, còn {0|night|nights} chọn chữ số ít hoặc số nhiều theo giá trị đó.

const HOLE = /\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/;

// Tách câu tiếng Anh thành chữ và chỗ chèn: ['Day ', { at: 0 }].
export function holes(text) {
  const parts = text.split(new RegExp(HOLE, 'g'));
  const out = [];
  for (let i = 0; i < parts.length; i += 4) {
    if (parts[i]) out.push(parts[i]);
    if (i + 1 < parts.length) out.push({ at: Number(parts[i + 1]), one: parts[i + 2], many: parts[i + 3] });
  }
  return out;
}
export const plural = ({ one, many }, value) => (String(value) === '1' ? one : many);

// Bỏ khoảng trắng ở hai đầu khi tra, rồi trả lại như cũ. Không có trong bảng thì trả về null.
export function lookUp(words, text) {
  const [, before, body, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const key = body.replace(/\s+/g, ' ');
  return Object.hasOwn(words, key) ? before + words[key] + after : null;
}

const hasWords = (text) => /\p{L}/u.test(text.replace(/\{\d+\}|\b(?:km|Zalo)\b/g, ''));

// `words`: bảng dịch, hoặc null khi đang hiện tiếng Việt. `onMissing`: báo câu chưa có trong bảng.
export function translator(words, onMissing = () => {}) {
  // Dịch một chuỗi có sẵn, như tên điểm chơi. Tên riêng không có trong bảng thì giữ nguyên.
  const tr = (value) => (words && typeof value === 'string' ? lookUp(words, value) ?? value : value);
  const find = (key) => {
    const found = lookUp(words, key);
    if (found === null && hasWords(key)) onMissing(key.trim().replace(/\s+/g, ' '));
    return found ?? key;
  };
  const t = (strings, ...values) => {
    if (!words) return strings.reduce((out, part, i) => out + String(values[i - 1]) + part);
    return holes(find(strings.reduce((key, part, i) => `${key}{${i - 1}}${part}`)))
      .map((part) => (typeof part === 'string' ? part : part.one === undefined ? tr(values[part.at]) : plural(part, values[part.at]))).join('');
  };
  return { t, tr, find };
}
