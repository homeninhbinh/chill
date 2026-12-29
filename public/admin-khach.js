// Mục "Khách hỏi" của trang quản trị: ai hỏi chỗ nào, đã chốt chưa, hoa hồng bao nhiêu, và chỗ nào được quan tâm nhất.
const { copy } = await import(`./zalo.js${new URL(import.meta.url).search}`);

const STATUSES = { moi: 'Mới', 'dang-hoi': 'Đang hỏi chủ nhà', 'da-chot': 'Đã chốt', 'khong-chot': 'Không chốt' };
const money = (value) => `${value.toLocaleString('vi-VN')}đ`;
const shortDay = (value) => value.split('-').reverse().slice(0, 2).map(Number).join('/');
const nightsOf = ({ arrive, leave }) => (arrive && leave ? Math.round((new Date(leave) - new Date(arrive)) / 86_400_000) : 0);
const whenAsked = (time) => new Date(time).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' });

function stayText(lead) {
  const nights = nightsOf(lead);
  return [
    lead.arrive && (lead.leave ? `${shortDay(lead.arrive)} đến ${shortDay(lead.leave)}, ${nights} đêm` : `đến ngày ${shortDay(lead.arrive)}`),
    !lead.arrive && lead.leave && `về ngày ${shortDay(lead.leave)}`,
    lead.guests && `${lead.guests} khách`, lead.type, lead.hour && `tới lúc ${lead.hour}:00`,
  ].filter(Boolean).join(', ');
}

const englishDay = (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
// Khách hỏi từ trang tiếng Anh thì tin soạn sẵn cũng bằng tiếng Anh.
function toEnglishGuest(lead, siteName) {
  const facts = [
    lead.arrive && (lead.leave ? `${englishDay(lead.arrive)} to ${englishDay(lead.leave)}` : `arriving ${englishDay(lead.arrive)}`),
    !lead.arrive && lead.leave && `leaving ${englishDay(lead.leave)}`,
    lead.guests && (lead.guests === 1 ? '1 guest' : `${lead.guests} guests`), lead.type, lead.hour && `arriving at ${lead.hour}:00`,
  ].filter(Boolean).join(', ');
  return [
    `Hello${lead.name ? ` ${lead.name}` : ''}, this is ${siteName}.`,
    `I got your request about ${lead.place ? `a room at ${lead.place.name}` : 'a room in Ninh Binh'}${facts && ` (${facts})`}.`,
    lead.arrive ? 'I am checking availability and price, and will write back as soon as I know.' : 'Which dates are you coming, and how many of you are there?',
  ].join('\n');
}

// Tin gửi khách và tin hỏi chủ nhà. Tin hỏi chủ nhà không có tên và số của khách.
const toGuest = (lead, siteName) => [
  `Chào ${lead.name || 'bạn'}, mình là ${siteName}.`,
  `Mình nhận được yêu cầu hỏi ${lead.place ? `phòng ở ${lead.place.name}` : 'phòng ở Ninh Bình'}${stayText(lead) && ` (${stayText(lead)})`}.`,
  lead.arrive ? 'Mình đang hỏi phòng trống và giá, có là báo bạn ngay nhé.' : 'Bạn đi ngày nào và mấy người để mình hỏi phòng trống nhé?',
].join('\n');
const toHost = (lead) => [
  'Chào anh/chị, em có khách muốn hỏi phòng.',
  stayText(lead) && `Khách cần: ${stayText(lead)}.`,
  'Bên mình còn phòng không, và giá bao nhiêu một đêm ạ?',
].filter(Boolean).join('\n');

// Khách từ trang tiếng Anh để lại số WhatsApp khi web đã bật WhatsApp. Ứng dụng này cho điền sẵn tin.
const whatsAppLink = (phone, message) => `https://wa.me/${phone.replace(/^0/, '84').replace(/^\+/, '')}?text=${encodeURIComponent(message)}`;
const zaloLink = (phone) => `https://zalo.me/${phone.replace(/^\+/, '')}`;
// Chủ nhà có thể có nhiều số trong một ô, chỉ lấy số đầu.
const firstPhone = (text) => text.split(/[,;/]/)[0].replace(/[^\d+]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');

export function createLeadsTab({ el, api, action, field, deleteButton, draw, say, drawNotice, getState }) {
  let data = null;
  let filter = 'can-lam';
  let push = null;
  let adding = false;
  let failed = '';

  const keep = (result) => { data = { leads: result.leads, report: result.report }; };
  const load = async () => {
    try { keep(await api('GET', 'khach-hoi')); failed = ''; } catch (error) { failed = getState() ? error.message : ''; }
    draw();
  };

  // Mở Zalo và chép sẵn tin, vì Zalo không cho điền sẵn.
  const zaloButton = (label, phone, message, className) => el('a', {
    className, href: zaloLink(phone), target: '_blank', rel: 'noopener noreferrer',
    onclick: async () => { say(await copy(message) ? 'Đã chép tin. Vào ô chat Zalo rồi dán.' : 'Chưa chép được tin, bạn tự gõ giúp nhé.'); drawNotice(); },
  }, label);

  function leadCard(lead) {
    const suggest = (total) => (lead.rate && total ? Math.round(total * lead.rate / 100) : '');
    const hostPhone = lead.place && firstPhone(lead.place.hostPhone);
    const form = el('form', {
      onsubmit: action(async (event) => keep(await api('PUT', `khach-hoi/${lead.id}`, Object.fromEntries(new FormData(event.currentTarget)))), 'Đã lưu.'),
    },
    el('div', { className: 'hang' },
      el('label', { className: 'o' }, el('span', {}, 'Tình trạng'),
        el('select', { name: 'status' }, Object.entries(STATUSES).map(([id, label]) => el('option', { value: id, selected: id === lead.status }, label)))),
      field('Tổng tiền phòng', 'total', lead.total, {
        type: 'number', min: 1, step: 1, inputMode: 'numeric', hint: lead.rate ? `Nhà này đồng ý ${lead.rate}%, web tự tính hoa hồng.` : 'Đồng, cả đợt ở.',
        oninput: ({ currentTarget }) => { if (lead.rate) form.elements.commission.value = suggest(Number(currentTarget.value)); },
      }),
      field('Hoa hồng của bạn', 'commission', lead.commission, { type: 'number', min: 1, step: 1, inputMode: 'numeric', hint: 'Đồng. Cộng cả tiền từ thuê xe, tour nếu có.' })),
    field('Ghi chú', 'note', lead.note, { type: 'textarea', rows: 2, maxLength: 2000 }),
    el('button', { className: 'nut' }, 'Lưu'));
    return el('li', { className: `kh kh-${lead.status}` },
      el('div', { className: 'kh-dau' },
        el('b', {}, lead.erased ? 'Đã xoá thông tin khách' : [lead.name, lead.phone].filter(Boolean).join(', ')),
        el('span', { className: 'kh-nhan' }, STATUSES[lead.status])),
      el('p', {}, lead.place ? el('a', { href: lead.place.url, target: '_blank' }, lead.place.name) : 'Nhờ tìm phòng giúp', lead.place && ` (${lead.place.home})`),
      stayText(lead) && el('p', {}, stayText(lead)),
      lead.lang === 'en' && !lead.erased && el('p', {}, el('b', {}, 'Khách dùng tiếng Anh, tin soạn sẵn cũng bằng tiếng Anh.')),
      lead.extras && el('p', {}, el('b', {}, `Cần thêm: ${lead.extras}`)),
      el('p', { className: 'kh-luc' }, `Hỏi lúc ${whenAsked(lead.created_at)}`, lead.commission && `, hoa hồng ${money(lead.commission)}`),
      !lead.erased && el('div', { className: 'nut-hang' },
        lead.lang === 'en' && getState().settings.whatsapp
          ? el('a', { className: 'zalo', href: whatsAppLink(lead.phone, toEnglishGuest(lead, getState().settings.siteName)), target: '_blank', rel: 'noopener noreferrer' }, 'Nhắn khách qua WhatsApp')
          : zaloButton('Nhắn khách', lead.phone, (lead.lang === 'en' ? toEnglishGuest : toGuest)(lead, getState().settings.siteName), 'zalo'),
        el('a', { className: 'phu', href: `tel:${lead.phone}` }, 'Gọi khách'),
        hostPhone && zaloButton('Hỏi chủ nhà', hostPhone, toHost(lead), 'phu')),
      el('details', {},
        el('summary', {}, 'Cập nhật, chốt khách'),
        lead.message && el('details', {}, el('summary', {}, 'Tin khách soạn'), el('p', { className: 'kh-tin' }, lead.message)),
        form,
        deleteButton('Xoá khách này', async () => keep(await api('DELETE', `khach-hoi/${lead.id}`)), 'Đã xoá.')));
  }

  function addForm() {
    const form = el('form', { className: 'kh-them', onsubmit: action(async (event) => {
      keep(await api('POST', 'khach-hoi', Object.fromEntries(new FormData(event.currentTarget))));
      adding = false;
      filter = 'can-lam';
    }, 'Đã ghi khách.') },
    el('div', { className: 'hang' },
      field('Số Zalo của khách', 'phone', '', { type: 'tel', required: true }),
      field('Tên khách', 'name', '', { maxLength: 80 }),
      field('Mã Home khách hỏi', 'code', '', { type: 'number', min: 1, inputMode: 'numeric', hint: 'Ví dụ Home 217 thì gõ 217. Không rõ thì bỏ trống.' })),
    el('div', { className: 'hang' },
      field('Ngày đến', 'arrive', '', { type: 'date' }), field('Ngày về', 'leave', '', { type: 'date' }),
      field('Số khách', 'guests', '', { type: 'number', min: 1, max: 100, inputMode: 'numeric' })),
    el('button', { className: 'nut' }, 'Ghi lại'));
    return form;
  }

  // Thông báo trên máy này. iPhone chỉ cho khi trang đã được thêm vào màn hình chính.
  function pushBox() {
    if (!push) {
      push = { note: '', on: false };
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        navigator.serviceWorker.getRegistration('/quan-tri').then((worker) => worker?.pushManager.getSubscription()).then((found) => {
          if (found) { push.on = true; draw(); }
        }).catch(() => {});
      } else push.missing = true;
    }
    if (push.missing) {
      return el('section', { className: 'kh-bao' }, el('p', {}, /iPhone|iPad/.test(navigator.userAgent)
        ? 'Muốn điện thoại báo khi có khách: bấm nút Chia sẻ của Safari, chọn "Thêm vào MH chính", rồi mở trang này từ biểu tượng mới.'
        : 'Trình duyệt này không nhận được thông báo. Hãy mở bằng Chrome trên điện thoại.'));
    }
    const turnOn = action(async () => {
      if (await Notification.requestPermission() !== 'granted') throw new Error('Máy đang chặn thông báo. Hãy cho phép thông báo của trang này trong cài đặt trình duyệt.');
      const { pushKey } = await api('GET', 'bao-tin');
      await navigator.serviceWorker.register('/bao-khach.js', { scope: '/quan-tri' });
      const worker = await navigator.serviceWorker.getRegistration('/quan-tri');
      while (!worker.active) await new Promise((resolve) => { setTimeout(resolve, 100); });
      const bytes = Uint8Array.from(atob(pushKey.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
      const { endpoint } = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }).catch(() => { throw new Error('Trình duyệt chưa bật được thông báo. Hãy thử lại hoặc dùng Chrome.'); });
      await api('POST', 'bao-tin', { endpoint });
      push.on = true;
    }, 'Đã bật. Có khách hỏi là máy này báo ngay.');
    return el('section', { className: 'kh-bao' },
      el('p', {}, push.on ? 'Máy này đang nhận thông báo khi có khách hỏi.' : 'Bật thông báo để điện thoại báo ngay khi có khách hỏi. Trả lời càng nhanh càng dễ chốt.'),
      push.on
        ? el('button', { type: 'button', className: 'phu', onclick: action(async () => {
          const { sent } = await api('POST', 'bao-tin/thu');
          if (!sent) throw new Error('Chưa gửi được. Hãy tải lại trang rồi bật thông báo lại.');
        }, 'Đã gửi thử. Thông báo sẽ hiện sau vài giây.') }, 'Gửi thử một thông báo')
        : el('button', { type: 'button', className: 'nut', onclick: turnOn }, 'Bật thông báo trên máy này'));
  }

  function numbers({ month, views, zalo, leads }) {
    const tile = (label, value, note) => el('div', {}, el('dt', {}, label), el('dd', {}, value), note && el('small', {}, note));
    return el('dl', { className: 'kh-so' },
      tile('Hoa hồng tháng này', money(month.commission), month.missing > 0 && `${month.missing} khách chốt chưa ghi hoa hồng`),
      tile('Khách chốt tháng này', String(month.closed), `trên ${month.leads} khách hỏi`),
      tile('Lượt xem chỗ ở, 30 ngày', views.toLocaleString('vi-VN')),
      tile('Bấm Zalo, 30 ngày', zalo.toLocaleString('vi-VN'), `${leads} khách để lại số`));
  }

  function topPlaces({ top, partners }) {
    return el('section', {},
      el('h2', {}, 'Nên gặp chủ nhà nào trước'),
      el('p', {}, `Xếp theo mức khách quan tâm trong 30 ngày. Bạn đã thoả thuận với ${partners} nhà. Chủ nhà đồng ý thì gõ số phần trăm: chỗ đó được xếp lên trước, trang của họ lên Google, và web tự tính hoa hồng.`),
      !top.length && el('p', {}, 'Chưa có lượt nào. Khi khách bắt đầu xem, danh sách sẽ hiện ở đây.'),
      el('ul', { className: 'kh-nha' }, top.map((place) => {
        const phone = firstPhone(place.hostPhone);
        return el('li', {},
          el('div', {}, el('b', {}, place.name), el('small', {}, `${place.area}. ${place.views} lượt xem, ${place.zalo} lượt bấm Zalo, ${place.leads} khách để lại số`),
            phone && el('a', { href: `tel:${phone}` }, `Gọi ${phone}`)),
          el('form', { onsubmit: action(async (event) => keep(await api('PUT', `hop-tac/${place.code}`, Object.fromEntries(new FormData(event.currentTarget)))), `Đã lưu ${place.name}.`) },
            el('label', {}, 'Hoa hồng %', el('input', { name: 'rate', type: 'text', inputMode: 'decimal', value: place.rate ?? '', size: 4, maxLength: 5, placeholder: 'chưa' })),
            el('button', {}, 'Lưu')));
      })));
  }

  return function leadsTab() {
    if (!data) {
      if (!failed) load();
      return [el('h1', {}, 'Khách hỏi'), el('p', { className: failed && 'loi' }, failed || 'Đang mở…')];
    }
    const open = ({ status }) => status === 'moi' || status === 'dang-hoi';
    const groups = { 'can-lam': ['Cần làm', open], 'da-chot': ['Đã chốt', ({ status }) => status === 'da-chot'], 'khong-chot': ['Không chốt', ({ status }) => status === 'khong-chot'] };
    const shown = data.leads.filter(groups[filter][1]);
    return [
      el('div', { className: 'dau-muc' }, el('h1', {}, 'Khách hỏi'),
        el('div', { className: 'nut-hang' },
          el('button', { type: 'button', className: 'phu', onclick: load }, 'Tải lại'),
          el('button', { type: 'button', className: 'phu', onclick: () => { adding = !adding; draw(); } }, adding ? 'Đóng' : 'Ghi khách nhắn ngoài web'))),
      adding && addForm(),
      numbers(data.report),
      pushBox(),
      el('div', { className: 'chon-nhanh', role: 'group', ariaLabel: 'Lọc khách' }, Object.entries(groups).map(([id, [label, fits]]) =>
        el('button', { type: 'button', 'aria-pressed': String(filter === id), onclick: () => { filter = id; draw(); } }, `${label} (${data.leads.filter(fits).length})`))),
      shown.length ? el('ul', { className: 'kh-ds' }, shown.map(leadCard)) : el('p', { className: 'kh-trong' }, filter === 'can-lam' ? 'Không còn khách nào chờ bạn.' : 'Chưa có khách nào.'),
      topPlaces(data.report),
    ];
  };
}
