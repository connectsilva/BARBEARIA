// Ao publicar arquivos novos, aumente o número da versão. Os dados (IndexedDB) não são afetados.
const CACHE = 'barber-pro-v1';
const ARQUIVOS = ["./", "index.html", "manifest.webmanifest", "assets/icons/icon-192.png", "assets/icons/icon-512.png", "css/responsive.css", "css/style.css", "js/app.js", "js/appointments.js", "js/attendance.js", "js/backup.js", "js/cash.js", "js/clients.js", "js/dashboard.js", "js/database.js", "js/debts.js", "js/finance.js", "js/goals.js", "js/inventory.js", "js/loyalty.js", "js/pwa.js", "js/qrcode.js", "js/reports.js", "js/security.js", "js/services.js", "js/settings.js", "vendor/chart.umd.js", "vendor/jsQR.js", "vendor/jspdf.plugin.autotable.min.js", "vendor/jspdf.umd.min.js", "vendor/qrcode.js", "vendor/xlsx.full.min.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(n => Promise.all(n.filter(x => x.startsWith('barber-pro-') && x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
