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

// Nút có data-tin: chép tin trước, trình duyệt vẫn tự mở Zalo ở thẻ mới.
export function sendToZalo(event) {
  const button = event.target.closest?.('a[data-tin]');
  if (button) copy(button.dataset.tin);
}
