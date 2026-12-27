// Chạy nền trên máy của chủ web: hiện thông báo khi có khách hỏi phòng. Tin báo không mang thông tin của khách.
const PAGE = '/quan-tri#khach';

self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('Có khách hỏi phòng', {
    body: 'Bấm để xem và nhắn lại cho khách.', icon: '/logo-512.png', tag: 'khach-hoi', renotify: true,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(PAGE));
});
