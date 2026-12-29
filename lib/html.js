// Ghép HTML an toàn: mọi giá trị chèn vào đều được thoát ký tự, trừ kết quả của chính html``.
// Trang tiếng Anh: chữ nằm giữa các thẻ và trong alt, aria-label, placeholder được dịch theo lib/tieng-anh.js.
import { holes, plural } from '../public/cau.js';
import { isEnglish, localLinks, tr, translate } from './tieng.js';

class Html {
  constructor(value) { this.value = value; }
  toString() { return localLinks(this.value); }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

// Chỗ chèn thứ n được đánh dấu bằng hai ký tự không bao giờ có trong trang, để tách thẻ và chữ.
const MARK = /\uE000(\d+)\uE001/;
const READ_ALOUD = /( (?:alt|aria-label|placeholder|data-tin)=")([^"]*)(?=")/g;
// Mẩu chỉ có thuộc tính, như html` class="x"` hay html`checked`, thì không phải chữ khách đọc.
const isTag = (part) => part.startsWith('<') || /^\s*[\w-]+="/.test(part) || /^\s*(?:checked|selected|disabled|data-[\w-]+)\s*$/.test(part);

// Dịch một mẩu chữ. Bảng dịch đánh số chỗ chèn từ 0 trong từng mẩu, nên đổi số trước và sau khi tra.
function phrase(part, inText) {
  const order = [];
  const key = part.replace(new RegExp(MARK, 'g'), (_, at) => `{${order.push(Number(at)) - 1}}`);
  return holes(translate(key)).map((piece) => (typeof piece === 'string' ? piece : { ...piece, at: order[piece.at], inText }));
}
const asIs = (part) => part.split(new RegExp(MARK, 'g')).map((piece, i) => (i % 2 ? { at: Number(piece) } : piece));

function translateParts(strings) {
  const source = strings.reduce((out, part, i) => `${out}\uE000${i - 1}\uE001${part}`);
  return source.split(/(<[^>]*>)/).filter(Boolean).flatMap((part) => {
    if (!isTag(part)) return phrase(part, true);
    return part.split(READ_ALOUD).flatMap((piece, i) => (i % 3 === 2 ? phrase(piece, false) : asIs(piece)));
  });
}

const translated = new WeakMap();
export function html(strings, ...values) {
  if (!isEnglish()) return new Html(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));
  if (!translated.has(strings)) translated.set(strings, translateParts(strings));
  const text = (value) => (Array.isArray(value) ? value.map(text) : tr(value));
  return new Html(translated.get(strings).map((part) => {
    if (typeof part === 'string') return part;
    if (part.one !== undefined) return plural(part, render(values[part.at]));
    return render(part.inText ? text(values[part.at]) : values[part.at]);
  }).join(''));
}

// JSON đặt trong thẻ <script type="application/json">: thoát "<" để dữ liệu không đóng thẻ sớm.
export const jsonForHtml = (value) => new Html(JSON.stringify(value).replace(/</g, '\\u003c'));
