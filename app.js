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

const escaparHTML = (texto) =>
  String(texto ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

function diasParaDia(diaObjetivo) {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth();
  const inicioHoy = new Date(anio, mes, hoy.getDate());
  let fecha = new Date(anio, mes, diaObjetivo);
  if (fecha < inicioHoy) {
    fecha = new Date(anio, mes + 1, diaObjetivo);
  }
  const diff = fecha - inicioHoy;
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

// Toggle campos de cuotas en deudas
const checkCuotas = document.getElementById("deuda-es-cuotas");
const camposCuotas = document.getElementById("campos-cuotas");
checkCuotas.addEventListener("change", () => {
  camposCuotas.style.display = checkCuotas.checked ? "grid" : "none";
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

  if (resPagos.error) console.error("Error pagos_fijos:", resPagos.error);
  if (resTarjetas.error) console.error("Error tarjetas:", resTarjetas.error);
  if (resDeudas.error) console.error("Error deudas:", resDeudas.error);
  if (resCompras.error) console.error("Error compras_tarjeta:", resCompras.error);
  if (resHistorial.error) console.error("Error historial_pagos:", resHistorial.error);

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
          texto: `Pago fijo "${escaparHTML(p.nombre)}" (${formatoCOP(p.monto_cop)}) vence${
            d === 0 ? "HOY" : `en ${d} día(s)`
          }.`,
        });
      }
    });

  estado.tarjetas.forEach((t) => {
    const dc = diasParaDia(t.dia_corte);
    const dp = diasParaDia(t.dia_pago);
    if (dc <= 3) {
      alertas.push({
        urgente: false,
        texto: `Corte de tarjeta "${escaparHTML(t.nombre)}" ${dc === 0 ? "HOY" : `en ${dc} día(s)`}.`,
      });
    }
    if (dp <= 3) {
      alertas.push({
        urgente: dp <= 1,
        texto: `Fecha límite de pago de "${escaparHTML(t.nombre)}" ${dp === 0 ? "HOY" : `en ${dp} día(s)`}.`,
      });
    }
  });

  estado.deudas.forEach((d) => {
    if (Number(d.saldo_cop) <= 0) return;
    const dias = diasParaDia(d.dia_pago);
    if (dias <= 3) {
      alertas.push({
        urgente: dias <= 1,
        texto: `Cuota/pago de deuda "${escaparHTML(d.acreedor)}" vence ${
          dias === 0 ? "HOY" : `en ${dias} día(s)`
        }.`,
      });
    }
  });

  const cont = document.getElementById("alertas-container");
  cont.innerHTML = alertas
    .map(
      (a) =>
        `<div class="alert ${a.urgente ? "urgente" : ""}">${a.urgente ? "⚠️" : "🔔"} ${a.texto}</div>`
    )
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
          <strong>${escaparHTML(p.nombre)}</strong>
          <span class="meta">Día ${p.dia_vencimiento} ·${
            p.pagado ? "Pagado" : `Faltan ${diasParaDia(p.dia_vencimiento)} días`
          }</span>
        </div>
        <div class="actions">
          <span class="amount ${p.pagado ? "ok" : ""}">${formatoCOP(p.monto_cop)}</span>
          <button class="btn-small ${p.pagado ? "ok" : ""}" onclick="togglePago(${p.id},${!p.pagado})">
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
          const base = Number(t.saldo_cop || 0);
          const totalCompras = estado.compras
            .filter((c) => c.tarjeta_id === t.id)
            .reduce((s, c) => s + Number(c.monto_cop), 0);
          const saldoTotal = base + totalCompras;
          return `
      <li class="row">
        <div>
          <strong>${escaparHTML(t.nombre)}</strong>
          <span class="meta">Corte: día ${t.dia_corte} (en${diasParaDia(t.dia_corte)} d) · Pago: día ${ t.dia_pago } (en${diasParaDia(t.dia_pago)} d) · Base: ${formatoCOP(base)} + Compras:${formatoCOP(
            totalCompras
          )}</span>
        </div>
        <div class="actions">
          <span class="amount">${formatoCOP(saldoTotal)}</span>
          <button class="btn-small" onclick="editarSaldoTarjeta(${t.id})">Editar saldo</button>
          <button class="btn-small danger" onclick="eliminarItem('tarjetas', ${t.id})">Eliminar</button>
        </div>
      </li>`;
        })
        .join("")
    : `<li class="empty">No tienes tarjetas registradas.</li>`;

  document.getElementById("compra-tarjeta").innerHTML = estado.tarjetas.length
    ? estado.tarjetas
        .map((t) => `<option value="${t.id}">${escaparHTML(t.nombre)}</option>`)
        .join("")
    : `<option value="">Crea una tarjeta primero</option>`;

  // Historial de compras con tarjeta
  document.getElementById("lista-compras").innerHTML = estado.compras.length
    ? estado.compras
        .map((c) => {
          const tarjeta = estado.tarjetas.find((t) => t.id === c.tarjeta_id);
          return `
      <li class="row">
        <div>
          <strong>${escaparHTML(c.descripcion)}</strong>
          <span class="meta">${tarjeta ? escaparHTML(tarjeta.nombre) : "Tarjeta"} · ${formatoFecha( c.fecha )} ·${c.cuotas} cuota(s)</span>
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
            ? `A cuotas · Cuota ${formatoCOP(d.valor_cuota_cop)} día ${d.dia_pago}${ d.cuotas_totales ? ` (${d.cuotas_pagadas \vert{}\vert{} 0}/${d.cuotas_totales})` : "" }` : `Pago único / libre · Día ${d.dia_pago}`;

          return `
      <li class="row row-stack">
        <div class="row-top">
          <div>
            <strong>${escaparHTML(d.acreedor)}</strong>
            <span class="meta">${escaparHTML(d.tipo)} · ${detalleCuotas} · Total: ${formatoCOP(total)}</span>
          </div>
          <div class="actions">
            <span class="amount ${saldada ? "ok" : "warn"}">${
              saldada ? "Saldada ($ 0)" : `Restan ${formatoCOP(saldo)}`
            }</span>
            ${
              !saldada && d.es_cuotas && d.valor_cuota_cop > 0
                ? `<button class="btn-small ok" onclick="abonarDeuda(${d.id}, ${Number(
                    d.valor_cuota_cop
                  )})">Pagar cuota</button>`
                : ""
            }
            ${
              !saldada
                ? `<button class="btn-small" onclick="abonarDeuda(${d.id}, null)">Abonar</button>`
                : ""
            }
