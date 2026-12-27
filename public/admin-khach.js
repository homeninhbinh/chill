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
    lead.guests && `${lead.guests} khách`, lead.rooms && `${lead.rooms} phòng`, lead.type, lead.hour && `tới lúc ${lead.hour}:00`,
  ].filter(Boolean).join(', ');
}

// Tin gửi khách và tin hỏi chủ nhà. Tin hỏi chủ nhà không có tên và số của khách.
const toGuest = (lead, siteName) => [
  `Chào ${lead.name || 'bạn'}, mình là ${siteName}.`,
  `Mình nhận được yêu cầu hỏi ${lead.place ? `phòng ở ${lead.place.name}` : 'phòng ở Ninh Bình'}${stayText(lead) && ` (${stayText(lead)})`}.`,
  lead.arrive ? 'Mình đang hỏi phòng trống và giá, có là báo bạn ngay nhé.' : 'Bạn đi ngày nào và mấy người để mình hỏi phòng trống nhé?',
].join('\n');
const toHost = (lead) => [
  `Chào anh/chị, em có ${lead.group ? 'đoàn khách' : 'khách'} muốn hỏi phòng.`,
  stayText(lead) && `Khách cần: ${stayText(lead)}.`,
  lead.extras && `Khách cần thêm: ${lead.extras.toLowerCase()}.`,
  'Bên mình còn phòng không, và giá bao nhiêu một đêm ạ?',
  (lead.group || lead.midweek) && `${[lead.group && 'Đoàn đông', lead.midweek && 'khách đi giữa tuần'].filter(Boolean).join(', ').replace(/^k/, 'K')}, bên mình để giá tốt được không ạ?`,
].filter(Boolean).join('\n');

// Tin gửi khách vài lựa chọn, mỗi chỗ một đường dẫn để khách tự xem ảnh và vị trí.
const toChoices = (lead, picks) => [
  `Chào ${lead.name || 'bạn'}, mình tìm được ${picks.length > 1 ? `${picks.length} chỗ` : 'một chỗ'} cho ${lead.group ? 'đoàn mình' : 'bạn'}${stayText(lead) && ` (${stayText(lead)})`}:`,
  ...picks.map(({ name, url, price }, i) => `\n${i + 1}. ${name}${price && `, ${price}`}\n${location.origin}${url}`),
  '\nBạn thích chỗ nào thì báo mình giữ phòng nhé.',
].join('\n');

const zaloLink = (phone) => `https://zalo.me/${phone.replace(/^\+/, '')}`;
// Chủ nhà có thể có nhiều số trong một ô, chỉ lấy số đầu.
const firstPhone = (text) => text.split(/[,;/]/)[0].replace(/[^\d+]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');

export function createLeadsTab({ el, api, action, field, deleteButton, draw, say, drawNotice, getState }) {
  let data = null;
  let filter = 'can-lam';
  let push = null;
  let adding = false;
  let failed = '';

  const keep = (result) => { data = { leads: result.leads, report: result.report, choices: result.choices }; };
  const load = async () => {
    try { keep(await api('GET', 'khach-hoi')); failed = ''; } catch (error) { failed = getState() ? error.message : ''; }
    draw();
  };

  // Mở Zalo và chép sẵn tin, vì Zalo không cho điền sẵn.
  const zaloButton = (label, phone, message, className) => el('a', {
    className, href: zaloLink(phone), target: '_blank', rel: 'noopener noreferrer',
    onclick: async () => { say(await copy(message) ? 'Đã chép tin. Vào ô chat Zalo rồi dán.' : 'Chưa chép được tin, bạn tự gõ giúp nhé.'); drawNotice(); },
  }, label);

  // Chọn tối đa ba chỗ đã hỏi được phòng, web ghép thành một tin.
  function choicesForm(lead) {
    const rows = [1, 2, 3].map((n) => el('div', { className: 'hang' },
      el('label', { className: 'o' }, el('span', {}, `Chỗ ${n}`),
        el('select', { name: 'url' }, el('option', { value: '' }, 'Chưa chọn'), data.choices.map(({ name, url }) => el('option', { value: url }, name)))),
      field('Giá báo khách', 'price', '', { maxLength: 100, placeholder: 'Ví dụ 600.000đ một phòng một đêm' })));
    return el('details', {}, el('summary', {}, 'Soạn tin gửi vài lựa chọn'),
      el('form', { onsubmit: async (event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const prices = values.getAll('price');
        const picks = values.getAll('url').map((url, i) => ({ url, price: prices[i].trim(), name: data.choices.find((one) => one.url === url)?.name })).filter(({ url }) => url);
        if (!picks.length) say('Bạn chọn ít nhất một chỗ nhé.', true);
        else {
          // Mở Zalo ngay trong lượt bấm, để trình duyệt không chặn.
          const copied = copy(toChoices(lead, picks));
          window.open(zaloLink(lead.phone), '_blank', 'noopener');
          say(await copied ? 'Đã chép tin. Vào ô chat Zalo rồi dán.' : 'Chưa chép được tin, bạn tự gõ giúp nhé.');
        }
        drawNotice();
      } }, rows, el('button', { className: 'nut' }, 'Chép tin và mở Zalo')));
  }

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
      (lead.group || lead.midweek) && el('p', { className: 'kh-loai' }, lead.group && el('span', {}, `Đoàn ${lead.guests} người`), lead.midweek && el('span', {}, 'Giữa tuần')),
      el('p', {}, lead.place ? el('a', { href: lead.place.url, target: '_blank' }, lead.place.name) : 'Nhờ tìm phòng giúp', lead.place && ` (${lead.place.home})`),
      stayText(lead) && el('p', {}, stayText(lead)),
      (lead.budget || lead.party) && el('p', {}, [lead.party && `Đoàn: ${lead.party.toLowerCase()}`, lead.budget && `Giá mong muốn mỗi phòng một đêm: ${lead.budget}`].filter(Boolean).join('. ')),
      lead.extras && el('p', {}, el('b', {}, `Cần thêm: ${lead.extras}`)),
      el('p', { className: 'kh-luc' }, `Hỏi lúc ${whenAsked(lead.created_at)}`, lead.commission && `, hoa hồng ${money(lead.commission)}`),
      !lead.erased && el('div', { className: 'nut-hang' },
        zaloButton('Nhắn khách', lead.phone, toGuest(lead, getState().settings.siteName), 'zalo'),
        el('a', { className: 'phu', href: `tel:${lead.phone}` }, 'Gọi khách'),
        hostPhone ? zaloButton('Hỏi chủ nhà', hostPhone, toHost(lead), 'phu') : el('button', { type: 'button', className: 'phu', onclick: async () => {
          say(await copy(toHost(lead)) ? 'Đã chép tin, không có tên và số của khách. Dán gửi từng chủ nhà nhé.' : 'Chưa chép được tin, bạn tự gõ giúp nhé.');
          drawNotice();
        } }, 'Chép tin hỏi chủ nhà')),
      !lead.erased && choicesForm(lead),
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
      field('Số khách', 'guests', '', { type: 'number', min: 1, max: 500, inputMode: 'numeric' }),
      field('Số phòng', 'rooms', '', { type: 'number', min: 1, max: 200, inputMode: 'numeric' })),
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
    // Đoàn mới hỏi thì đứng đầu, vì một đoàn bằng nhiều khách lẻ.
    const urgent = (lead) => Number(lead.group && lead.status === 'moi');
    const shown = data.leads.filter(groups[filter][1]).sort((a, b) => urgent(b) - urgent(a));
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
