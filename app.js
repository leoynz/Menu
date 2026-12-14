const SUPABASE_URL = "https://fuzlifkrfgmiorboalaq.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0PqH9DAONSZr3G7f3zS41Q_MAivZ9BE";

if (!window.supabase) {
  document.getElementById("tasa-display").textContent = "Error: no cargó Supabase SDK";
  document.getElementById("menu-contenedor").innerHTML =
    "<p class='estado-carga'>No se pudo cargar la librería de Supabase. Revisa tu conexión.</p>";
  throw new Error("window.supabase no está disponible");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let tasaActual = 0;
let productos = [];
let carrito = {}; // { [id]: cantidad }
let categoriaFiltro = "Todos";

const fmtUSD = (n) => `$${Number(n).toFixed(2).replace(".", ",")}`;
const fmtBs = (n) =>
  `Bs. ${Number(n).toLocaleString("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function mostrarToast(mensaje) {
  const toast = document.getElementById("toast");
  toast.textContent = mensaje;
  toast.classList.remove("oculto");
  setTimeout(() => toast.classList.add("oculto"), 3500);
}

async function cargarDatosIniciales() {
  const tasaEl = document.getElementById("tasa-display");
  const menuEl = document.getElementById("menu-contenedor");

  try {
    const [resTasa, resProductos] = await Promise.all([
      db.from("tasa_cambio").select("tasa_bs_por_usd").eq("id", 1).single(),
      db.from("productos").select("*").order("categoria").order("nombre"),
    ]);

    if (resTasa.error) {
      console.error("Error tasa:", resTasa.error);
      tasaEl.textContent = `Error tasa: ${resTasa.error.message}`;
    } else if (resTasa.data) {
      tasaActual = Number(resTasa.data.tasa_bs_por_usd);
      tasaEl.textContent = `Tasa: ${fmtBs(tasaActual)} / $1`;
    }

    if (resProductos.error) {
      console.error("Error productos:", resProductos.error);
      menuEl.innerHTML = `<p class="estado-carga">Error al cargar menú: ${resProductos.error.message}</p>`;
      return;
    }

    productos = resProductos.data || [];
    if (productos.length === 0) {
      menuEl.innerHTML = `<p class="estado-carga">No hay productos registrados todavía.</p>`;
      return;
    }

    renderizarMenu();
  } catch (err) {
    console.error("Error inesperado:", err);
    tasaEl.textContent = "Sin conexión con Supabase";
    menuEl.innerHTML = `<p class="estado-carga">Error de red al consultar Supabase.</p>`;
  }
}

function renderizarMenu() {
  const contenedor = document.getElementById("menu-contenedor");
  contenedor.innerHTML = "";

  const categorias =
    categoriaFiltro === "Todos" ? ["Bebidas", "Postres"] : [categoriaFiltro];

  categorias.forEach((cat) => {
    const itemsCat = productos.filter((p) => p.categoria === cat);
    if (!itemsCat.length) return;

    const titulo = document.createElement("h2");
    titulo.className = "categoria-titulo";
    titulo.textContent = cat;
    contenedor.appendChild(titulo);

    const lista = document.createElement("div");
    lista.className = "menu-lista";

    itemsCat.forEach((prod) => {
      const qty = carrito[prod.id] || 0;
      const precioBs = prod.precio_usd * tasaActual;

      const card = document.createElement("div");
      card.className = `producto-card ${prod.agotado ? "agotado" : ""}`;

      card.innerHTML = `
        <div class="prod-info">
          <h3>${prod.nombre}</h3>
          <div class="precios">
            <span class="precio-usd">${fmtUSD(prod.precio_usd)}</span>
            <span class="precio-bs">· ${fmtBs(precioBs)}</span>
          </div>
          ${prod.agotado ? `<span class="badge-agotado">Agotado</span>` : ""}
        </div>
        <div class="controles-cantidad">
          ${
            prod.agotado
              ? `<button class="btn-qty" disabled>-</button>`
              : `
                ${qty > 0 ? `<button class="btn-qty" onclick="cambiarCantidad('${prod.id}', -1)">−</button>` : ""}
                ${qty > 0 ? `<span class="qty-valor">${qty}</span>` : ""}
                <button class="btn-qty add" onclick="cambiarCantidad('${prod.id}', 1)">+</button>
              `
          }
        </div>
      `;
      lista.appendChild(card);
    });

    contenedor.appendChild(lista);
  });

  actualizarBarraCarrito();
}

window.cambiarCantidad = function (id, delta) {
  const prod = productos.find((p) => p.id === id);
  if (!prod || prod.agotado) return;

  const nueva = (carrito[id] || 0) + delta;
  if (nueva <= 0) {
    delete carrito[id];
  } else {
    carrito[id] = nueva;
  }
  renderizarMenu();
};

function calcularTotales() {
  let totalUsd = 0;
  let totalItems = 0;
  const detalle = [];

  for (const [id, qty] of Object.entries(carrito)) {
    const prod = productos.find((p) => p.id === id);
    if (!prod || prod.agotado) continue;
    const subtotalUsd = prod.precio_usd * qty;
    totalUsd += subtotalUsd;
    totalItems += qty;
    detalle.push({
      id: prod.id,
      nombre: prod.nombre,
      cantidad: qty,
      precio_usd: prod.precio_usd,
      subtotal_usd: Number(subtotalUsd.toFixed(2)),
    });
  }

  const totalBs = totalUsd * tasaActual;
  return { totalUsd, totalBs, totalItems, detalle };
}

function actualizarBarraCarrito() {
  const barra = document.getElementById("barra-carrito");
  const { totalUsd, totalBs, totalItems } = calcularTotales();

  if (totalItems === 0) {
    barra.classList.add("oculto");
    return;
  }

  barra.classList.remove("oculto");
  document.getElementById("carrito-cantidad").textContent =
    `${totalItems} ${totalItems === 1 ? "producto" : "productos"}`;
  document.getElementById("carrito-total").textContent =
    `${fmtUSD(totalUsd)} · ${fmtBs(totalBs)}`;
}

// Filtros de categoría
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    categoriaFiltro = btn.dataset.categoria;
    renderizarMenu();
  });
});

// Modal de pedido
document.getElementById("btn-abrir-modal").addEventListener("click", () => {
  const { totalUsd, totalBs, detalle } = calcularTotales();
  const lista = document.getElementById("lista-carrito");
  lista.innerHTML = detalle
    .map(
      (item) => `
      <div class="item-carrito">
        <span>${item.cantidad}x ${item.nombre}</span>
        <strong>${fmtUSD(item.subtotal_usd)}</strong>
      </div>`
    )
    .join("");

  document.getElementById("modal-total-usd").textContent = fmtUSD(totalUsd);
  document.getElementById("modal-total-bs").textContent = fmtBs(totalBs);
  document.getElementById("modal-pedido").classList.remove("oculto");
});

document.getElementById("btn-cerrar-modal").addEventListener("click", () => {
  document.getElementById("modal-pedido").classList.add("oculto");
});

// Envío del pedido a Supabase + llamada a Edge Function FCM
document.getElementById("form-pedido").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("btn-enviar-pedido");
  btn.disabled = true;
  btn.textContent = "Enviando...";

  const mesa = document.getElementById("numero-mesa").value.trim();
  const { totalUsd, totalBs, detalle } = calcularTotales();

  const payloadPedido = {
    mesa,
    tasa_aplicada: tasaActual,
    total_usd: Number(totalUsd.toFixed(2)),
    total_bs: Number(totalBs.toFixed(2)),
    items: detalle,
  };

  const { data: pedidoCreado, error } = await db
    .from("pedidos")
    .insert([payloadPedido])
    .select()
    .single();

  if (error) {
    mostrarToast(`Error al enviar: ${error.message}`);
    btn.disabled = false;
    btn.textContent = "Enviar Pedido";
    return;
  }

  db.functions.invoke("notificar-pedido", {
    body: { pedido: pedidoCreado },
  }).catch(() => {});
  
  localStorage.setItem(STORAGE_PEDIDO_KEY, pedidoCreado.id);
  pintarSeguimiento(pedidoCreado);
  escucharEstadoPedido(pedidoCreado.id);
  
  carrito = {};
  renderizarMenu();
  document.getElementById("form-pedido").reset();
  document.getElementById("modal-pedido").classList.add("oculto");
  btn.disabled = false;
  btn.textContent = "Enviar Pedido";
  mostrarToast(`✅ ¡Pedido enviado para ${mesa}!`);
});

const STORAGE_PEDIDO_KEY = "cafeteria_ultimo_pedido_id";
let canalSeguimiento = null;

function etiquetaEstadoCliente(estado) {
  if (estado === "preparando") return "Preparando";
  if (estado === "entregado") return "Entregado";
  return "Recibido";
}
let pedidoActualId = null;
function pintarSeguimiento(pedido) {
  const box = document.getElementById("seguimiento-pedido");
  if (!box || !pedido) return;

  box.classList.remove("oculto");
  document.getElementById("seguimiento-mesa").textContent = pedido.mesa;

  const badge = document.getElementById("seguimiento-estado");
  badge.textContent = etiquetaEstadoCliente(pedido.estado);
  badge.className = `estado-pedido ${pedido.estado}`;

  const resumenItems = (Array.isArray(pedido.items) ? pedido.items : [])
    .map((i) => `${i.cantidad}x ${i.nombre}`)
    .join(", ");

  document.getElementById("seguimiento-detalle").textContent =
    `${resumenItems} · ${fmtUSD(pedido.total_usd)} (${fmtBs(pedido.total_bs)})`;


     const box = document.getElementById("seguimiento-pedido");
  if (!box || !pedido) return;

  pedidoActualId = pedido.id;
  box.classList.remove("oculto");
  document.getElementById("seguimiento-mesa").textContent = pedido.mesa;

  const badge = document.getElementById("seguimiento-estado");
  badge.textContent = etiquetaEstadoCliente(pedido.estado);
  badge.className = `estado-pedido ${pedido.estado}`;

  const resumenItems = (Array.isArray(pedido.items) ? pedido.items : [])
    .map((i) => `${i.cantidad}x ${i.nombre}`)
    .join(", ");

  document.getElementById("seguimiento-detalle").textContent =
    `${resumenItems} · ${fmtUSD(pedido.total_usd)} (${fmtBs(pedido.total_bs)})`;
}

async function actualizarEstadoPedidoCliente() {
  const id = pedidoActualId || localStorage.getItem(STORAGE_PEDIDO_KEY);
  if (!id) {
    mostrarToast("No tienes un pedido activo para actualizar");
    return;
  }

  const btn = document.getElementById("btn-actualizar-pedido");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Actualizando...";
  }

  try {
    const { data: pedidoActual, error: errLeer } = await db
      .from("pedidos")
      .select("*")
      .eq("id", id)
      .single();

    if (errLeer || !pedidoActual) {
      mostrarToast("No se encontró el pedido");
      return;
    }

    let pedidoFinal = pedidoActual;

    if (pedidoActual.estado === "nuevo") {
      const { data: actualizado, error: errUpdate } = await db
        .from("pedidos")
        .update({ estado: "preparando" })
        .eq("id", id)
        .eq("estado", "nuevo")
        .select()
        .single();

      if (errUpdate) {
        mostrarToast(`No se pudo actualizar: ${errUpdate.message}`);
        return;
      }

      if (actualizado) {
        pedidoFinal = actualizado;
        mostrarToast("Pedido actualizado a Preparando");
      }
    } else {
      mostrarToast(`Estado actual: ${etiquetaEstadoCliente(pedidoFinal.estado)}`);
    }

    pintarSeguimiento(pedidoFinal);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🔄 Actualizar pedido";
    }
  }
}

document
  .getElementById("btn-actualizar-pedido")
  ?.addEventListener("click", actualizarEstadoPedidoCliente);
}

async function escucharEstadoPedido(pedidoId) {
  if (canalSeguimiento) {
    await db.removeChannel(canalSeguimiento);
    canalSeguimiento = null;
  }

  canalSeguimiento = db
    .channel(`pedido-${pedidoId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "pedidos",
        filter: `id=eq.${pedidoId}`,
      },
      (payload) => {
        pintarSeguimiento(payload.new);
        mostrarToast(`Estado del pedido: ${etiquetaEstadoCliente(payload.new.estado)}`);
      }
    )
    .subscribe();
}

async function cargarPedidoGuardado() {
  const pedidoId = localStorage.getItem(STORAGE_PEDIDO_KEY);
  if (!pedidoId) return;

  const { data, error } = await db
    .from("pedidos")
    .select("*")
    .eq("id", pedidoId)
    .single();

  if (!error && data) {
    pintarSeguimiento(data);
    escucharEstadoPedido(data.id);
  }
}


// Escucha en tiempo real de cambios de productos o tasa
db.channel("cambios-menu")
  .on("postgres_changes", { event: "*", schema: "public", table: "productos" }, () => {
    cargarDatosIniciales();
  })
  .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tasa_cambio" }, () => {
    cargarDatosIniciales();
  })
  .subscribe();

cargarDatosIniciales();
cargarPedidoGuardado()
