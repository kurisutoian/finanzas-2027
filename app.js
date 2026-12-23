// --- Formato de moneda en Pesos Colombianos ---
const formatoCOP = (valor) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(valor || 0);

// --- Calcular cuántos días faltan para un día del mes ---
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

// --- Estado inicial (con localStorage) ---
const STORAGE_KEY = "finanzas_2027_data";

const datosPorDefecto = {
  pagos: [
    { id: 1, nombre: "Arriendo", monto: 1500000, dia: 5, pagado: false },
    { id: 2, nombre: "Apple One", monto: 65000, dia: 12, pagado: true },
  ],
  tarjetas: [
    { id: 1, nombre: "Tarjeta Principal", saldo: 640000, corte: 18, pago: 5 },
  ],
  deudas: [
    { id: 1, acreedor: "Addi", tipo: "Institución", monto: 1110000, dia: 15 },
    { id: 2, acreedor: "Préstamo familiar", tipo: "Persona", monto: 710000, dia: 28 },
  ],
};

let estado = JSON.parse(localStorage.getItem(STORAGE_KEY)) || datosPorDefecto;

function guardar() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
}

// --- Cambio de pestañas ---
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

// --- Renderizado principal ---
function render() {
  // 1. Pagos fijos
  const listaPagos = document.getElementById("lista-pagos");
  listaPagos.innerHTML = estado.pagos.length
    ? estado.pagos
        .sort((a, b) => a.dia - b.dia)
        .map(
          (p) => `
      <li class="row">
        <div>
          <strong>${p.nombre}</strong>
          <span class="meta">Día ${p.dia} · ${p.pagado ? "Pagado" : `Faltan ${diasParaDia(p.dia)} días`}</span>
        </div>
        <div class="actions">
          <span class="amount ${p.pagado ? "ok" : ""}">${formatoCOP(p.monto)}</span>
          <button class="btn-small ${p.pagado ? "ok" : ""}" onclick="togglePago(${p.id})">
            ${p.pagado ? "✓ Pagado" : "Marcar pagado"}
          </button>
          <button class="btn-small danger" onclick="eliminarItem('pagos', ${p.id})">Eliminar</button>
        </div>
      </li>`
        )
        .join("")
    : `<li class="empty">No tienes pagos fijos registrados.</li>`;

  // 2. Tarjetas
  const listaTarjetas = document.getElementById("lista-tarjetas");
  listaTarjetas.innerHTML = estado.tarjetas.length
    ? estado.tarjetas
        .map(
          (t) => `
      <li class="row">
        <div>
          <strong>${t.nombre}</strong>
          <span class="meta">Corte: día ${t.corte} (en ${diasParaDia(t.corte)} días) · Pago: día ${t.pago} (en ${diasParaDia(t.pago)} días)</span>
        </div>
        <div class="actions">
          <span class="amount">${formatoCOP(t.saldo)}</span>
          <button class="btn-small danger" onclick="eliminarItem('tarjetas', ${t.id})">Eliminar</button>
        </div>
      </li>`
        )
        .join("")
    : `<li class="empty">No tienes tarjetas registradas.</li>`;

  // 3. Deudas
  const listaDeudas = document.getElementById("lista-deudas");
  listaDeudas.innerHTML = estado.deudas.length
    ? estado.deudas
        .sort((a, b) => a.dia - b.dia)
        .map(
          (d) => `
      <li class="row">
        <div>
          <strong>${d.acreedor}</strong>
          <span class="meta">${d.tipo} · Día de pago ${d.dia} (en ${diasParaDia(d.dia)} días)</span>
        </div>
        <div class="actions">
          <span class="amount warn">${formatoCOP(d.monto)}</span>
          <button class="btn-small danger" onclick="eliminarItem('deudas', ${d.id})">Eliminar</button>
        </div>
      </li>`
        )
        .join("")
    : `<li class="empty">¡No tienes deudas registradas!</li>`;

  // 4. KPIs del Resumen
  const totalPagosPendientes = estado.pagos
    .filter((p) => !p.pagado)
    .reduce((sum, p) => sum + Number(p.monto), 0);
  const totalDeudas = estado.deudas.reduce((sum, d) => sum + Number(d.monto), 0);

  document.getElementById("kpi-pagos").textContent = formatoCOP(totalPagosPendientes);
  document.getElementById("kpi-pagos-hint").textContent = `${
    estado.pagos.filter((p) => !p.pagado).length
  } pendientes este mes`;
  document.getElementById("kpi-deudas").textContent = formatoCOP(totalDeudas);

  if (estado.tarjetas.length > 0) {
    const proxima = [...estado.tarjetas].sort(
      (a, b) => diasParaDia(a.corte) - diasParaDia(b.corte)
    )[0];
    document.getElementById("kpi-corte").textContent = `Día ${proxima.corte}`;
    document.getElementById("kpi-corte-hint").textContent = `${proxima.nombre} · Faltan ${diasParaDia(
      proxima.corte
    )} días`;
  } else {
    document.getElementById("kpi-corte").textContent = "Sin tarjetas";
    document.getElementById("kpi-corte-hint").textContent = "Agrega una en la pestaña Tarjetas";
  }

  // 5. Próximos vencimientos (unidos y ordenados)
  const proximos = [
    ...estado.pagos
      .filter((p) => !p.pagado)
      .map((p) => ({ nombre: p.nombre, tipo: "Pago fijo", dia: p.dia, monto: p.monto })),
    ...estado.deudas.map((d) => ({ nombre: d.acreedor, tipo: d.tipo, dia: d.dia, monto: d.monto })),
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

// --- Acciones ---
window.togglePago = (id) => {
  const pago = estado.pagos.find((p) => p.id === id);
  if (pago) pago.pagado = !pago.pagado;
  guardar();
  render();
};

window.eliminarItem = (coleccion, id) => {
  estado[coleccion] = estado[coleccion].filter((item) => item.id !== id);
  guardar();
  render();
};

// --- Formularios ---
document.getElementById("form-pago").addEventListener("submit", (e) => {
  e.preventDefault();
  estado.pagos.push({
    id: Date.now(),
    nombre: document.getElementById("pago-nombre").value.trim(),
    monto: Number(document.getElementById("pago-monto").value),
    dia: Number(document.getElementById("pago-dia").value),
    pagado: false,
  });
  e.target.reset();
  guardar();
  render();
});

document.getElementById("form-tarjeta").addEventListener("submit", (e) => {
  e.preventDefault();
  estado.tarjetas.push({
    id: Date.now(),
    nombre: document.getElementById("tarjeta-nombre").value.trim(),
    saldo: Number(document.getElementById("tarjeta-saldo").value),
    corte: Number(document.getElementById("tarjeta-corte").value),
    pago: Number(document.getElementById("tarjeta-pago").value),
  });
  e.target.reset();
  guardar();
  render();
});

document.getElementById("form-deuda").addEventListener("submit", (e) => {
  e.preventDefault();
  estado.deudas.push({
    id: Date.now(),
    acreedor: document.getElementById("deuda-acreedor").value.trim(),
    tipo: document.getElementById("deuda-tipo").value,
    monto: Number(document.getElementById("deuda-monto").value),
    dia: Number(document.getElementById("deuda-dia").value),
  });
  e.target.reset();
  guardar();
  render();
});

// Arrancar la app
render();
