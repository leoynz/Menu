self.addEventListener("push", (event) => {
  let datos = {
    title: "☕ Nuevo pedido",
    body: "Llegó un nuevo pedido en la cafetería",
    url: "./",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        datos = {
          title: parsed.title || datos.title,
          body: parsed.body || datos.body,
          url: parsed.url || datos.url,
        };
      }
    } catch (_) {
      const texto = event.data.text();
      if (texto) datos.body = texto;
    }
  }

  event.waitUntil(
    self.registration.showNotification(datos.title, {
      body: datos.body,
      icon: "https://cdn-icons-png.flaticon.com/512/924/924514.png",
      badge: "https://cdn-icons-png.flaticon.com/512/924/924514.png",
      tag: "nuevo-pedido-cafeteria",
      renotify: true,
      data: { url: datos.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = new URL(event.notification.data?.url || "./", self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && "focus" in client) {
          return client.focus();
        }
      }
      if ("openWindow" in clients) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
