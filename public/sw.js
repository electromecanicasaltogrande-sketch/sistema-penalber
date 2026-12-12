// Service worker mínimo: hace que el sistema se pueda instalar como app.
// No guarda nada en caché: siempre se usa la versión publicada.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
