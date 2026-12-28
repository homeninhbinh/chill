// Zalo không cho web điền sẵn tin nhắn, nên web chép tin vào bộ nhớ tạm rồi mở Zalo để khách dán.

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.className = 'an';
    document.body.append(area);
    area.select();
    const done = document.execCommand('copy');
    area.remove();
    return done;
  }
}

// Đếm lượt mở một chỗ ('xem') và lượt bấm Zalo ('zalo') để chủ web biết chỗ nào được quan tâm. Chỉ gửi mã chỗ ở.
export function countInterest(kind, code = 0) {
  fetch('/api/dem', {
    method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, code: Number(code) || 0 }),
  }).catch(() => {});
}

export const CHAT_LINK = 'a[href^="https://zalo.me/"], a[href^="https://wa.me/"]';
// WhatsApp cho điền sẵn tin ngay trong đường dẫn, nên không cần chép và dán. Trả về false nếu nút này mở Zalo.
export function fillWhatsApp(link, text) {
  if (!link.href.startsWith('https://wa.me/')) return false;
  link.href = `${link.href.split('?')[0]}?text=${encodeURIComponent(text)}`;
  return true;
}

// Nút có data-tin: chép tin trước, trình duyệt vẫn tự mở Zalo ở thẻ mới.
export function sendToZalo(event) {
  const button = event.target.closest?.('a[data-tin]');
  if (button && !fillWhatsApp(button, button.dataset.tin)) copy(button.dataset.tin);
}
