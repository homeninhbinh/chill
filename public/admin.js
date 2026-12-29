// Trang quản trị. Mọi chữ lấy từ dữ liệu đều đưa vào bằng textContent, không ghép HTML.

// Kèm số bản, để sửa web xong thì trình duyệt tải tệp mới.
const { createLeadsTab } = await import(`./admin-khach.js${new URL(import.meta.url).search}`);

const app = document.createElement('main');
document.body.append(app);

let state = null;
let view = { tab: 'khach', roomId: null };
let notice = null;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

async function api(method, path, body) {
  const isFile = body instanceof Blob;
  let response;
  try {
    response = await fetch(`/api/quan-tri/${path}`, {
      method,
      headers: { 'X-Quan-Tri': '1', ...(body && { 'Content-Type': isFile ? 'application/octet-stream' : 'application/json' }) },
      body: body && !isFile ? JSON.stringify(body) : body,
    });
  } catch {
    throw new Error('Không kết nối được tới máy chủ. Hãy kiểm tra mạng.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== 'dang-nhap') state = null;
  if (!response.ok) throw new Error(data.error ?? `Máy chủ báo lỗi ${response.status}.`);
  if (data.rooms) state = data;
  return data;
}

function say(text, bad = false) {
  notice = { text, bad };
}

// Lời nhắc khi máy chủ thấy đường đi của chỗ vừa lưu đáng ngờ.
function doubtNote({ doubts = [] }) {
  if (!doubts.length) return '';
  const list = doubts.slice(0, 3).map(({ sight, why }) => `${sight} (${why})`).join(', ');
  const more = doubts.length > 3 ? ` và ${doubts.length - 3} điểm khác` : '';
  return ` Nên so lại đường đi với Google Maps: ${list}${more}. Hãy xem ghim đã đúng chỗ chưa.`;
}

// Chạy một thao tác, khoá nút trong lúc chờ và báo kết quả.
function action(run, done) {
  return async (event) => {
    event.preventDefault();
    const button = event.submitter ?? event.currentTarget;
    button.disabled = true;
    try {
      const note = await run(event);
      if (done) say(done + (typeof note === 'string' ? note : ''));
      draw();
    } catch (error) {
      say(error.message, true);
      if (state) drawNotice();
      else draw();
    } finally {
      button.disabled = false;
    }
  };
}

// Xoá cần bấm hai lần, để không xoá nhầm.
function deleteButton(label, run, done) {
  let armed = false;
  const confirmed = action(run, done);
  return el('button', {
    type: 'button',
    className: 'xoa',
    onclick: (event) => {
      if (armed) return confirmed(event);
      armed = true;
      const button = event.currentTarget;
      button.textContent = 'Bấm lần nữa để xoá';
      setTimeout(() => { armed = false; button.textContent = label; }, 4000);
    },
  }, label);
}

// Thu nhỏ ảnh ngay trên máy người dùng. Vẽ lại qua canvas cũng xoá luôn GPS trong ảnh.
async function shrink(file, longest) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`Không đọc được ảnh ${file.name}. Hãy dùng ảnh JPG, PNG hoặc WebP.`);
  }
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không xử lý được ảnh.'))), 'image/jpeg', 0.82);
  });
}

function filePicker(label, { multiple = false, onFiles }) {
  const input = el('input', { type: 'file', accept: 'image/*', multiple });
  const caption = el('span', {}, label);
  input.addEventListener('change', async () => {
    const files = [...input.files];
    if (!files.length) return;
    input.disabled = true;
    try {
      for (const [i, file] of files.entries()) {
        caption.textContent = files.length > 1 ? `Đang tải ${i + 1} trên ${files.length}` : 'Đang tải ảnh';
        await onFiles(file);
      }
      say(files.length > 1 ? `Đã tải ${files.length} ảnh.` : 'Đã tải ảnh.');
      draw();
    } catch (error) {
      say(error.message, true);
      draw();
    }
  });
  return el('label', { className: 'tai-anh' }, caption, input);
}

// Mục hay gặp: bấm để thêm hoặc bỏ một dòng, đỡ phải gõ trên điện thoại.
const TYPES = ['Phòng đôi', 'Phòng 2 giường', 'Phòng gia đình', 'Bungalow', 'Phòng tập thể', 'Nguyên căn'];
const AMENITIES = ['Điều hoà', 'Nước nóng', 'Wi-Fi', 'Ban công', 'Chỗ đỗ xe', 'Cho thuê xe máy', 'Xe đạp miễn phí', 'Bữa sáng', 'Bể bơi', 'Bếp nấu ăn'];
function chips(name, common, label) {
  const box = el('div', { className: 'chon-nhanh', role: 'group', ariaLabel: label });
  const input = () => box.closest('form').elements[name];
  const lines = () => input().value.split('\n').map((line) => line.trim()).filter(Boolean);
  const mark = () => {
    const current = lines();
    for (const chip of box.children) chip.setAttribute('aria-pressed', current.includes(chip.textContent));
  };
  box.append(...common.map((item) => el('button', { type: 'button', onclick: () => {
    const current = lines();
    input().value = (current.includes(item) ? current.filter((line) => line !== item) : [...current, item]).join('\n');
    mark();
  } }, item)));
  queueMicrotask(() => { mark(); input().addEventListener('input', mark); });
  return box;
}

// Đứng tại chỗ ở, bấm một nút là điền toạ độ.
function hereButton() {
  const note = el('small', { role: 'status' });
  const button = el('button', { type: 'button', className: 'phu', onclick: () => {
    note.textContent = 'Đang tìm vị trí';
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      button.closest('form').elements.place.value = `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
      note.textContent = `Đã điền, sai số khoảng ${Math.round(coords.accuracy)} m. Bấm lưu để giữ lại.`;
    }, () => { note.textContent = 'Không lấy được vị trí. Hãy bật định vị và cho phép trang này dùng.'; }, { enableHighAccuracy: true, timeout: 20000 });
  } }, 'Lấy vị trí đang đứng');
  return navigator.geolocation && el('div', { className: 'o' }, button, note);
}

function field(label, name, value, { type = 'text', hint, secret, ...props } = {}) {
  const tag = type === 'textarea' ? 'textarea' : 'input';
  return el('label', { className: 'o' },
    el('span', {}, label, secret && el('em', {}, 'Khách không thấy')),
    el(tag, { name, value: value ?? '', ...(tag === 'input' && { type }), ...props }),
    hint && el('small', {}, hint));
}

// Giá có nhiều số 0, nên đọc lại cho dễ kiểm tra.
function priceField(label, name, value, hint) {
  const read = (number) => (Number(number) ? `${Number(number).toLocaleString('vi-VN')}đ một đêm` : hint);
  return field(label, name, value, {
    type: 'number', min: 1, step: 1, inputMode: 'numeric', hint: read(value),
    oninput: ({ currentTarget }) => { currentTarget.closest('label').querySelector('small').textContent = read(currentTarget.value); },
  });
}

const roomForm = {
  read(form) {
    const data = Object.fromEntries(new FormData(form));
    return { ...data, published: form.elements.published.checked };
  },
  draw(room) {
    return el('form', {
      onsubmit: action(async (event) => {
        const data = roomForm.read(event.currentTarget);
        const saved = room.id ? await api('PUT', `phong/${room.id}`, data) : await api('POST', 'phong', data);
        if (saved.id) view.roomId = saved.id;
        return doubtNote(saved);
      }, room.id ? 'Đã lưu phòng.' : 'Đã tạo phòng. Giờ hãy thêm ảnh.'),
    },
    field('Tên chỗ ở', 'name', room.name, { required: true, maxLength: 80, hint: `Khách thấy tên này trên web${room.id ? `, kèm mã ${room.home}` : ''}.` }),
    el('div', { className: 'hang' },
      priceField('Giá một phòng một đêm, thấp nhất', 'price', room.price, 'Đồng. Để trống thì hiện "Hỏi giá qua Zalo".'),
      priceField('Giá một phòng một đêm, cao nhất', 'price_max', room.price_max, 'Đồng. Chỉ có một giá thì để trống.')),
    el('div', { className: 'o' },
      field('Các loại phòng', 'types', room.types, { type: 'textarea', rows: 3, maxLength: 1000, hint: 'Mỗi dòng một loại, không cần ghi giá. Khách hỏi giá từng loại qua Zalo.' }),
      chips('types', TYPES, 'Loại phòng hay gặp')),
    el('div', { className: 'hang' },
      field('Cả Home ở được tối đa bao nhiêu khách', 'guests', room.guests, { type: 'number', min: 1, max: 100, inputMode: 'numeric' }),
      field('Giường', 'beds', room.beds, { maxLength: 80, placeholder: '1 giường đôi' }),
      field('Khu vực', 'area', room.area, { maxLength: 80, placeholder: 'Gần Tam Cốc' })),
    field('Mô tả', 'description', room.description, { type: 'textarea', rows: 5, maxLength: 5000 }),
    el('div', { className: 'o' },
      field('Tiện nghi', 'amenities', room.amenities, { type: 'textarea', rows: 4, maxLength: 2000, hint: 'Mỗi dòng một tiện nghi. Bấm các nút dưới đây để thêm nhanh.' }),
      chips('amenities', AMENITIES, 'Tiện nghi hay gặp')),
    el('fieldset', {},
      el('legend', {}, 'Vị trí'),
      el('p', {}, 'Khách thấy ghim ở đúng vị trí này. Địa chỉ và ghi chú thì chỉ bạn thấy.'),
      field('Toạ độ hoặc đường dẫn Google Maps', 'place', room.place, { placeholder: '20.2298, 105.9342', hint: 'Điện thoại: mở Google Maps, giữ ngón tay vào chỗ ở rồi chép dãy số hiện ra. Máy tính: bấm chuột phải vào chỗ ở rồi bấm dòng toạ độ.' }),
      hereButton(),
      field('Địa chỉ', 'address', room.address, { maxLength: 300, secret: true })),
    field('Ghi chú riêng', 'note', room.note, { type: 'textarea', rows: 3, maxLength: 5000, secret: true }),
    el('label', { className: 'chon' },
      el('input', { type: 'checkbox', name: 'published', checked: room.published }),
      el('span', {}, el('b', {}, 'Cho khách xem phòng này'), 'Phòng cần có ít nhất một ảnh thì khách mới thấy. Bỏ chọn thì phòng chỉ nằm trong trang quản trị.')),
    el('div', { className: 'nut-hang luu' },
      el('button', { className: 'nut' }, room.id ? 'Lưu phòng' : 'Tạo phòng'),
      room.id && room.published && el('a', { href: room.url, target: '_blank' }, 'Xem như khách')));
  },
};

// Kéo một khung trên ảnh để làm nhoè biển hiệu, số nhà. Ảnh mới thay hẳn ảnh cũ trên máy chủ.
async function coverSign(photo) {
  const picture = new Image();
  picture.src = `/anh/${photo.file}`;
  try {
    await picture.decode();
  } catch {
    say('Không mở được ảnh này. Hãy thử lại.', true);
    return draw();
  }
  const canvas = el('canvas', { width: picture.naturalWidth, height: picture.naturalHeight, ariaLabel: 'Ảnh cần che' });
  const context = canvas.getContext('2d');
  const boxes = [];
  let dragging = null;
  // Thu vùng chọn về vài ô màu rồi phóng lại, nên không khôi phục được chữ.
  const blur = ({ x, y, w, h }) => {
    if (w < 4 || h < 4) return;
    const cell = Math.max(w, h) / 6;
    const tiny = el('canvas', { width: Math.max(2, Math.round(w / cell)), height: Math.max(2, Math.round(h / cell)) });
    tiny.getContext('2d').drawImage(picture, x, y, w, h, 0, 0, tiny.width, tiny.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(tiny, x, y, w, h);
  };
  const paint = () => {
    context.drawImage(picture, 0, 0);
    boxes.forEach(blur);
    if (dragging) {
      blur(dragging.box);
      context.lineWidth = canvas.width / 200;
      context.strokeStyle = '#f2b705';
      context.strokeRect(dragging.box.x, dragging.box.y, dragging.box.w, dragging.box.h);
    }
    save.disabled = !boxes.length;
    undo.disabled = !boxes.length;
  };
  const spot = (event) => {
    const area = canvas.getBoundingClientRect();
    const inside = (value, max) => Math.min(max, Math.max(0, value * max));
    return { x: inside((event.clientX - area.left) / area.width, canvas.width), y: inside((event.clientY - area.top) / area.height, canvas.height) };
  };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const from = spot(event);
    dragging = { from, box: { ...from, w: 0, h: 0 } };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const { from } = dragging;
    const to = spot(event);
    dragging.box = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), w: Math.abs(to.x - from.x), h: Math.abs(to.y - from.y) };
    paint();
  });
  const release = () => {
    if (dragging && dragging.box.w >= 8 && dragging.box.h >= 8) boxes.push(dragging.box);
    dragging = null;
    paint();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const undo = el('button', { type: 'button', className: 'phu', onclick: () => { boxes.pop(); paint(); } }, 'Bỏ vùng vừa che');
  const save = el('button', { type: 'button', className: 'nut', onclick: action(async () => {
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.88); });
    if (!blob) throw new Error('Không xử lý được ảnh.');
    await api('PUT', `anh/${photo.id}`, blob);
    await api('PUT', `anh/${photo.id}/nho`, await shrink(blob, 800));
    dialog.close();
  }, 'Đã che và thay ảnh.') }, 'Lưu ảnh đã che');
  const dialog = el('dialog', { className: 'che-anh', onclose: () => dialog.remove() },
    el('p', {}, 'Kéo ngón tay hoặc chuột trên ảnh để che biển hiệu, số nhà. Che được nhiều chỗ.'),
    canvas,
    el('div', { className: 'nut-hang' }, save, undo, el('button', { type: 'button', className: 'phu', onclick: () => dialog.close() }, 'Đóng')));
  document.body.append(dialog);
  paint();
  dialog.showModal();
}

function photoList(room) {
  return el('section', {},
    el('h2', {}, 'Ảnh phòng'),
    el('p', {}, 'Nên có 3 đến 5 ảnh thật: giường, nhà vệ sinh, view, chỗ ngồi chơi. Khách vuốt xem 5 ảnh đầu ngay ở thẻ phòng. Ảnh nào thấy biển hiệu hoặc số nhà thì bấm "Che biển hiệu". Chỉ đăng ảnh chủ nhà cho phép dùng.'),
    el('ul', { className: 'luoi' }, room.photos.map((photo, i) => el('li', {},
      el('img', { src: `/anh/${photo.small ?? photo.file}`, alt: `Ảnh ${i + 1}` }),
      i === 0
        ? el('b', {}, 'Ảnh bìa')
        : el('button', { type: 'button', onclick: action(() => api('PUT', `anh/${photo.id}/bia`), 'Đã đổi ảnh bìa.') }, 'Đặt làm bìa'),
      el('button', { type: 'button', onclick: () => coverSign(photo) }, 'Che biển hiệu'),
      deleteButton('Xoá ảnh', () => api('DELETE', `anh/${photo.id}`), 'Đã xoá ảnh.')))),
    filePicker('Thêm ảnh', {
      multiple: true,
      onFiles: async (file) => {
        const { id } = await api('POST', `phong/${room.id}/anh`, await shrink(file, 1800));
        await api('PUT', `anh/${id}/nho`, await shrink(file, 800));
      },
    }));
}

function roomsTab() {
  if (view.roomId) {
    const room = view.roomId === 'moi' ? { photos: [] } : state.rooms.find((item) => item.id === view.roomId);
    if (room) {
      return [
        el('button', { type: 'button', className: 've', onclick: () => go({ tab: 'phong', roomId: null }) }, 'Về danh sách phòng'),
        el('h1', {}, room.id ? room.home : 'Phòng mới'),
        room.id && photoList(room),
        roomForm.draw(room),
        room.id && deleteButton('Xoá phòng', async () => {
          await api('DELETE', `phong/${room.id}`);
          view.roomId = null;
        }, 'Đã xoá phòng.'),
      ];
    }
  }
  return [
    el('div', { className: 'dau-muc' }, el('h1', {}, 'Phòng'),
      el('button', { type: 'button', className: 'nut', onclick: () => go({ tab: 'phong', roomId: 'moi' }) }, 'Thêm phòng')),
    codeLookup(),
    state.rooms.length === 0 && el('p', {}, 'Chưa có phòng nào. Bấm "Thêm phòng" để bắt đầu.'),
    el('ul', { className: 'ds' }, state.rooms.map((room) => el('li', {},
      el('button', { type: 'button', onclick: () => go({ tab: 'phong', roomId: room.id }) },
        room.photos[0] ? el('img', { src: `/anh/${room.photos[0].small ?? room.photos[0].file}`, alt: '' }) : el('span', { className: 'o-trong' }),
        el('span', {}, el('b', {}, `${room.home}: ${room.name}`),
          [room.shown ? 'Đang hiện cho khách' : room.published ? 'Chưa có ảnh nên khách chưa thấy' : 'Chưa hiện cho khách', room.photos.length < 3 && (room.photos.length ? `mới có ${room.photos.length} ảnh` : 'chưa có ảnh'), room.sample && 'phòng mẫu'].filter(Boolean).join(', ')))))),
  ];
}

function sightsTab() {
  return [
    el('h1', {}, 'Điểm du lịch'),
    el('p', {}, 'Chưa có ảnh thì khách thấy một biểu tượng đơn giản. Chỉ tải ảnh bạn có quyền dùng.'),
    el('ul', { className: 'ds-diem' }, state.sights.map((sight) => el('li', {},
      sight.photo ? el('img', { src: `/anh/${sight.photo}`, alt: `Ảnh ${sight.name}` }) : el('span', { className: 'o-trong' }),
      el('div', {},
        el('h2', {}, sight.name),
        !sight.confirmed && el('p', { className: 'can-xem' }, 'Toạ độ gần đúng. Hãy dán toạ độ từ Google Maps để khoảng cách chính xác hơn.'),
        el('form', {
          onsubmit: action((event) => api('PUT', `diem/${sight.id}`, Object.fromEntries(new FormData(event.currentTarget))), `Đã lưu vị trí ${sight.name}.`),
        },
        field('Toạ độ hoặc đường dẫn Google Maps', 'place', `${sight.lat}, ${sight.lng}`, { required: true }),
        el('button', {}, 'Lưu vị trí')),
        el('div', { className: 'nut-hang' },
          filePicker(sight.photo ? 'Đổi ảnh' : 'Tải ảnh', {
            onFiles: async (file) => api('PUT', `diem/${sight.id}/anh`, await shrink(file, 800)),
          }),
          sight.photo && deleteButton('Xoá ảnh', () => api('DELETE', `diem/${sight.id}/anh`), 'Đã xoá ảnh.')))))),
  ];
}

// Danh sách chỗ ở để chọn, đọc từ tệp trên máy người dùng. Chỉ chỗ được đánh dấu mới gửi lên máy chủ,
// và luôn là phòng nháp: chưa hiện cho khách.
const places = { all: [], picked: new Set(), search: '', area: '' };

const searchable = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const isAdded = (place) => state.rooms.some((room) => room.name === place.name && room.note.includes(place.id));

// Mở tệp danh sách chỗ ở. Máy chủ giữ lại điện thoại và địa chỉ để đưa vào bảng Home và ô tra mã.
async function readPlaces(file) {
  let list;
  try {
    list = JSON.parse(await file.text());
  } catch {
    list = null;
  }
  const valid = (item) => ['id', 'name', 'area', 'type', 'address', 'phone', 'link'].every((key) => typeof item?.[key] === 'string')
    && Number.isFinite(item.lat) && Number.isFinite(item.lng);
  if (!Array.isArray(list) || !list.length || !list.every(valid)) throw new Error('Tệp này không phải danh sách chỗ ở.');
  Object.assign(places, { all: list, picked: new Set(), search: '', area: '' });
  await api('PUT', 'lien-he', list.map(({ name, lat, lng, phone, address, link }) => ({ name, lat, lng, phone, address, link })));
}

async function addDrafts() {
  const chosen = places.all.filter((place) => places.picked.has(place.id));
  if (!chosen.length) throw new Error('Hãy đánh dấu ít nhất một chỗ.');
  for (const place of chosen) {
    await api('POST', 'phong', {
      name: place.name,
      area: place.area,
      place: `${place.lat}, ${place.lng}`,
      published: false,
      note: [
        place.phone && `Điện thoại: ${place.phone}`,
        place.address && `Địa chỉ: ${place.address}`,
        place.link && `Trang của chỗ ở: ${place.link}`,
        'Lấy từ dữ liệu mở Overture Maps, chưa kiểm tra. Hãy hỏi chủ nhà trước khi hiện cho khách.',
        `Mã: ${place.id}`,
      ].filter(Boolean).join('\n'),
    });
    // Bỏ dấu từng chỗ, để bấm lại sau khi lỗi mạng không tạo phòng trùng.
    places.picked.delete(place.id);
  }
  say(`Đã thêm ${chosen.length} phòng nháp. Khách chưa thấy các phòng này.`);
}

// Giá một chỗ trong danh sách, chưa cần tạo phòng.
function stayPriceForm(stay) {
  return el('form', { onsubmit: action((event) => api('PUT', `cho-o/${stay.ma}/gia`, Object.fromEntries(new FormData(event.currentTarget))), `Đã lưu giá của ${stay.ten}.`) },
    el('div', { className: 'hang' },
      priceField('Giá một đêm, thấp nhất', 'price', stay.price, 'Đồng. Để trống thì khách thấy "Hỏi giá".'),
      priceField('Giá một đêm, cao nhất', 'price_max', stay.price_max, 'Đồng. Chỉ có một giá thì để trống.')),
    el('button', { className: 'nut' }, 'Lưu giá'));
}

// Khách nhắn tên hoặc mã như "Home 217" thì tra ở đây ra vị trí thật và liên hệ.
function codeLookup() {
  const input = el('input', { type: 'text', name: 'ma', required: true, autocomplete: 'off', placeholder: 'Amira Homestay hoặc Home 217' });
  const result = el('div', { role: 'status' });
  // Tìm theo tên. Nhiều chỗ khớp thì liệt kê để bấm chọn.
  const byName = async () => {
    const words = searchable(input.value).split(/\s+/).filter(Boolean);
    const { stays } = await api('GET', 'cho-o');
    const found = [...state.rooms.map(({ code, home, name }) => ({ code, label: `${name} (${home})` })),
      ...stays.map(({ ma, ten, khu }) => ({ code: ma, label: `${ten}, ${khu}` }))]
      .filter(({ label }) => words.every((word) => searchable(label).includes(word)));
    if (!found.length) throw new Error('Không thấy chỗ nào tên như vậy.');
    if (found.length === 1) return found[0].code;
    result.replaceChildren(
      el('p', {}, found.length > 20 ? `Có ${found.length} chỗ, đang hiện 20 chỗ đầu. Gõ thêm chữ để thu hẹp.` : `Có ${found.length} chỗ, bấm để chọn.`),
      el('ul', { className: 'tra-ds' }, found.slice(0, 20).map(({ code, label }) => el('li', {}, el('button', { type: 'button', onclick: () => { input.value = String(code); look(); } }, label)))));
    return null;
  };
  const look = async (event) => {
    event?.preventDefault();
    try {
      const code = Number(/^\s*(?:home)?[\s-]*(\d{1,6})\s*$/i.exec(input.value)?.[1]) || await byName();
      if (!code) return;
      const posted = state.rooms.find((room) => room.code === code);
      if (posted) return go({ tab: 'phong', roomId: posted.id });
      const { stay } = await api('GET', `cho-o/${code}`);
      const place = `${stay.lat}, ${stay.lng}`;
      result.replaceChildren(...[
        el('p', {}, el('b', {}, `${stay.home}: ${stay.ten}`), `, ${[stay.loai, stay.khu].filter(Boolean).join(', ')}`),
        stay.phone && el('p', {}, 'Điện thoại: ', el('a', { href: `tel:${stay.phone.split(/[,;]/)[0].replace(/[^\d+]/g, '')}` }, stay.phone)),
        stay.address && el('p', {}, `Địa chỉ: ${stay.address}`),
        el('p', {}, !stay.photos ? 'Chỗ này chưa có ảnh nên khách chưa thấy.' : stay.picked ? 'Khách đang thấy chỗ này trên web.' : 'Chỗ này đang ẩn. Muốn hiện thì vào mục Homestay trên web.'),
        stay.source && el('p', {}, `Khách đang thấy giá tham khảo theo ${stay.source}. Lưu giá mới ở dưới thì thay bằng giá của bạn.`),
        stayPriceForm(stay),
        el('p', { className: 'nut-hang' },
          el('a', { href: `https://www.google.com/maps/search/?api=1&query=${stay.lat},${stay.lng}`, target: '_blank', rel: 'noopener noreferrer' }, 'Mở vị trí trên Google Maps'),
          el('button', { type: 'button', className: 'nut', onclick: action(() => api('POST', 'phong', {
            name: stay.ten, area: stay.khu, place, published: false, ...(!stay.source && { price: stay.price, price_max: stay.price_max }), note: 'Vị trí lấy từ dữ liệu mở, hãy hỏi lại chủ nhà.',
          }), 'Đã thêm vào phòng nháp. Khách chưa thấy.') }, 'Thêm vào phòng nháp')),
      ].filter(Boolean));
    } catch (error) {
      result.replaceChildren(el('p', { className: 'loi' }, error.message));
    }
  };
  return el('section', { className: 'tra-ma' },
    el('h2', {}, 'Tra chỗ ở và nhập giá'),
    el('p', {}, 'Khách thấy tên, ảnh, khoảng giá và vị trí của các chỗ được chọn trong mục Homestay trên web. Gõ tên hoặc mã vào đây để xem số điện thoại, địa chỉ và nhập giá.'),
    el('form', { className: 'hang', onsubmit: look }, el('label', { className: 'o' }, el('span', {}, 'Tên hoặc mã'), input), el('button', { className: 'nut' }, 'Tra')),
    result,
    homeTable());
}

function placesPicker(done) {
  const picker = el('input', { type: 'file', accept: '.json,application/json' });
  picker.addEventListener('change', async () => {
    try {
      await readPlaces(picker.files[0]);
      done();
    } catch (error) {
      say(error.message, true);
    }
    draw();
  });
  return picker;
}

// Cả bảng tên, giá và vị trí thật. Điện thoại và địa chỉ có sau khi mở tệp danh sách một lần.
function homeTable() {
  return el('div', { className: 'bang-home' },
    el('p', { className: 'nut-hang' }, el('a', { className: 'nut', href: '/api/quan-tri/bang-home.xlsx', download: 'bang-home.xlsx' }, 'Tải bảng Home về Excel')),
    el('p', {}, 'Bảng có tên, giá và vị trí thật của mọi Home. Đừng gửi bảng này cho khách.'),
    state.contacts === 0 && [
      el('p', {}, 'Muốn có thêm điện thoại và địa chỉ thì mở tệp danh-sach-cho-o.json, chỉ cần một lần.'),
      el('label', { className: 'tai-anh' }, 'Mở tệp danh sách', placesPicker(() => say(`Đã thêm điện thoại và địa chỉ của ${state.contacts} Home. Bạn tải lại bảng nhé.`))),
    ],
    el('label', { className: 'tai-anh' }, 'Mở tệp giá', pricesPicker()));
}

// Nhập nhiều giá một lượt từ tệp JSON: [{ name, lat, lng, price, priceMax, source }].
function pricesPicker() {
  const picker = el('input', { type: 'file', accept: '.json,application/json' });
  picker.addEventListener('change', async () => {
    try {
      const list = JSON.parse(await picker.files[0].text().catch(() => ''));
      const { saved } = await api('PUT', 'gia', list);
      say(`Đã mở tệp, có giá cho ${saved} chỗ. Giá bạn tự nhập trước đó được giữ nguyên.`);
    } catch (error) {
      say(error instanceof SyntaxError ? 'Tệp này không phải danh sách giá.' : error.message, true);
    }
    draw();
  });
  return picker;
}

function placesTab() {
  const picker = placesPicker(() => { notice = null; });
  const head = [
    el('h1', {}, 'Chỗ ở khác'),
    el('p', {}, 'Đánh dấu những chỗ bạn đang hợp tác rồi thêm vào nháp. Khách chưa thấy gì cho tới khi bạn mở phòng và chọn cho khách xem.'),
    el('label', { className: 'tai-anh' }, places.all.length ? 'Mở danh sách khác' : 'Mở tệp danh sách', picker),
  ];
  if (!places.all.length) return head;

  const list = el('ul', { className: 'ds-cho' });
  const count = el('p', { role: 'status' });
  const add = el('button', { type: 'button', className: 'nut', onclick: action(addDrafts) });
  const drawCount = () => {
    add.textContent = places.picked.size ? `Thêm ${places.picked.size} chỗ vào nháp` : 'Thêm vào nháp';
  };
  const drawList = () => {
    const words = searchable(places.search).split(/\s+/).filter(Boolean);
    const shown = places.all.filter((place) => (!places.area || place.area === places.area)
      && words.every((word) => searchable(`${place.name} ${place.address} ${place.phone}`).includes(word)));
    count.textContent = `${shown.length} chỗ`;
    list.replaceChildren(...shown.map((place) => {
      const added = isAdded(place);
      return el('li', {},
        el('label', { className: 'chon' },
          el('input', {
            type: 'checkbox', checked: added || places.picked.has(place.id), disabled: added,
            onchange: (event) => {
              places.picked[event.currentTarget.checked ? 'add' : 'delete'](place.id);
              drawCount();
            },
          }),
          el('span', {}, el('b', {}, place.name),
            [added && 'Đã thêm', place.type, place.area, place.phone].filter(Boolean).join(', '))),
        /^https?:\/\//.test(place.link) && el('a', { href: place.link, target: '_blank', rel: 'noopener noreferrer' }, 'Xem trang'));
    }));
  };
  const areas = [...new Set(places.all.map((place) => place.area))];
  drawList();
  drawCount();
  return [
    ...head,
    el('div', { className: 'hang loc-cho' },
      el('label', { className: 'o' }, el('span', {}, 'Tìm tên, địa chỉ hoặc số điện thoại'),
        el('input', { type: 'search', value: places.search, oninput: (event) => { places.search = event.currentTarget.value; drawList(); } })),
      el('label', { className: 'o' }, el('span', {}, 'Khu vực'),
        el('select', { onchange: (event) => { places.area = event.currentTarget.value; drawList(); } },
          el('option', { value: '' }, 'Tất cả'),
          areas.map((area) => el('option', { value: area, selected: area === places.area }, area))))),
    count,
    list,
    el('div', { className: 'them-cho' }, add),
  ];
}

// Chọn homestay khách thấy trên web. Bỏ chọn chỉ ẩn đi, ảnh và giá vẫn giữ.
const picks = { all: null, search: '', area: '', onlyShown: true };

function picksTab() {
  const list = el('ul', { className: 'ds-chon' });
  const count = el('p', { role: 'status' });
  const total = el('b', {});
  const drawList = () => {
    const words = searchable(picks.search).split(/\s+/).filter(Boolean);
    const found = picks.all.filter((stay) => stay.bia && (!picks.onlyShown || words.length || stay.chon) && (!picks.area || stay.khu === picks.area)
      && words.every((word) => searchable(`${stay.ten} home ${stay.ma}`).includes(word)));
    total.textContent = `Khách đang thấy ${picks.all.filter((stay) => stay.chon && stay.bia).length} homestay.`;
    count.textContent = found.length > 100 ? `${found.length} chỗ, đang hiện 100 chỗ đầu. Gõ tên hoặc chọn khu để thu hẹp.` : `${found.length} chỗ`;
    list.replaceChildren(...found.slice(0, 100).map((stay) => el('li', {}, el('label', {},
      el('img', { src: `/anh/${stay.bia}`, alt: '', width: 80, height: 60, loading: 'lazy' }),
      el('span', {}, el('b', {}, stay.ten), [stay.loai, stay.khu].filter(Boolean).join(', ')),
      el('input', {
        type: 'checkbox', checked: stay.chon, ariaLabel: `Hiện ${stay.ten} cho khách`,
        onchange: async (event) => {
          const box = event.currentTarget;
          box.disabled = true;
          try {
            const saved = await api('PUT', `cho-o/${stay.ma}/chon`, { chon: box.checked });
            stay.chon = box.checked;
            say(stay.chon ? `Khách đã thấy ${stay.ten}.${doubtNote(saved)}` : `Đã ẩn ${stay.ten}. Ảnh và giá vẫn giữ.`);
            total.textContent = `Khách đang thấy ${picks.all.filter((one) => one.chon && one.bia).length} homestay.`;
          } catch (error) {
            box.checked = stay.chon;
            say(error.message, true);
          }
          box.disabled = false;
          drawNotice();
        },
      })))));
  };
  const box = el('div', {}, el('p', {}, 'Đang mở danh sách…'));
  const open = () => {
    const areas = [...new Set(picks.all.filter((stay) => stay.bia).map((stay) => stay.khu))].sort((a, b) => a.localeCompare(b, 'vi'));
    box.replaceChildren(
      el('div', { className: 'hang loc-cho' },
        el('label', { className: 'o' }, el('span', {}, 'Tìm tên để thêm hoặc bỏ'),
          el('input', { type: 'search', value: picks.search, oninput: (event) => { picks.search = event.currentTarget.value; drawList(); } })),
        el('label', { className: 'o' }, el('span', {}, 'Khu vực'),
          el('select', { onchange: (event) => { picks.area = event.currentTarget.value; drawList(); } },
            el('option', { value: '' }, 'Tất cả'),
            areas.map((area) => el('option', { value: area, selected: area === picks.area }, area))))),
      el('label', { className: 'chon' },
        el('input', { type: 'checkbox', checked: picks.onlyShown, onchange: (event) => { picks.onlyShown = event.currentTarget.checked; drawList(); } }),
        el('span', {}, 'Chỉ xem chỗ đang hiện cho khách')),
      count, list);
    drawList();
  };
  api('GET', 'cho-o').then(({ stays }) => { picks.all = stays; open(); }, (error) => box.replaceChildren(el('p', { className: 'loi' }, error.message)));
  return [
    el('h1', {}, 'Homestay trên web'),
    el('p', {}, total, ' Đánh dấu là khách thấy, bỏ dấu là ẩn. Chỗ chưa có ảnh không nằm trong danh sách này.'),
    box,
  ];
}

function settingsTab() {
  return [
    el('h1', {}, 'Cài đặt'),
    el('form', { onsubmit: action((event) => api('PUT', 'cai-dat', Object.fromEntries(new FormData(event.currentTarget))), 'Đã lưu cài đặt.') },
      field('Tên web', 'siteName', state.settings.siteName, { required: true, maxLength: 60 }),
      field('Số Zalo', 'zalo', state.settings.zalo, { type: 'tel', hint: 'Để trống thì web không hiện nút Zalo.' }),
      field('Số WhatsApp cho khách nước ngoài', 'whatsapp', state.settings.whatsapp, { type: 'tel', hint: 'Cài WhatsApp trên số này rồi mới điền. Bản tiếng Anh sẽ dùng WhatsApp thay cho Zalo. Để trống thì vẫn dùng Zalo.' }),
      field('Tên của bạn', 'ownerName', state.settings.ownerName, { maxLength: 60, hint: 'Hiện ở trang giới thiệu và khung hỏi phòng. Để trống thì web không có trang giới thiệu.' }),
      field('Lời giới thiệu', 'ownerIntro', state.settings.ownerIntro, { type: 'textarea', rows: 4, maxLength: 1000, hint: 'Vài câu về bạn. Mọi người đều đọc được.' }),
      field('Lời giới thiệu bằng tiếng Anh', 'ownerIntroEn', state.settings.ownerIntroEn, { type: 'textarea', rows: 4, maxLength: 1000, hint: 'Hiện ở trang giới thiệu tiếng Anh. Để trống thì trang đó chỉ có tên của bạn.' }),
      field('Mã xác minh Google Search Console', 'googleCode', state.settings.googleCode, { hint: 'Dán thẻ meta Google đưa khi chọn cách xác minh "Thẻ HTML".' }),
      field('Mã xác minh Bing Webmaster', 'bingCode', state.settings.bingCode, { hint: 'Dán thẻ meta Bing đưa. Không bắt buộc.' }),
      el('button', { className: 'nut' }, 'Lưu cài đặt')),
    el('section', {},
      el('h2', {}, 'Ảnh của bạn'),
      el('p', {}, 'Hiện ở trang giới thiệu, để khách biết đang nói chuyện với ai.'),
      state.settings.ownerPhoto && el('img', { className: 'anh-chu', src: `/anh/${state.settings.ownerPhoto}`, alt: 'Ảnh của bạn' }),
      el('div', { className: 'nut-hang' },
        filePicker(state.settings.ownerPhoto ? 'Đổi ảnh' : 'Tải ảnh', { onFiles: async (file) => api('PUT', 'chu-web/anh', await shrink(file, 800)) }),
        state.settings.ownerPhoto && deleteButton('Xoá ảnh', () => api('DELETE', 'chu-web/anh'), 'Đã xoá ảnh.'))),
  ];
}

const leadsTab = createLeadsTab({ el, api, action, field, deleteButton, draw, say, drawNotice, getState: () => state });

function loginView() {
  return el('section', { className: 'dang-nhap' },
    el('h1', {}, 'Quản trị phòng'),
    el('div', { id: 'bao', role: 'status' }),
    el('form', { onsubmit: action((event) => api('POST', 'dang-nhap', Object.fromEntries(new FormData(event.currentTarget)))) },
      field('Mật khẩu', 'password', '', { type: 'password', required: true, autocomplete: 'current-password' }),
      el('button', { className: 'nut' }, 'Đăng nhập')));
}

function go(next) {
  view = next;
  notice = null;
  draw();
  scrollTo(0, 0);
}

function drawNotice() {
  const box = document.getElementById('bao');
  box.textContent = notice?.text ?? '';
  box.className = notice?.bad ? 'loi' : '';
}

function draw() {
  if (!state) {
    app.replaceChildren(loginView());
  } else {
    const tabs = { khach: ['Khách hỏi', leadsTab], phong: ['Phòng', roomsTab], 'tren-web': ['Homestay trên web', picksTab], 'chon-cho': ['Chỗ ở khác', placesTab], diem: ['Điểm du lịch', sightsTab], 'cai-dat': ['Cài đặt', settingsTab] };
    app.replaceChildren(
      el('nav', {},
        Object.entries(tabs).map(([id, [label]]) => el('button', { type: 'button', 'aria-current': view.tab === id && 'page', onclick: () => go({ tab: id, roomId: null }) }, label, id === 'khach' && state.newLeads > 0 && el('span', { className: 'dem-moi' }, String(state.newLeads)))),
        el('a', { href: '/', target: '_blank' }, 'Xem web'),
        el('button', { type: 'button', onclick: action(async () => { await api('POST', 'dang-xuat'); state = null; }) }, 'Đăng xuất')),
      el('div', { id: 'bao', role: 'status' }),
      ...tabs[view.tab][1]().filter(Boolean),
    );
  }
  drawNotice();
}

try {
  await api('GET', 'du-lieu');
} catch {
  // Chưa đăng nhập.
}
draw();
