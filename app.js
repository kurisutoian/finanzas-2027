(() => {
  const SUPABASE_URL = "https://gzsggvrjwdfpraupcnvd.supabase.co";
  const SUPABASE_KEY = "sb_publishable_6I3CVSV0ewkFm43IZc4qEg_NZMPH5me";

  if (!window.supabase?.createClient) {
    console.error("Supabase SDK no cargó.");
    return;
  }

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const copFormatter = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });

  const dateFormatter = new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const formatoCOP = (valor) => copFormatter.format(Number(valor) || 0);
  const formatoFecha = (iso) => (iso ? dateFormatter.format(new Date(iso)) : "");

  function diasParaDia(diaObjetivo) {
    const hoy = new Date();
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    let fecha = new Date(hoy.getFullYear(), hoy.getMonth(), Number(diaObjetivo));
    if (fecha < inicioHoy) {
      fecha = new Date(hoy.getFullYear(), hoy.getMonth() + 1, Number(diaObjetivo));
    }
    return Math.ceil((fecha - inicioHoy) / (1000 * 60 * 60 * 24));
  }

  const estado = {
    pagos: [],
    tarjetas: [],
    deudas: [],
    compras: [],
    historial: [],
  };

  const els = {
    authView: document.getElementById("auth-view"),
    appView: document.getElementById("app-view"),
    authError: document.getElementById("auth-error"),
    formLogin: document.getElementById("form-login"),
    btnLogout: document.getElementById("btn-logout"),
    tabs: [...document.querySelectorAll(".tab")],
    panels: [...document.querySelectorAll(".panel")],
    alertas: document.getElementById("alertas-container"),
    kpiPagos: document.getElementById("kpi-pagos"),
    kpiPagosHint: document.getElementById("kpi-pagos-hint"),
    kpiCorte: document.getElementById("kpi-corte"),
    kpiCorteHint: document.getElementById("kpi-corte-hint"),
    kpiDeudas: document.getElementById("kpi-deudas"),
    listaProximos: document.getElementById("lista-proximos"),
    listaPagos: document.getElementById("lista-pagos"),
    listaTarjetas: document.getElementById("lista-tarjetas"),
    compraTarjeta: document.getElementById("compra-tarjeta"),
    listaCompras: document.getElementById("lista-compras"),
    listaDeudas: document.getElementById("lista-deudas"),
    listaHistorial: document.getElementById("lista-historial"),
    formPago: document.getElementById("form-pago"),
    formTarjeta: document.getElementById("form-tarjeta"),
    formCompra: document.getElementById("form-compra"),
    formDeuda: document.getElementById("form-deuda"),
    checkCuotas: document.getElementById("deuda-es-cuotas"),
    camposCuotas: document.getElementById("campos-cuotas"),
  };

  function crearElemento(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function crearBoton(text, className, dataset = {}) {
    const btn = crearElemento("button", className, text);
    btn.type = "button";
    Object.entries(dataset).forEach(([k, v]) => {
      btn.dataset[k] = String(v);
    });
    return btn;
  }

  function configurarTabs() {
    els.tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        els.tabs.forEach((t) => t.classList.remove("active"));
        els.panels.forEach((p) => p.classList.remove("active"));
        tab.classList.add("active");
        document.getElementById(tab.dataset.tab)?.classList.add("active");
      });
    });
  }

  if (els.checkCuotas && els.camposCuotas) {
    els.checkCuotas.addEventListener("change", () => {
      els.camposCuotas.hidden = !els.checkCuotas.checked;
    });
  }

  async function cargarDatos() {
    const [resPagos, resTarjetas, resDeudas, resCompras, resHistorial] = await Promise.all([
      sb.from("pagos_fijos").select("*").order("dia_vencimiento", { ascending: true }),
      sb.from("tarjetas").select("*").order("dia_corte", { ascending: true }),
      sb.from("deudas").select("*").order("dia_pago", { ascending: true }),
      sb.from("compras_tarjeta").select("*").order("fecha", { ascending: false }).limit(50),
      sb.from("historial_pagos").select("*").order("fecha_pago", { ascending: false }).limit(50),
    ]);

    for (const [nombre, res] of [
      ["pagos_fijos", resPagos],
      ["tarjetas", resTarjetas],
      ["deudas", resDeudas],
      ["compras_tarjeta", resCompras],
      ["historial_pagos", resHistorial],
    ]) {
      if (res.error) console.error(`Error cargando ${nombre}:`, res.error);
    }

    estado.pagos = resPagos.data || [];
    estado.tarjetas = resTarjetas.data || [];
    estado.deudas = resDeudas.data || [];
    estado.compras = resCompras.data || [];
    estado.historial = resHistorial.data || [];
    render();
  }

  function renderAlertas() {
    if (!els.alertas) return;
    const alertas = [];

    estado.pagos
      .filter((p) => !p.pagado)
      .forEach((p) => {
        const d = diasParaDia(p.dia_vencimiento);
        if (d <= 3) {
          alertas.push({
            urgente: d <= 1,
            texto: `${d <= 1 ? "⚠️" : "🔔"} Pago fijo "${p.nombre}" (${formatoCOP(p.monto_cop)}) vence ${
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
          texto: `🔔 Corte de tarjeta "${t.nombre}" ${dc === 0 ? "HOY" : `en ${dc} día(s)`}.`,
        });
      }
      if (dp <= 3) {
        alertas.push({
          urgente: dp <= 1,
          texto: `${dp <= 1 ? "⚠️" : "🔔"} Fecha límite de pago de "${t.nombre}" ${
            dp === 0 ? "HOY" : `en ${dp} día(s)`
          }.`,
        });
      }
    });

    estado.deudas
      .filter((d) => Number(d.saldo_cop) > 0)
      .forEach((d) => {
        const dias = diasParaDia(d.dia_pago);
        if (dias <= 3) {
          alertas.push({
            urgente: dias <= 1,
            texto: `${dias <= 1 ? "⚠️" : "🔔"} Deuda "${d.acreedor}" vence ${
              dias === 0 ? "HOY" : `en ${dias} día(s)`
            }.`,
          });
        }
      });

    els.alertas.replaceChildren(
      ...alertas.map((a) => crearElemento("div", `alert ${a.urgente ? "urgente" : ""}`, a.texto))
    );
  }

  function renderPagos() {
    if (!els.listaPagos) return;
    if (!estado.pagos.length) {
      els.listaPagos.replaceChildren(crearElemento("li", "empty", "No tienes pagos fijos registrados."));
      return;
    }

    const items = estado.pagos.map((p) => {
      const li = crearElemento("li", "row");
      const info = crearElemento("div");
      info.append(
        crearElemento("strong", "", p.nombre),
        crearElemento(
          "span",
          "meta",
          `Día ${p.dia_vencimiento} · ${p.pagado ? "Pagado" : `Faltan ${diasParaDia(p.dia_vencimiento)} días`}`
        )
      );

      const actions = crearElemento("div", "actions");
      actions.append(
        crearElemento("span", `amount ${p.pagado ? "ok" : ""}`, formatoCOP(p.monto_cop)),
        crearBoton(p.pagado ? "✓ Pagado" : "Marcar pagado", `btn-small ${p.pagado ? "ok" : ""}`, {
          action: "toggle-pago",
          id: p.id,
          pagado: !p.pagado,
        }),
        crearBoton("Eliminar", "btn-small danger", {
          action: "delete",
          tabla: "pagos_fijos",
          id: p.id,
        })
      );

      li.append(info, actions);
      return li;
    });
    els.listaPagos.replaceChildren(...items);
  }

  function renderTarjetas() {
    if (els.compraTarjeta) {
      if (!estado.tarjetas.length) {
        const opt = crearElemento("option", "", "Crea una tarjeta primero");
        opt.value = "";
        els.compraTarjeta.replaceChildren(opt);
      } else {
        els.compraTarjeta.replaceChildren(
          ...estado.tarjetas.map((t) => {
            const opt = crearElemento("option", "", t.nombre);
            opt.value = String(t.id);
            return opt;
          })
        );
      }
    }

    if (!els.listaTarjetas) return;
    if (!estado.tarjetas.length) {
      els.listaTarjetas.replaceChildren(crearElemento("li", "empty", "No tienes tarjetas registradas."));
      return;
    }

    const items = estado.tarjetas.map((t) => {
      const base = Number(t.saldo_cop) || 0;
      const compras = estado.compras
        .filter((c) => c.tarjeta_id === t.id)
        .reduce((acc, c) => acc + (Number(c.monto_cop) || 0), 0);

      const li = crearElemento("li", "row");
      const info = crearElemento("div");
      info.append(
        crearElemento("strong", "", t.nombre),
        crearElemento(
          "span",
          "meta",
          `Corte: día ${t.dia_corte} (en ${diasParaDia(t.dia_corte)} d) · Pago: día ${t.dia_pago} (en ${diasParaDia(
            t.dia_pago
          )} d) · Base: ${formatoCOP(base)} + Compras: ${formatoCOP(compras)}`
        )
      );

      const actions = crearElemento("div", "actions");
      actions.append(
        crearElemento("span", "amount", formatoCOP(base + compras)),
        crearBoton("Editar saldo", "btn-small", { action: "edit-tarjeta", id: t.id }),
        crearBoton("Eliminar", "btn-small danger", { action: "delete", tabla: "tarjetas", id: t.id })
      );

      li.append(info, actions);
      return li;
    });
    els.listaTarjetas.replaceChildren(...items);
  }

  function renderCompras() {
    if (!els.listaCompras) return;
    if (!estado.compras.length) {
      els.listaCompras.replaceChildren(
        crearElemento("li", "empty", "Aún no has registrado compras con tarjeta.")
      );
      return;
    }

    const items = estado.compras.map((c) => {
      const tarjeta = estado.tarjetas.find((t) => t.id === c.tarjeta_id);
      const li = crearElemento("li", "row");
      const info = crearElemento("div");
      info.append(
        crearElemento("strong", "", c.descripcion),
        crearElemento(
          "span",
          "meta",
          `${tarjeta ? tarjeta.nombre : "Tarjeta"} · ${formatoFecha(c.fecha)} · ${c.cuotas} cuota(s)`
        )
      );

      const actions = crearElemento("div", "actions");
      actions.append(
        crearElemento("span", "amount", formatoCOP(c.monto_cop)),
        crearBoton("Eliminar", "btn-small danger", {
          action: "delete",
          tabla: "compras_tarjeta",
          id: c.id,
        })
      );

      li.append(info, actions);
      return li;
    });
    els.listaCompras.replaceChildren(...items);
  }

  function renderDeudas() {
    if (!els.listaDeudas) return;
    if (!estado.deudas.length) {
      els.listaDeudas.replaceChildren(crearElemento("li", "empty", "¡No tienes deudas registradas!"));
      return;
    }

    const items = estado.deudas.map((d) => {
      const total = Math.max(1, Number(d.monto_total_cop || d.saldo_cop || 1));
      const saldo = Math.max(0, Number(d.saldo_cop) || 0);
      const pagado = Math.max(0, total - saldo);
      const pct = Math.min(100, Math.round((pagado / total) * 100));
      const saldada = saldo === 0;
      const cuotasPagadas = Number(d.cuotas_pagadas) || 0;
      const valorCuota = Number(d.valor_cuota_cop) || 0;

      const detalleCuotas = d.es_cuotas
        ? `A cuotas · Cuota ${formatoCOP(valorCuota)} día ${d.dia_pago}${
            d.cuotas_totales ? ` (${cuotasPagadas}/${d.cuotas_totales})` : ""
          }`
        : `Pago único / libre · Día ${d.dia_pago}`;

      const li = crearElemento("li", "row row-stack");
      const top = crearElemento("div", "row-top");
      const info = crearElemento("div");
      info.append(
        crearElemento("strong", "", d.acreedor),
        crearElemento("span", "meta", `${d.tipo} · ${detalleCuotas} · Total: ${formatoCOP(total)}`)
      );

      const actions = crearElemento("div", "actions");
      actions.append(
        crearElemento("span", `amount ${saldada ? "ok" : "warn"}`, saldada ? "Saldada ($ 0)" : `Restan ${formatoCOP(saldo)}`)
      );

      if (!saldada && d.es_cuotas && valorCuota > 0) {
        actions.append(
          crearBoton("Pagar cuota", "btn-small ok", {
            action: "abonar-deuda",
            id: d.id,
            monto: valorCuota,
          })
        );
      }
      if (!saldada) {
        actions.append(crearBoton("Abonar", "btn-small", { action: "abonar-deuda", id: d.id, monto: "" }));
      }
      actions.append(crearBoton("Eliminar", "btn-small danger", { action: "delete", tabla: "deudas", id: d.id }));

      const progressWrap = crearElemento("div", "progress-wrap");
      progressWrap.setAttribute("aria-label", "Progreso de pago");
      const progressBar = crearElemento("div", "progress-bar");
      progressBar.style.width = `${pct}%`;
      progressWrap.append(progressBar);

      top.append(info, actions);
      li.append(top, progressWrap);
      return li;
    });
    els.listaDeudas.replaceChildren(...items);
  }

  function renderHistorial() {
    if (!els.listaHistorial) return;
    if (!estado.historial.length) {
      els.listaHistorial.replaceChildren(
        crearElemento("li", "empty", "Cuando marques un pago como pagado aparecerá aquí.")
      );
      return;
    }

    const items = estado.historial.map((h) => {
      const li = crearElemento("li", "row");
      const info = crearElemento("div");
      info.append(
        crearElemento("strong", "", h.concepto),
        crearElemento("span", "meta", `${h.categoria} · ${formatoFecha(h.fecha_pago)}`)
      );
      const actions = crearElemento("div", "actions");
      actions.append(
        crearElemento("span", "amount ok", formatoCOP(h.monto_cop)),
        crearBoton("Eliminar", "btn-small danger", {
          action: "delete",
          tabla: "historial_pagos",
          id: h.id,
        })
      );
      li.append(info, actions);
      return li;
    });
    els.listaHistorial.replaceChildren(...items);
  }

  function renderResumen() {
    const pendientes = estado.pagos.filter((p) => !p.pagado);
    const totalPendientes = pendientes.reduce((acc, p) => acc + (Number(p.monto_cop) || 0), 0);
    const totalDeudas = estado.deudas.reduce((acc, d) => acc + (Number(d.saldo_cop) || 0), 0);

    if (els.kpiPagos) els.kpiPagos.textContent = formatoCOP(totalPendientes);
    if (els.kpiPagosHint) els.kpiPagosHint.textContent = `${pendientes.length} pendientes este mes`;
    if (els.kpiDeudas) els.kpiDeudas.textContent = formatoCOP(totalDeudas);

    if (els.kpiCorte && els.kpiCorteHint) {
      if (estado.tarjetas.length) {
        const proxima = [...estado.tarjetas].sort(
          (a, b) => diasParaDia(a.dia_corte) - diasParaDia(b.dia_corte)
        )[0];
        els.kpiCorte.textContent = `Día ${proxima.dia_corte}`;
        els.kpiCorteHint.textContent = `${proxima.nombre} · Faltan ${diasParaDia(proxima.dia_corte)} días`;
      } else {
        els.kpiCorte.textContent = "Sin tarjetas";
        els.kpiCorteHint.textContent = "Agrega una en Tarjetas";
      }
    }

    if (!els.listaProximos) return;
    const proximos = [
      ...pendientes.map((p) => ({
        nombre: p.nombre,
        tipo: "Pago fijo",
        dia: p.dia_vencimiento,
        monto: p.monto_cop,
      })),
      ...estado.deudas
        .filter((d) => Number(d.saldo_cop) > 0)
        .map((d) => ({
          nombre: d.acreedor,
          tipo: d.tipo,
          dia: d.dia_pago,
          monto: d.es_cuotas && Number(d.valor_cuota_cop) > 0 ? d.valor_cuota_cop : d.saldo_cop,
        })),
    ]
      .sort((a, b) => diasParaDia(a.dia) - diasParaDia(b.dia))
      .slice(0, 5);

    if (!proximos.length) {
      els.listaProximos.replaceChildren(crearElemento("li", "empty", "Todo al día por este mes."));
      return;
    }

    els.listaProximos.replaceChildren(
      ...proximos.map((item) => {
        const li = crearElemento("li", "row");
        const info = crearElemento("div");
        info.append(
          crearElemento("strong", "", item.nombre),
          crearElemento("span", "meta", `${item.tipo} · Día ${item.dia} (en ${diasParaDia(item.dia)} días)`)
        );
        li.append(info, crearElemento("span", "amount", formatoCOP(item.monto)));
        return li;
      })
    );
  }

  function render() {
    renderAlertas();
    renderPagos();
    renderTarjetas();
    renderCompras();
    renderDeudas();
    renderHistorial();
    renderResumen();
  }

  async function manejarAccionClick(e) {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const { action, tabla, id, pagado, monto } = btn.dataset;
    const numId = Number(id);
    if (!Number.isFinite(numId)) return;

    if (action === "delete" && tabla) {
      const { error } = await sb.from(tabla).delete().eq("id", numId);
      if (error) return alert(`Error al eliminar: ${error.message}`);
      await cargarDatos();
      return;
    }

    if (action === "toggle-pago") {
      const nuevoEstado = pagado === "true";
      const { error } = await sb.from("pagos_fijos").update({ pagado: nuevoEstado }).eq("id", numId);
      if (error) return alert(`Error al actualizar pago: ${error.message}`);
      if (nuevoEstado) {
        const pago = estado.pagos.find((p) => p.id === numId);
        if (pago) {
          await sb.from("historial_pagos").insert({
            concepto: pago.nombre,
            categoria: "Pago fijo",
            monto_cop: pago.monto_cop,
          });
        }
      }
      await cargarDatos();
      return;
    }

    if (action === "edit-tarjeta") {
      const tarjeta = estado.tarjetas.find((t) => t.id === numId);
      if (!tarjeta) return;
      const entrada = prompt(
        `Nuevo saldo base/inicial en COP para ${tarjeta.nombre}:`,
        String(tarjeta.saldo_cop ?? 0)
      );
      if (entrada === null) return;
      const nuevoSaldo = Number(entrada);
      if (!Number.isFinite(nuevoSaldo) || nuevoSaldo < 0) {
        return alert("Ingresa un número válido igual o mayor a 0.");
      }
      const { error } = await sb
        .from("tarjetas")
        .update({ saldo_cop: Math.round(nuevoSaldo) })
        .eq("id", numId);
      if (error) return alert(`Error al actualizar tarjeta: ${error.message}`);
      await cargarDatos();
      return;
    }

    if (action === "abonar-deuda") {
      const deuda = estado.deudas.find((d) => d.id === numId);
      if (!deuda || Number(deuda.saldo_cop) <= 0) return;

      let abono = monto ? Number(monto) : null;
      if (abono === null) {
        const entrada = prompt(
          `Abono a ${deuda.acreedor} (Saldo actual: ${formatoCOP(deuda.saldo_cop)}):`,
          Number(deuda.valor_cuota_cop) > 0 ? String(deuda.valor_cuota_cop) : ""
        );
        if (entrada === null) return;
        abono = Number(entrada);
      }

      if (!Number.isFinite(abono) || abono <= 0) {
        return alert("Ingresa un monto válido mayor a 0.");
      }

      const abonoReal = Math.min(abono, Number(deuda.saldo_cop));
      const nuevoSaldo = Math.max(0, Number(deuda.saldo_cop) - abonoReal);
      const nuevasCuotas = deuda.es_cuotas ? (Number(deuda.cuotas_pagadas) || 0) + 1 : deuda.cuotas_pagadas;

      const { error } = await sb
        .from("deudas")
        .update({ saldo_cop: nuevoSaldo, cuotas_pagadas: nuevasCuotas })
        .eq("id", numId);
      if (error) return alert(`Error al abonar: ${error.message}`);

      await sb.from("historial_pagos").insert({
        concepto: deuda.es_cuotas
          ? `Cuota ${deuda.acreedor} (${nuevasCuotas}${deuda.cuotas_totales ? `/${deuda.cuotas_totales}` : ""})`
          : `Abono a ${deuda.acreedor}`,
        categoria: "Deuda",
        monto_cop: abonoReal,
      });
      await cargarDatos();
    }
  }

  document.addEventListener("click", manejarAccionClick);

  els.formPago?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.from("pagos_fijos").insert({
      nombre: document.getElementById("pago-nombre").value.trim(),
      monto_cop: Math.round(Number(document.getElementById("pago-monto").value)),
      dia_vencimiento: Number(document.getElementById("pago-dia").value),
      pagado: false,
    });
    if (error) return alert(`Error al guardar pago fijo: ${error.message}`);
    e.target.reset();
    await cargarDatos();
  });

  els.formTarjeta?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.from("tarjetas").insert({
      nombre: document.getElementById("tarjeta-nombre").value.trim(),
      saldo_cop: Math.round(Number(document.getElementById("tarjeta-saldo").value)),
      dia_corte: Number(document.getElementById("tarjeta-corte").value),
      dia_pago: Number(document.getElementById("tarjeta-pago").value),
    });
    if (error) return alert(`Error al guardar tarjeta: ${error.message}`);
    e.target.reset();
    await cargarDatos();
  });

  els.formCompra?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const tarjetaId = Number(els.compraTarjeta?.value);
    if (!tarjetaId) return;
    const { error } = await sb.from("compras_tarjeta").insert({
      tarjeta_id: tarjetaId,
      descripcion: document.getElementById("compra-desc").value.trim(),
      monto_cop: Math.round(Number(document.getElementById("compra-monto").value)),
      cuotas: Number(document.getElementById("compra-cuotas").value),
    });
    if (error) return alert(`Error al guardar compra: ${error.message}`);
    e.target.reset();
    await cargarDatos();
  });

  els.formDeuda?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const total = Math.round(Number(document.getElementById("deuda-total").value));
    const esCuotas = Boolean(els.checkCuotas?.checked);
    const valorCuota = esCuotas
      ? Math.round(Number(document.getElementById("deuda-valor-cuota").value || 0))
      : 0;
    const cuotasTotalesRaw = document.getElementById("deuda-cuotas-totales").value;
    const cuotasTotales = esCuotas && cuotasTotalesRaw ? Number(cuotasTotalesRaw) : null;

    if (!Number.isFinite(total) || total <= 0) {
      return alert("Revisa el total de la deuda.");
    }

    if (btn) btn.disabled = true;
    try {
      const { error } = await sb.from("deudas").insert({
        acreedor: document.getElementById("deuda-acreedor").value.trim(),
        tipo: document.getElementById("deuda-tipo").value,
        monto_total_cop: total,
        saldo_cop: total,
        dia_pago: Number(document.getElementById("deuda-dia").value),
        es_cuotas: esCuotas,
        valor_cuota_cop: valorCuota,
        cuotas_totales: cuotasTotales,
        cuotas_pagadas: 0,
      });
      if (error) return alert(`Error al guardar deuda: ${error.message}`);
      e.target.reset();
      if (els.camposCuotas) els.camposCuotas.hidden = true;
      await cargarDatos();
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  els.formLogin?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (els.authError) els.authError.textContent = "";
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error && els.authError) {
      els.authError.textContent = "Correo o contraseña incorrectos.";
    }
  });

  els.btnLogout?.addEventListener("click", async () => {
    await sb.auth.signOut();
  });

  function aplicarEstadoSesion(session) {
    if (session) {
      if (els.authView) els.authView.hidden = true;
      if (els.appView) els.appView.hidden = false;
      cargarDatos();
    } else {
      if (els.authView) els.authView.hidden = false;
      if (els.appView) els.appView.hidden = true;
    }
  }

  configurarTabs();

  sb.auth.onAuthStateChange((_event, session) => {
    aplicarEstadoSesion(session);
  });

  sb.auth.getSession().then(({ data }) => {
    aplicarEstadoSesion(data.session);
  });
})();
