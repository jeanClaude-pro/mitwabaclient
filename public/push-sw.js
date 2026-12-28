/* Imported by the generated service worker. The payload carries data only; text is composed here in French and English. */
const TEXT = {
  fr: { LOW_STOCK: (d) => `Stock faible : ${d.productName} (${d.stock})`, OUT_OF_STOCK: (d) => `Rupture de stock : ${d.productName}`, SUBMISSION_PENDING: (d) => `Opération à confirmer : ${d.label}`, CORRECTION_PENDING: (d) => `Correction à valider : ${d.label}`, STOCKTAKING_PENDING: (d) => `Inventaire à valider : ${d.label}`, USER_PENDING: (d) => `Compte à valider : ${d.label}`, INTEGRITY: () => 'Anomalie détectée dans le stock' },
  en: { LOW_STOCK: (d) => `Low stock: ${d.productName} (${d.stock})`, OUT_OF_STOCK: (d) => `Out of stock: ${d.productName}`, SUBMISSION_PENDING: (d) => `Operation to confirm: ${d.label}`, CORRECTION_PENDING: (d) => `Correction to approve: ${d.label}`, STOCKTAKING_PENDING: (d) => `Stocktaking to approve: ${d.label}`, USER_PENDING: (d) => `Account to approve: ${d.label}`, INTEGRITY: () => 'Stock integrity problem detected' },
};
self.addEventListener('push', (event) => {
  let p; try { p = event.data.json(); } catch { return; }
  const lang = (self.navigator.language || 'fr').startsWith('en') ? 'en' : 'fr';
  const body = TEXT[lang][p.type]?.(p.data || {});
  if (body) event.waitUntil(self.registration.showNotification('MITWABA', { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: `${p.type}-${p.data?.sku || p.data?.label || ''}` }));
});
self.addEventListener('notificationclick', (event) => { event.notification.close(); event.waitUntil(self.clients.openWindow('/notifications')); });
