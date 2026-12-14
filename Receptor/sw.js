self.addEventListener("push", (event) => {
  let datos = {
    title: "☕ Nuevo pedido",
    body: "Llegó un nuevo pedido en la cafetería",
    url: "./",
  };

  if (event.data) {
    try {
      const json = event.data.json();
      datos = { ...datos, ...json };
    } catch (_) {
      datos.body = event.data.text() || datos.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(datos.title, {
      body: datos.body,
      icon: "https://cdn-icons-png.flaticon.com/512/924/924514.png",
      badge: "https://cdn-icons-png.flaticon.com/512/924/924514.png",
      tag: "nuevo-pedido-cafeteria",
      renotify: true,
      data: { url: datos.url || "./" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "./";

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
      })
  );
});
