const SUPABASE_URL = "https://fuzlifkrfgmiorboalaq.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0PqH9DAONSZr3G7f3zS41Q_MAivZ9BE";

// Pega aquí tu llave pública VAPID:
const VAPID_PUBLIC_KEY = "BMDGHcoqOdxLzo90fOlwIyRoi2Z886Cii9oYRJHyc14DEN2SwoGh6sb8O65Iy6EaZqbFCxsLkznQE2T9sJSVB7U";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let sonidoActivo = true;
let canalPedidos = null;

const fmtUSD = (n) => `$${Number(n).toFixed(2).replace(".", ",")}`;
const fmtBs = (n) =>
  `Bs. ${Number(n).toLocaleString("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function mostrarToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("oculto");
  setTimeout(() => el.classList.add("oculto"), 3200);
}

function sonarAlertaPedido() {
  if (!sonidoActivo) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
  } catch (_) {}
}

// ==========================================
// NOTIFICACIONES PUSH (WEB PUSH / PWA)
// ==========================================
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function actualizarEstadoBotonNotificaciones() {
  const btn = document.getElementById("btn-notificaciones");
  if (!btn) return;

  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    btn.textContent = "📲 No soportado";
    btn.disabled = true;
    return;
  }

  if (Notification.permission === "granted") {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    btn.textContent = sub ? "📲 Alertas: ON" : "📲 Activar alertas";
  } else if (Notification.permission === "denied") {
    btn.textContent = "📲 Bloqueadas";
  } else {
    btn.textContent = "📲 Activar alertas";
  }
}

async function guardarSuscripcionEnSupabase(subscription) {
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return;

  const subJson = subscription.toJSON();
  const { error } = await db.from("push_suscripciones").upsert(
    {
      user_id: user.id,
      endpoint: subJson.endpoint,
      p256dh: subJson.keys.p256dh,
      auth: subJson.keys.auth,
      actualizada_en: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    mostrarToast(`Error guardando suscripción: ${error.message}`);
  }
}

async function activarNotificacionesPush(pedirPermisoSiFalta = true) {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    if (pedirPermisoSiFalta) {
      mostrarToast("Este dispositivo no soporta notificaciones push");
    }
    return;
  }

  if (!VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.startsWith("PEGA_AQUI")) {
    if (pedirPermisoSiFalta) {
      mostrarToast("Falta configurar VAPID_PUBLIC_KEY");
    }
    return;
  }

  let permiso = Notification.permission;
  if (permiso === "default" && pedirPermisoSiFalta) {
    permiso = await Notification.requestPermission();
  }

  if (permiso !== "granted") {
    await actualizarEstadoBotonNotificaciones();
    if (pedirPermisoSiFalta) {
      mostrarToast("Permiso de notificaciones no concedido");
    }
    return;
  }

  const reg = await navigator.serviceWorker.register("./sw.js");
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }

  await guardarSuscripcionEnSupabase(sub);
  await actualizarEstadoBotonNotificaciones();
  if (pedirPermisoSiFalta) {
    mostrarToast("✅ Alertas push activadas en este teléfono");
  }
}

document
  .getElementById("btn-notificaciones")
  ?.addEventListener("click", () => activarNotificacionesPush(true));

// ==========================================
// PESTAÑAS Y SESIÓN
// ==========================================
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    document.querySelectorAll(".tab-content").forEach((sec) => sec.classList.add("oculto"));
    document.getElementById(`tab-${tab}`).classList.remove("oculto");

    if (tab === "pedidos") cargarPedidos();
    if (tab === "menu") cargarProductosAdmin();
    if (tab === "tasa") cargarTasaAdmin();
  });
});

document.getElementById("form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("login-error");
  errEl.classList.add("oculto");

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) {
    errEl.textContent = `Error al iniciar sesión: ${error.message}`;
    errEl.classList.remove("oculto");
  }
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  if (canalPedidos) {
    await db.removeChannel(canalPedidos);
    canalPedidos = null;
  }
  await db.auth.signOut();
});

document.getElementById("btn-sonido").addEventListener("click", (e) => {
  sonidoActivo = !sonidoActivo;
  e.target.textContent = sonidoActivo ? "🔔 Sonido: ON" : "🔕 Sonido: OFF";
});

// ==========================================
// GESTIÓN DE PEDIDOS
// ==========================================
async function cargarPedidos() {
  const cont = document.getElementById("lista-pedidos");
  const { data, error } = await db
    .from("pedidos")
    .select("*")
    .order("creado_en", { ascending: false })
    .limit(40);

  if (error) {
    cont.innerHTML = `<p class="estado">Error cargando pedidos: ${error.message}</p>`;
    return;
  }

  if (!data || !data.length) {
    cont.innerHTML = `<p class="estado">No hay pedidos todavía.</p>`;
    return;
  }

  cont.innerHTML = data
    .map((p) => {
      const itemsHtml = (Array.isArray(p.items) ? p.items : [])
        .map((it) => `<div>• <strong>${it.cantidad}x</strong> ${it.nombre} (${fmtUSD(it.subtotal_usd)})</div>`)
        .join("");

      const hora = new Date(p.creado_en).toLocaleTimeString("es-VE", {
        hour: "2-digit",
        minute: "2-digit",
      });

      const mesaEscapada = String(p.mesa || "").replace(/'/g, "\\'");

      return `
        <div class="pedido-card ${p.estado === "nuevo" ? "nuevo" : ""}">
          <div class="pedido-top">
            <span class="mesa-badge">🍽️ ${p.mesa} · ${hora}</span>
            <span class="estado-badge ${p.estado}">${p.estado}</span>
          </div>
          <div class="pedido-items">${itemsHtml}</div>
          <div class="pedido-totales">
            <span>${fmtUSD(p.total_usd)}</span>
            <span>${fmtBs(p.total_bs)} (Tasa: ${Number(p.tasa_aplicada).toFixed(2)})</span>
          </div>
          <div class="pedido-acciones">
            <button class="btn-estado ${p.estado === "nuevo" ? "activo" : ""}" onclick="cambiarEstadoPedido('${p.id}', 'nuevo')">Nuevo</button>
            <button class="btn-estado ${p.estado === "preparando" ? "activo" : ""}" onclick="cambiarEstadoPedido('${p.id}', 'preparando')">Preparando</button>
            <button class="btn-estado ${p.estado === "entregado" ? "activo" : ""}" onclick="cambiarEstadoPedido('${p.id}', 'entregado')">Entregado</button>
            <button type="button" class="btn-borrar-pedido" onclick="borrarPedido('${p.id}', '${mesaEscapada}')">🗑️ Borrar</button>
          </div>
        </div>
      `;
    })
    .join("");
}

window.cambiarEstadoPedido = async function (id, estado) {
  const { error } = await db.from("pedidos").update({ estado }).eq("id", id);
  if (error) {
    mostrarToast(`Error: ${error.message}`);
    return;
  }
  cargarPedidos();
};

window.borrarPedido = async function (id, mesa = "") {
  const confirmar = window.confirm(
    `¿Seguro que deseas borrar el pedido${mesa ? ` de ${mesa}` : ""}?`
  );
  if (!confirmar) return;

  const { error } = await db.from("pedidos").delete().eq("id", id);
  if (error) {
    mostrarToast(`Error al borrar: ${error.message}`);
    return;
  }

  mostrarToast("🗑️ Pedido eliminado");
  cargarPedidos();
};

async function borrarPedidosEntregados() {
  const confirmar = window.confirm(
    "¿Deseas borrar todos los pedidos marcados como 'entregado'?"
  );
  if (!confirmar) return;

  const { error } = await db.from("pedidos").delete().eq("estado", "entregado");
  if (error) {
    mostrarToast(`Error al borrar entregados: ${error.message}`);
    return;
  }

  mostrarToast("🗑️ Pedidos entregados eliminados");
  cargarPedidos();
}

document
  .getElementById("btn-borrar-entregados")
  ?.addEventListener("click", borrarPedidosEntregados);

// ==========================================
// PRODUCTOS Y TASA
// ==========================================
async function cargarProductosAdmin() {
  const cont = document.getElementById("lista-productos-admin");
  const { data, error } = await db
    .from("productos")
    .select("*")
    .order("categoria")
    .order("nombre");

  if (error) {
    cont.innerHTML = `<p class="estado">Error: ${error.message}</p>`;
    return;
  }

  cont.innerHTML = (data || [])
    .map(
      (prod) => `
      <div class="prod-admin-card">
        <div>
          <strong>${prod.nombre}</strong>
          <div class="subtexto" style="color: var(--muted)">${prod.categoria} · ${fmtUSD(prod.precio_usd)}</div>
        </div>
        <button
          class="btn-toggle ${prod.agotado ? "agotado" : "disponible"}"
          onclick="toggleAgotado('${prod.id}', ${!prod.agotado})"
        >
          ${prod.agotado ? "Agotado" : "Disponible"}
        </button>
      </div>
    `
    )
    .join("");
}

window.toggleAgotado = async function (id, nuevoAgotado) {
  const { error } = await db
    .from("productos")
    .update({ agotado: nuevoAgotado })
    .eq("id", id);

  if (error) {
    mostrarToast(`Error: ${error.message}`);
    return;
  }
  mostrarToast(nuevoAgotado ? "Marcado como agotado" : "Marcado como disponible");
  cargarProductosAdmin();
};

async function cargarTasaAdmin() {
  const { data, error } = await db
    .from("tasa_cambio")
    .select("tasa_bs_por_usd, actualizada_en")
    .eq("id", 1)
    .single();

  if (error || !data) {
    document.getElementById("tasa-actual-admin").textContent = "Error al leer tasa";
    return;
  }

  const fecha = new Date(data.actualizada_en).toLocaleString("es-VE");
  document.getElementById("tasa-actual-admin").textContent =
    `Vigente: ${fmtBs(data.tasa_bs_por_usd)} / $1 (Act: ${fecha})`;
  document.getElementById("input-tasa").value = Number(data.tasa_bs_por_usd);
}

document.getElementById("form-tasa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nuevaTasa = Number(document.getElementById("input-tasa").value);
  if (!nuevaTasa || nuevaTasa <= 0) return;

  const { error } = await db
    .from("tasa_cambio")
    .update({ tasa_bs_por_usd: nuevaTasa, actualizada_en: new Date().toISOString() })
    .eq("id", 1);

  if (error) {
    mostrarToast(`Error al actualizar tasa: ${error.message}`);
    return;
  }

  mostrarToast("✅ Tasa actualizada en el menú");
  cargarTasaAdmin();
});

// ==========================================
// SUSCRIPCIÓN EN TIEMPO REAL Y AUTH
// ==========================================
function suscribirPedidosNuevos() {
  if (canalPedidos) return;
  canalPedidos = db
    .channel("pedidos-receptor")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "pedidos" },
      (payload) => {
        sonarAlertaPedido();
        mostrarToast(`🔔 Nuevo pedido en ${payload.new.mesa}`);
        cargarPedidos();
      }
    )
    .subscribe();
}

db.auth.onAuthStateChange((_event, session) => {
  const loginSec = document.getElementById("vista-login");
  const panelSec = document.getElementById("vista-panel");

  if (session && session.user) {
    loginSec.classList.add("oculto");
    panelSec.classList.remove("oculto");
    document.getElementById("admin-correo").textContent = session.user.email;
    cargarPedidos();
    cargarTasaAdmin();
    suscribirPedidosNuevos();
    activarNotificacionesPush(false);
  } else {
    panelSec.classList.add("oculto");
    loginSec.classList.remove("oculto");
  }
});
