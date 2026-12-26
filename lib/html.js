// Ghép HTML an toàn: mọi giá trị chèn vào đều được thoát ký tự, trừ kết quả của chính html``.
class Html {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

export function html(strings, ...values) {
  return new Html(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));
}

// JSON đặt trong thẻ <script type="application/json">: thoát "<" để dữ liệu không đóng thẻ sớm.
export const jsonForHtml = (value) => new Html(JSON.stringify(value).replace(/</g, '\\u003c'));
