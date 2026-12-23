// --- Configuración de Supabase ---
const SUPABASE_URL = "https://gzsggvrjwdfpraupcnvd.supabase.co";
const SUPABASE_KEY = "sb_publishable_6I3CVSV0ewkFm43IZc4qEg_NZMPH5me";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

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

// --- Estado en memoria ---
let estado = { pagos: [], tarjetas: [], deudas: [] };

// --- Elementos de vista ---
const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const authError = document.getElementById("auth-error");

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

// --- Cargar datos desde Supabase ---
async function cargarDatos() {
  const [resPagos, resTarjetas, resDeudas] = await Promise.all([
    sb.from("pagos_fijos").select("*").order("dia_vencimiento", { ascending: true }),
    sb.from("tarjetas").select("*").order("dia_corte", { ascending: true }),
    sb.from("deudas").select("*").order("dia_pago", { ascending: true }),
  ]);

  if (resPagos.error) console.error("Error pagos_fijos:", resPagos.error);
  if (resTarjetas.error) console.error("Error tarjetas:", resTarjetas.error);
  if (resDeudas.error) console.error("Error deudas:", resDeudas.error);

  estado.pagos = resPagos.data || [];
  estado.tarjetas = resTarjetas.data || [];
  estado.deudas = resDeudas.data || [];
  render();
}

// --- Renderizado principal ---
function render() {
  // 1. Pagos fijos
  const listaPagos = document.getElementById("lista-pagos");
  listaPagos.innerHTML = estado.pagos.length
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

  // 2. Tarjetas
  const listaTarjetas = document.getElementById("lista-tarjetas");
  listaTarjetas.innerHTML = estado.tarjetas.length
    ? estado.tarjetas
        .map(
          (t) => `
      <li class="row">
        <div>
          <strong>${t.nombre}</strong>
          <span class="meta">Corte: día ${t.dia_corte} (en ${diasParaDia(t.dia_corte)} días) · Pago: día ${t.dia_pago} (en ${diasParaDia(t.dia_pago)} días)</span>
        </div>
        <div class="actions">
          <span class="amount">${formatoCOP(t.saldo_cop)}</span>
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
        .map(
          (d) => `
      <li class="row">
        <div>
          <strong>${d.acreedor}</strong>
          <span class="meta">${d.tipo} · Día de pago ${d.dia_pago} (en ${diasParaDia(d.dia_pago)} días)</span>
        </div>
        <div class="actions">
          <span class="amount warn">${formatoCOP(d.saldo_cop)}</span>
          <button class="btn-small danger" onclick="eliminarItem('deudas', ${d.id})">Eliminar</button>
        </div>
      </li>`
        )
        .join("")
    : `<li class="empty">¡No tienes deudas registradas!</li>`;

  // 4. KPIs del Resumen
  const totalPagosPendientes = estado.pagos
    .filter((p) => !p.pagado)
    .reduce((sum, p) => sum + Number(p.monto_cop), 0);
  const totalDeudas = estado.deudas.reduce((sum, d) => sum + Number(d.saldo_cop), 0);

  document.getElementById("kpi-pagos").textContent = formatoCOP(totalPagosPendientes);
  document.getElementById("kpi-pagos-hint").textContent = `${
    estado.pagos.filter((p) => !p.pagado).length
  } pendientes este mes`;
  document.getElementById("kpi-deudas").textContent = formatoCOP(totalDeudas);

  if (estado.tarjetas.length > 0) {
    const proxima = [...estado.tarjetas].sort(
      (a, b) => diasParaDia(a.dia_corte) - diasParaDia(b.dia_corte)
    )[0];
    document.getElementById("kpi-corte").textContent = `Día ${proxima.dia_corte}`;
    document.getElementById("kpi-corte-hint").textContent = `${proxima.nombre} · Faltan ${diasParaDia(
      proxima.dia_corte
    )} días`;
  } else {
    document.getElementById("kpi-corte").textContent = "Sin tarjetas";
    document.getElementById("kpi-corte-hint").textContent = "Agrega una en la pestaña Tarjetas";
  }

  // 5. Próximos vencimientos
  const proximos = [
    ...estado.pagos
      .filter((p) => !p.pagado)
      .map((p) => ({ nombre: p.nombre, tipo: "Pago fijo", dia: p.dia_vencimiento, monto: p.monto_cop })),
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

// --- Acciones en Supabase ---
window.togglePago = async (id, nuevoEstado) => {
  await sb.from("pagos_fijos").update({ pagado: nuevoEstado }).eq("id", id);
  cargarDatos();
};

window.eliminarItem = async (tabla, id) => {
  await sb.from(tabla).delete().eq("id", id);
  cargarDatos();
};

// --- Formularios ---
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

// --- Autenticación ---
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

// Iniciar app
verificarSesion();
