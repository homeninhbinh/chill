// Phần thêm cho trang phòng. Không có JavaScript thì ảnh, khoảng cách và lịch trình vẫn dùng được.

const gallery = document.querySelector('[data-anh]');
const viewer = document.querySelector('.phong-to');
if (gallery && viewer?.showModal) {
  const links = [...gallery.querySelectorAll('a')];
  const image = viewer.querySelector('img');
  let current = 0;
  const show = (index) => {
    current = (index + links.length) % links.length;
    image.src = links[current].href;
    image.alt = links[current].querySelector('img').alt;
    viewer.querySelector('[data-dem]').textContent = `${current + 1} trên ${links.length}`;
  };
  gallery.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    show(links.indexOf(link));
    viewer.showModal();
  });
  document.querySelector('[data-xem-het]')?.addEventListener('click', (event) => {
    event.preventDefault();
    show(4);
    viewer.showModal();
  });
  viewer.querySelector('[data-lui]').addEventListener('click', () => show(current - 1));
  viewer.querySelector('[data-toi]').addEventListener('click', () => show(current + 1));
  viewer.querySelector('[data-dong]').addEventListener('click', () => viewer.close());
  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
  viewer.addEventListener('close', () => links[current].focus());
}

const form = document.querySelector('[data-lich]');
if (form) {
  const result = document.querySelector('[data-ket-qua]');
  const boxes = [...form.querySelectorAll('input')];
  const limit = Number(form.dataset.toiDa);
  const updateLimit = () => {
    const full = boxes.filter((box) => box.checked).length >= limit;
    for (const box of boxes) box.disabled = full && !box.checked;
  };
  form.addEventListener('change', updateLimit);
  updateLimit();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = new URLSearchParams(new FormData(form));
    try {
      const response = await fetch(`${form.dataset.lich}?${query}`);
      if (!response.ok) throw new Error(String(response.status));
      result.innerHTML = await response.text(); // HTML do chính máy chủ này tạo và đã thoát ký tự.
      history.replaceState(null, '', `?${query}#lich-trinh`);
      if (result.getBoundingClientRect().top > innerHeight * 0.7) result.scrollIntoView({ block: 'start' });
    } catch {
      form.submit();
    }
  });

  result.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-chep]')) return;
    const message = result.querySelector('textarea');
    let copied = false;
    try {
      await navigator.clipboard.writeText(message.value);
      copied = true;
    } catch {
      message.select();
      copied = document.execCommand('copy');
    }
    result.querySelector('[data-chep-xong]').textContent = copied
      ? 'Đã sao chép.' : 'Chưa sao chép được. Hãy giữ vào tin nhắn để chép.';
  });
}

for (const frame of document.querySelectorAll('[data-khung]')) {
  const link = frame.querySelector('[data-mo]');
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const map = document.createElement('iframe');
    map.src = link.href;
    map.title = link.dataset.mo;
    map.allow = 'fullscreen';
    const full = document.createElement('a');
    full.className = 'toan-man';
    full.href = link.href;
    full.target = '_blank';
    full.textContent = 'Mở bản đồ toàn màn hình';
    frame.classList.add('dang-mo');
    frame.replaceChildren(map);
    frame.after(full);
    map.focus();
  });
}
