const SUPABASE_URL = "https://gzsggvrjwdfpraupcnvd.supabase.co";
const SUPABASE_KEY = "sb_publishable_6I3CVSV0ewkFm43IZc4qEg_NZMPH5me";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const formatoCOP = (valor) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(valor || 0);

const formatoFecha = (iso) =>
  new Date(iso).toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function diasParaDia(diaObjetivo) {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth();
  let fecha = new Date(anio, mes, diaObjetivo);
  if (fecha < new Date(anio, mes, hoy.getDate())) {
    fecha = new Date(anio, mes + 1, diaObjetivo);
  }
  const diff = fecha - new Date(anio, mes, hoy.getDate());
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

let estado = { pagos: [], tarjetas: [], deudas: [], compras: [], historial: [] };

const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const authError = document.getElementById("auth-error");

// Pestañas
const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".panel");
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.remove("active"));
    panels.forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.tab).classList.add("active");
  });
});

// Cargar todas las tablas
async function cargarDatos() {
  const [resPagos, resTarjetas, resDeudas, resCompras, resHistorial] = await Promise.all([
    sb.from("pagos_fijos").select("*").order("dia_vencimiento", { ascending: true }),
    sb.from("tarjetas").select("*").order("dia_corte", { ascending: true }),
    sb.from("deudas").select("*").order("dia_pago", { ascending: true }),
    sb.from("compras_tarjeta").select("*").order("fecha", { ascending: false }).limit(50),
    sb.from("historial_pagos").select("*").order("fecha_pago", { ascending: false }).limit(50),
  ]);

  estado.pagos = resPagos.data || [];
  estado.tarjetas = resTarjetas.data || [];
  estado.deudas = resDeudas.data || [];
  estado.compras = resCompras.data || [];
  estado.historial = resHistorial.data || [];
  render();
}

function renderAlertas() {
  const alertas = [];
  estado.pagos
    .filter((p) => !p.pagado)
    .forEach((p) => {
      const d = diasParaDia(p.dia_vencimiento);
      if (d <= 3) {
        alertas.push({
          urgente: d <= 1,
          texto: `Pago fijo "${p.nombre}" (${formatoCOP(p.monto_cop)}) vence ${d === 0 ? "HOY" : `en ${d} día(s)`}.`,
        });
      }
    });

  estado.tarjetas.forEach((t) => {
    const dc = diasParaDia(t.dia_corte);
    const dp = diasParaDia(t.dia_pago);
    if (dc <= 3) alertas.push({ urgente: false, texto: `Corte de tarjeta "${t.nombre}" ${dc === 0 ? "HOY" : `en ${dc} día(s)`}.` });
    if (dp <= 3) alertas.push({ urgente: dp <= 1, texto: `Fecha límite de pago de "${t.nombre}" ${dp === 0 ? "HOY" : `en ${dp} día(s)`}.` });
  });

  estado.deudas.forEach((d) => {
    const dias = diasParaDia(d.dia_pago);
    if (dias <= 3) {
      alertas.push({
        urgente: dias <= 1,
        texto: `Cuota/pago de deuda "${d.acreedor}" vence ${dias === 0 ? "HOY" : `en ${dias} día(s)`}.`,
      });
    }
  });

  const cont = document.getElementById("alertas-container");
  cont.innerHTML = alertas
    .map((a) => `<div class="alert ${a.urgente ? "urgente" : ""}">${a.urgente ? "⚠️" : "🔔"} ${a.texto}</div>`)
    .join("");
}

function render() {
  renderAlertas();

  // Pagos fijos
  document.getElementById("lista-pagos").innerHTML = estado.pagos.length
    ? estado.pagos
        .map(
          (p) => `
      <li class="row">
        <div>
          <strong>${p.nombre}</strong>
          <span class="meta">Día ${p.dia_vencimiento} · ${p.pagado ? "Pagado" : `Faltan ${diasParaDia(p.dia_vencimiento)} días`}</span>
        </div>
        <div class="actions">
          <span class="amount ${p.pagado ? "ok" : ""}">${formatoCOP(p.monto_cop)}</span>
          <button class="btn-small ${p.pagado ? "ok" : ""}" onclick="togglePago(${p.id}, ${!p.pagado})">
            ${p.pagado ? "✓ Pagado" : "Marcar pagado"}
          </button>
          <button class="btn-small danger" onclick="eliminarItem('pagos_fijos', ${p.id})">Eliminar</button>
        </div>
      </li>`
        )
        .join("")
    : `<li class="empty">No tienes pagos fijos registrados.</li>`;

  // Tarjetas + select para compras
  document.getElementById("lista-tarjetas").innerHTML = estado.tarjetas.length
    ? estado.tarjetas
        .map((t) => {
          const totalCompras = estado.compras
            .filter((c) => c.tarjeta_id === t.id)
            .reduce((s, c) => s + Number(c.monto_cop), 0);
          return `
      <li class="row">
        <div>
          <strong>${t.nombre}</strong>
          <span class="meta">Corte: día ${t.dia_corte} (en ${diasParaDia(t.dia_corte)} d) · Pago: día ${t.dia_pago} (en ${diasParaDia(t.dia_pago)} d)</span>
        </div>
        <div class="actions">
          <span class="amount">${formatoCOP(Number(t.saldo_cop) + totalCompras)}</span>
          <button class="btn-small danger" onclick="eliminarItem('tarjetas', ${t.id})">Eliminar</button>
        </div>
      </li>`;
        })
        .join("")
    : `<li class="empty">No tienes tarjetas registradas.</li>`;

  document.getElementById("compra-tarjeta").innerHTML = estado.tarjetas.length
    ? estado.tarjetas.map((t) => `<option value="${t.id}">${t.nombre}</option>`).join("")
    : `<option value="">Crea una tarjeta primero</option>`;

  // Historial de compras con tarjeta
  document.getElementById("lista-compras").innerHTML = estado.compras.length
    ? estado.compras
        .map((c) => {
          const tarjeta = estado.tarjetas.find((t) => t.id === c.tarjeta_id);
          return `
      <li class="row">
        <div>
          <strong>${c.descripcion}</strong>
          <span class="meta">${tarjeta ? tarjeta.nombre : "Tarjeta"} · ${formatoFecha(c.fecha)} · ${c.cuotas} cuota(s)</span>
        </div>
        <div class="actions">
          <span class="amount">${formatoCOP(c.monto_cop)}</span>
          <button class="btn-small danger" onclick="eliminarItem('compras_tarjeta', ${c.id})">Eliminar</button>
        </div>
      </li>`;
        })
        .join("")
    : `<li class="empty">Aún no has registrado compras con tarjeta.</li>`;

  // Deudas
    document.getElementById("lista-deudas").innerHTML = estado.deudas.length
    ? estado.deudas
        .map((d) => {
          const total = Math.max(1, Number(d.monto_total_cop || d.saldo_cop || 1));
          const saldo = Math.max(0, Number(d.saldo_cop));
          const pagado = Math.max(0, total - saldo);
          const pct = Math.min(100, Math.round((pagado / total) * 100));
          const saldada = saldo === 0;
          const detalleCuotas = d.es_cuotas
            ? `A cuotas · Cuota ${formatoCOP(d.valor_cuota_cop)} día ${d.dia_pago}${
                d.cuotas_totales ? ` (${d.cuotas_pagadas || 0}/${d.cuotas_totales})` : ""
              }`
            : `Pago único / libre · Día ${d.dia_pago}`;

          return `
      <li class="row row-stack">
        <div class="row-top">
          <div>
            <strong>${d.acreedor}</strong>
            <span class="meta">${d.tipo} · ${detalleCuotas} · Total: ${formatoCOP(total)}</span>
          </div>
          <div class="actions">
            <span class="amount ${saldada ? "ok" : "warn"}">${
              saldada ? "Saldada ($ 0)" : `Restan ${formatoCOP(saldo)}`
            }</span>
            ${
              !saldada && d.es_cuotas && d.valor_cuota_cop > 0
                ? `<button class="btn-small ok" onclick="abonarDeuda(${d.id}, ${d.valor_cuota_cop})">Pagar cuota</button>`
                : ""
            }
            ${
              !saldada
                ? `<button class="btn-small" onclick="abonarDeuda(${d.id}, null)">Abonar</button>`
                : ""
            }
            <button class="btn-small danger" onclick="eliminarItem('deudas', ${d.id})">Eliminar</button>
          </div>
        </div>
        <div class="progress-wrap" aria-label="Progreso de pago">
          <div class="progress-bar" style="width: ${pct}%;"></div>
        </div>
      </li>`;
        })
        .join("")
    : `<li class="empty">¡No tienes deudas registradas!</li>`;



  // Historial de pagos realizados
  document.getElementById("lista-historial").innerHTML = estado.historial.length
    ? estado.historial
        .map(
          (h) => `
      <li class="row">
        <div>
          <strong>${h.concepto}</strong>
          <span class="meta">${h.categoria} · ${formatoFecha(h.fecha_pago)}</span>
        </div>
        <div class="actions">
          <span class="amount ok">${formatoCOP(h.monto_cop)}</span>
          <button class="btn-small danger" onclick="eliminarItem('historial_pagos', ${h.id})">Eliminar</button>
        </div>
      </li>`
        )
        .join("")
    : `<li class="empty">Cuando marques un pago como pagado aparecerá aquí.</li>`;

  // KPIs Resumen
  const totalPagosPendientes = estado.pagos
    .filter((p) => !p.pagado)
    .reduce((sum, p) => sum + Number(p.monto_cop), 0);
  const totalDeudas = estado.deudas.reduce((sum, d) => sum + Number(d.saldo_cop), 0);

  document.getElementById("kpi-pagos").textContent = formatoCOP(totalPagosPendientes);
  document.getElementById("kpi-pagos-hint").textContent = `${estado.pagos.filter((p) => !p.pagado).length} pendientes este mes`;
  document.getElementById("kpi-deudas").textContent = formatoCOP(totalDeudas);

  if (estado.tarjetas.length > 0) {
    const proxima = [...estado.tarjetas].sort((a, b) => diasParaDia(a.dia_corte) - diasParaDia(b.dia_corte))[0];
    document.getElementById("kpi-corte").textContent = `Día ${proxima.dia_corte}`;
    document.getElementById("kpi-corte-hint").textContent = `${proxima.nombre} · Faltan ${diasParaDia(proxima.dia_corte)} días`;
  } else {
    document.getElementById("kpi-corte").textContent = "Sin tarjetas";
    document.getElementById("kpi-corte-hint").textContent = "Agrega una en Tarjetas";
  }

  // Próximos vencimientos
  const proximos = [
    ...estado.pagos.filter((p) => !p.pagado).map((p) => ({ nombre: p.nombre, tipo: "Pago fijo", dia: p.dia_vencimiento, monto: p.monto_cop })),
    ...estado.deudas.map((d) => ({ nombre: d.acreedor, tipo: d.tipo, dia: d.dia_pago, monto: d.saldo_cop })),
  ]
    .sort((a, b) => diasParaDia(a.dia) - diasParaDia(b.dia))
    .slice(0, 5);

  document.getElementById("lista-proximos").innerHTML = proximos.length
    ? proximos
        .map(
          (item) => `
      <li class="row">
        <div>
          <strong>${item.nombre}</strong>
          <span class="meta">${item.tipo} · Día ${item.dia} (en ${diasParaDia(item.dia)} días)</span>
        </div>
        <span class="amount">${formatoCOP(item.monto)}</span>
      </li>`
        )
        .join("")
    : `<li class="empty">Todo al día por este mes.</li>`;
}

// Acciones
window.togglePago = async (id, nuevoEstado) => {
  await sb.from("pagos_fijos").update({ pagado: nuevoEstado }).eq("id", id);
  if (nuevoEstado) {
    const pago = estado.pagos.find((p) => p.id === id);
    if (pago) {
      await sb.from("historial_pagos").insert({
        concepto: pago.nombre,
        categoria: "Pago fijo",
        monto_cop: pago.monto_cop,
      });
    }
  }
  cargarDatos();
};

window.eliminarItem = async (tabla, id) => {
  await sb.from(tabla).delete().eq("id", id);
  cargarDatos();
};

// Formularios
document.getElementById("form-pago").addEventListener("submit", async (e) => {
  e.preventDefault();
  await sb.from("pagos_fijos").insert({
    nombre: document.getElementById("pago-nombre").value.trim(),
    monto_cop: Number(document.getElementById("pago-monto").value),
    dia_vencimiento: Number(document.getElementById("pago-dia").value),
    pagado: false,
  });
  e.target.reset();
  cargarDatos();
});

document.getElementById("form-tarjeta").addEventListener("submit", async (e) => {
  e.preventDefault();
  await sb.from("tarjetas").insert({
    nombre: document.getElementById("tarjeta-nombre").value.trim(),
    saldo_cop: Number(document.getElementById("tarjeta-saldo").value),
    dia_corte: Number(document.getElementById("tarjeta-corte").value),
    dia_pago: Number(document.getElementById("tarjeta-pago").value),
  });
  e.target.reset();
  cargarDatos();
});

document.getElementById("form-compra").addEventListener("submit", async (e) => {
  e.preventDefault();
  const tarjetaId = Number(document.getElementById("compra-tarjeta").value);
  if (!tarjetaId) return;
  await sb.from("compras_tarjeta").insert({
    tarjeta_id: tarjetaId,
    descripcion: document.getElementById("compra-desc").value.trim(),
    monto_cop: Number(document.getElementById("compra-monto").value),
    cuotas: Number(document.getElementById("compra-cuotas").value),
  });
  e.target.reset();
  cargarDatos();
});

document.getElementById("form-deuda").addEventListener("submit", async (e) => {
  e.preventDefault();
  await sb.from("deudas").insert({
    acreedor: document.getElementById("deuda-acreedor").value.trim(),
    tipo: document.getElementById("deuda-tipo").value,
    saldo_cop: Number(document.getElementById("deuda-monto").value),
    dia_pago: Number(document.getElementById("deuda-dia").value),
  });
  e.target.reset();
  cargarDatos();
});

// Login / Logout
document.getElementById("form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.textContent = "";
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    authError.textContent = "Correo o contraseña incorrectos.";
  } else {
    verificarSesion();
  }
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  await sb.auth.signOut();
  verificarSesion();
});

async function verificarSesion() {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    authView.style.display = "none";
    appView.style.display = "block";
    cargarDatos();
  } else {
    authView.style.display = "block";
    appView.style.display = "none";
  }
}

verificarSesion();
const checkCuotas = document.getElementById("deuda-es-cuotas");
const camposCuotas = document.getElementById("campos-cuotas");
checkCuotas.addEventListener("change", () => {
  camposCuotas.style.display = checkCuotas.checked ? "grid" : "none";
});
window.abonarDeuda = async (id, montoFijo = null) => {
  const deuda = estado.deudas.find((d) => d.id === id);
  if (!deuda || Number(deuda.saldo_cop) <= 0) return;

  let abono = montoFijo;
  if (abono === null) {
    const entrada = prompt(
      `Abono a ${deuda.acreedor} (Saldo actual: ${formatoCOP(deuda.saldo_cop)}):`,
      deuda.valor_cuota_cop > 0 ? String(deuda.valor_cuota_cop) : ""
    );
    if (entrada === null) return;
    abono = Number(entrada);
  }

  if (!Number.isFinite(abono) || abono <= 0) {
    alert("Ingresa un monto válido mayor a 0.");
    return;
  }

  const abonoReal = Math.min(abono, Number(deuda.saldo_cop));
  const nuevoSaldo = Math.max(0, Number(deuda.saldo_cop) - abonoReal);
  const nuevasCuotas = deuda.es_cuotas ? Number(deuda.cuotas_pagadas || 0) + 1 : deuda.cuotas_pagadas;

  const { error } = await sb
    .from("deudas")
    .update({ saldo_cop: nuevoSaldo, cuotas_pagadas: nuevasCuotas })
    .eq("id", id);

  if (error) {
    alert(`Error al abonar: ${error.message}`);
    return;
  }

  await sb.from("historial_pagos").insert({
    concepto: deuda.es_cuotas
      ? `Cuota ${deuda.acreedor} (${nuevasCuotas}${deuda.cuotas_totales ? `/${deuda.cuotas_totales}` : ""})`
      : `Abono a ${deuda.acreedor}`,
    categoria: "Deuda",
    monto_cop: abonoReal,
  });

  cargarDatos();
};
