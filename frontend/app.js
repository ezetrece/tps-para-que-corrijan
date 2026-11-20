const API_BASE = "/api";

const state = {
  usuario: null,
  productos: [],
  movimientos: [],
  resumen: null,
};

// Instancias de modales Bootstrap
let modalNuevoProducto = null;
let modalEditarProducto = null;
let modalMovimiento = null;
let modalConfirmarBaja = null;

// ==================== UTILIDADES ====================

function escaparHTML(texto) {
  if (texto === null || texto === undefined) return "";
  const mapa = {
    "&": "\u0026amp;",
    "<": "\u0026lt;",
    ">": "\u0026gt;",
    '"': "\u0026quot;",
    "'": "\u0026#039;",
  };
  return String(texto).replace(/[&<>"']/g, (caracter) => mapa[caracter]);
}

function formatearMoneda(valor) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
  }).format(valor || 0);
}

function mostrarToast(mensaje, tipo = "success") {
  const container = document.getElementById("toast-container");
  const id = `toast-${Date.now()}`;
  const bgClase = tipo === "success" ? "text-bg-success" : "text-bg-danger";
  const icono = tipo === "success" ? "bi-check-circle-fill" : "bi-exclamation-octagon-fill";

  const html = `
    <div id="${id}" class="toast align-items-center ${bgClase} border-0" role="alert" aria-live="assertive" aria-atomic="true">
      <div class="d-flex">
        <div class="toast-body fw-semibold">
          <i class="bi ${icono} me-2"></i>${escaparHTML(mensaje)}
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
      </div>
    </div>
  `;
  container.insertAdjacentHTML("beforeend", html);
  const el = document.getElementById(id);
  const toast = new bootstrap.Toast(el, { delay: 3500 });
  toast.show();
  el.addEventListener("hidden.bs.toast", () => el.remove());
}

async function apiFetch(endpoint, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (state.usuario && state.usuario.rol) {
    headers["X-User-Role"] = state.usuario.rol;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || `Error HTTP ${response.status}`);
  }

  return data;
}

// ==================== AUTENTICACIÓN Y SESIÓN ====================

function aplicarPermisosPorRol() {
  const esAdmin = state.usuario && state.usuario.rol === "admin";
  const btnNuevo = document.getElementById("btn-abrir-nuevo-producto");
  if (btnNuevo) {
    btnNuevo.classList.toggle("d-none", !esAdmin);
  }
}

function iniciarVistaAplicacion(usuario) {
  state.usuario = usuario;
  sessionStorage.setItem("stock_usuario", JSON.stringify(usuario));

  document.getElementById("nav-user-name").textContent = usuario.nombre;
  const roleBadge = document.getElementById("nav-user-role");
  roleBadge.textContent = usuario.rol === "admin" ? "ADMINISTRADOR" : "OPERADOR";
  roleBadge.className = `badge mt-1 ${usuario.rol === "admin" ? "bg-primary" : "bg-info text-dark"}`;

  aplicarPermisosPorRol();

  document.getElementById("login-view").classList.add("d-none");
  document.getElementById("app-view").classList.remove("d-none");

  cargarTodo();
}

function cerrarSesion() {
  state.usuario = null;
  sessionStorage.removeItem("stock_usuario");
  document.getElementById("form-login").reset();
  document.getElementById("login-error").classList.add("d-none");
  document.getElementById("app-view").classList.add("d-none");
  document.getElementById("login-view").classList.remove("d-none");
}

async function manejarLogin(event) {
  event.preventDefault();
  const username = document.getElementById("login-username").value.trim();
  const password = document.getElementById("login-password").value;
  const errorBox = document.getElementById("login-error");
  const btnSubmit = document.getElementById("btn-login-submit");

  errorBox.classList.add("d-none");
  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> Verificando...`;

  try {
    const usuario = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    iniciarVistaAplicacion(usuario);
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.classList.remove("d-none");
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `<i class="bi bi-box-arrow-in-right me-1"></i> Iniciar Sesión`;
  }
}

// ==================== CARGA DE DATOS ====================

async function cargarTodo() {
  await Promise.all([cargarDashboard(), cargarProductos(), cargarMovimientos()]);
}

async function cargarDashboard() {
  try {
    const [resumen, alertas] = await Promise.all([
      apiFetch("/dashboard/resumen"),
      apiFetch("/productos?solo_alertas=true"),
    ]);

    state.resumen = resumen;
    document.getElementById("kpi-total-productos").textContent = resumen.total_productos;
    document.getElementById("kpi-unidades-totales").textContent = resumen.unidades_totales;
    document.getElementById("kpi-valor-inventario").textContent = formatearMoneda(resumen.valor_inventario);
    document.getElementById("kpi-alertas").textContent = resumen.productos_en_alerta;

    renderizarTablaAlertas(alertas);
  } catch (error) {
    mostrarToast(`Error al cargar tablero: ${error.message}`, "danger");
  }
}

async function cargarProductos() {
  const buscar = document.getElementById("filtro-buscar").value.trim();
  const categoria = document.getElementById("filtro-categoria").value;
  const soloAlertas = document.getElementById("filtro-solo-alertas").checked;

  const params = new URLSearchParams();
  if (buscar) params.append("buscar", buscar);
  if (categoria && categoria !== "Todas") params.append("categoria", categoria);
  if (soloAlertas) params.append("solo_alertas", "true");

  try {
    const productos = await apiFetch(`/productos?${params.toString()}`);
    state.productos = productos;
    renderizarTablaProductos(productos);
  } catch (error) {
    mostrarToast(`Error al cargar productos: ${error.message}`, "danger");
  }
}

async function cargarMovimientos(codigoFiltro = "") {
  const params = new URLSearchParams();
  if (codigoFiltro.trim()) {
    params.append("codigo_producto", codigoFiltro.trim());
  }

  try {
    const movimientos = await apiFetch(`/movimientos?${params.toString()}`);
    state.movimientos = movimientos;
    renderizarTablaMovimientos(movimientos);
  } catch (error) {
    mostrarToast(`Error al cargar historial: ${error.message}`, "danger");
  }
}

// ==================== RENDERIZADO DE TABLAS ====================

function renderizarTablaAlertas(alertas) {
  const tbody = document.getElementById("tabla-alertas-body");

  if (!alertas || alertas.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4 text-success fw-semibold">
          <i class="bi bi-check-circle-fill me-2"></i>No hay productos con stock crítico en este momento.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = alertas
    .map(
      (p) => `
      <tr>
        <td class="ps-4"><span class="codigo-pill">${escaparHTML(p.codigo)}</span></td>
        <td class="fw-semibold">${escaparHTML(p.nombre)}</td>
        <td><span class="badge bg-light text-dark border">${escaparHTML(p.categoria)}</span></td>
        <td class="text-center"><span class="badge bg-danger fs-6">${p.stock_actual}</span></td>
        <td class="text-center fw-semibold text-muted">${p.stock_minimo}</td>
        <td class="text-end pe-4">
          <button
            class="btn btn-success btn-sm fw-semibold btn-reponer-rapido"
            data-codigo="${escaparHTML(p.codigo)}"
            data-nombre="${escaparHTML(p.nombre)}"
            data-stock="${p.stock_actual}"
          >
            <i class="bi bi-plus-circle me-1"></i> Reponer Stock
          </button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderizarTablaProductos(productos) {
  const tbody = document.getElementById("tabla-productos-body");
  const contador = document.getElementById("productos-contador");
  const esAdmin = state.usuario && state.usuario.rol === "admin";

  contador.textContent = `${productos.length} producto${productos.length === 1 ? "" : "s"} encontrado${productos.length === 1 ? "" : "s"}`;

  if (!productos || productos.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-4 text-muted">
          No se encontraron productos con los filtros seleccionados.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = productos
    .map((p) => {
      const estadoBadge = p.alerta_bajo_stock
        ? `<span class="badge bg-danger-subtle text-danger border border-danger-subtle"><i class="bi bi-exclamation-circle me-1"></i>Crítico</span>`
        : `<span class="badge bg-success-subtle text-success border border-success-subtle"><i class="bi bi-check-circle me-1"></i>Óptimo</span>`;

      const botonesAdmin = esAdmin
        ? `
          <button
            class="btn btn-outline-dark btn-sm btn-editar-prod"
            title="Editar producto"
            data-codigo="${escaparHTML(p.codigo)}"
          >
            <i class="bi bi-pencil"></i>
          </button>
          <button
            class="btn btn-outline-danger btn-sm btn-baja-prod"
            title="Dar de baja"
            data-codigo="${escaparHTML(p.codigo)}"
            data-nombre="${escaparHTML(p.nombre)}"
          >
            <i class="bi bi-trash"></i>
          </button>
        `
        : "";

      return `
        <tr>
          <td class="ps-4"><span class="codigo-pill">${escaparHTML(p.codigo)}</span></td>
          <td class="fw-semibold">${escaparHTML(p.nombre)}</td>
          <td><span class="badge bg-light text-dark border">${escaparHTML(p.categoria)}</span></td>
          <td class="text-end fw-semibold">${formatearMoneda(p.precio)}</td>
          <td class="text-center fw-bold fs-6 ${p.alerta_bajo_stock ? "text-danger" : ""}">${p.stock_actual}</td>
          <td class="text-center text-muted">${p.stock_minimo}</td>
          <td class="text-center">${estadoBadge}</td>
          <td class="text-end pe-4">
            <div class="btn-group" role="group">
              <button
                class="btn btn-primary btn-sm fw-semibold btn-mov-prod"
                title="Registrar entrada o salida"
                data-codigo="${escaparHTML(p.codigo)}"
                data-nombre="${escaparHTML(p.nombre)}"
                data-stock="${p.stock_actual}"
              >
                <i class="bi bi-arrow-left-right me-1"></i> Mover
              </button>
              ${botonesAdmin}
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderizarTablaMovimientos(movimientos) {
  const tbody = document.getElementById("tabla-movimientos-body");

  if (!movimientos || movimientos.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-4 text-muted">No hay movimientos registrados.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = movimientos
    .map((m) => {
      const esEntrada = m.tipo === "entrada";
      const tipoBadge = esEntrada
        ? `<span class="badge bg-success-subtle text-success border border-success-subtle"><i class="bi bi-arrow-up-circle-fill me-1"></i>ENTRADA</span>`
        : `<span class="badge bg-warning-subtle text-dark border border-warning-subtle"><i class="bi bi-arrow-down-circle-fill me-1"></i>SALIDA</span>`;

      const signo = esEntrada ? "+" : "-";
      const colorCantidad = esEntrada ? "text-success" : "text-danger";

      return `
        <tr>
          <td class="ps-4 text-muted small">#${m.id}</td>
          <td class="small text-nowrap">${escaparHTML(m.fecha_hora)}</td>
          <td>
            <span class="codigo-pill me-1">${escaparHTML(m.producto_codigo)}</span>
            <span class="fw-semibold">${escaparHTML(m.producto_nombre)}</span>
          </td>
          <td class="text-center">${tipoBadge}</td>
          <td class="text-center fw-bold ${colorCantidad}">${signo}${m.cantidad}</td>
          <td>${escaparHTML(m.motivo)}</td>
          <td class="pe-4 small text-muted"><i class="bi bi-person-fill me-1"></i>${escaparHTML(m.usuario_nombre)}</td>
        </tr>
      `;
    })
    .join("");
}

// ==================== MODALES Y ACCIONES CRUD ====================

function abrirModalMovimiento(codigo, nombre, stockActual, tipoPorDefecto = "entrada") {
  document.getElementById("mov-codigo").value = codigo;
  document.getElementById("mov-stock-actual-num").value = stockActual;
  document.getElementById("mov-badge-codigo").textContent = codigo;
  document.getElementById("mov-producto-nombre").textContent = nombre;
  document.getElementById("mov-stock-actual-texto").textContent = stockActual;

  document.getElementById("mov-tipo").value = tipoPorDefecto;
  document.getElementById("mov-cantidad").value = 1;
  document.getElementById("mov-motivo").value = tipoPorDefecto === "entrada" ? "Compra a proveedor" : "";

  actualizarPreviewMovimiento();
  modalMovimiento.show();
}

function actualizarPreviewMovimiento() {
  const stockActual = parseInt(document.getElementById("mov-stock-actual-num").value || "0", 10);
  const tipo = document.getElementById("mov-tipo").value;
  const cantidad = parseInt(document.getElementById("mov-cantidad").value || "0", 10);

  const previewBox = document.getElementById("mov-preview-box");
  const resultanteSpan = document.getElementById("mov-stock-resultante");
  const header = document.getElementById("modal-mov-header");
  const btnConfirmar = document.getElementById("btn-confirmar-movimiento");

  if (tipo === "entrada") {
    header.className = "modal-header bg-success text-white";
    btnConfirmar.className = "btn btn-success fw-semibold";
  } else {
    header.className = "modal-header bg-warning text-dark";
    btnConfirmar.className = "btn btn-warning fw-semibold";
  }

  const resultante = tipo === "entrada" ? stockActual + cantidad : stockActual - cantidad;

  if (resultante < 0) {
    previewBox.className = "alert alert-danger mt-3 mb-0 py-2 d-flex justify-content-between align-items-center";
    resultanteSpan.textContent = `${resultante} (Stock insuficiente)`;
    btnConfirmar.disabled = true;
  } else {
    previewBox.className = "alert alert-secondary mt-3 mb-0 py-2 d-flex justify-content-between align-items-center";
    resultanteSpan.textContent = `${resultante} unidad${resultante === 1 ? "" : "es"}`;
    btnConfirmar.disabled = cantidad <= 0;
  }
}

async function manejarCrearProducto(event) {
  event.preventDefault();
  const btn = document.getElementById("btn-guardar-nuevo");
  btn.disabled = true;

  const payload = {
    codigo: document.getElementById("nuevo-codigo").value.trim().toUpperCase(),
    nombre: document.getElementById("nuevo-nombre").value.trim(),
    categoria: document.getElementById("nuevo-categoria").value.trim(),
    precio: parseFloat(document.getElementById("nuevo-precio").value),
    stock_actual: parseInt(document.getElementById("nuevo-stock").value, 10),
    stock_minimo: parseInt(document.getElementById("nuevo-minimo").value, 10),
  };

  try {
    await apiFetch("/productos", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    modalNuevoProducto.hide();
    document.getElementById("form-nuevo-producto").reset();
    mostrarToast(`Producto ${payload.codigo} creado correctamente.`);
    await cargarTodo();
  } catch (error) {
    mostrarToast(error.message, "danger");
  } finally {
    btn.disabled = false;
  }
}

function abrirModalEditar(codigo) {
  const prod = state.productos.find((p) => p.codigo === codigo);
  if (!prod) return;

  document.getElementById("editar-codigo").value = prod.codigo;
  document.getElementById("editar-nombre").value = prod.nombre;
  document.getElementById("editar-categoria").value = prod.categoria;
  document.getElementById("editar-precio").value = prod.precio;
  document.getElementById("editar-minimo").value = prod.stock_minimo;

  modalEditarProducto.show();
}

async function manejarEditarProducto(event) {
  event.preventDefault();
  const btn = document.getElementById("btn-guardar-edicion");
  btn.disabled = true;

  const codigo = document.getElementById("editar-codigo").value;
  const payload = {
    nombre: document.getElementById("editar-nombre").value.trim(),
    categoria: document.getElementById("editar-categoria").value.trim(),
    precio: parseFloat(document.getElementById("editar-precio").value),
    stock_minimo: parseInt(document.getElementById("editar-minimo").value, 10),
  };

  try {
    await apiFetch(`/productos/${encodeURIComponent(codigo)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    modalEditarProducto.hide();
    mostrarToast(`Producto ${codigo} actualizado.`);
    await cargarTodo();
  } catch (error) {
    mostrarToast(error.message, "danger");
  } finally {
    btn.disabled = false;
  }
}

async function manejarConfirmarMovimiento(event) {
  event.preventDefault();
  const btn = document.getElementById("btn-confirmar-movimiento");
  btn.disabled = true;

  const codigo = document.getElementById("mov-codigo").value;
  const payload = {
    tipo: document.getElementById("mov-tipo").value,
    cantidad: parseInt(document.getElementById("mov-cantidad").value, 10),
    motivo: document.getElementById("mov-motivo").value.trim(),
    usuario_nombre: state.usuario ? state.usuario.nombre : "Operador",
  };

  try {
    await apiFetch(`/productos/${encodeURIComponent(codigo)}/movimientos`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    modalMovimiento.hide();
    mostrarToast(`Movimiento de ${payload.tipo} registrado para ${codigo}.`);
    await cargarTodo();
  } catch (error) {
    mostrarToast(error.message, "danger");
  } finally {
    btn.disabled = false;
  }
}

function abrirModalBaja(codigo, nombre) {
  document.getElementById("baja-codigo").value = codigo;
  document.getElementById("baja-nombre-producto").textContent = `${codigo} - ${nombre}`;
  modalConfirmarBaja.show();
}

async function ejecutarBajaLogica() {
  const btn = document.getElementById("btn-ejecutar-baja");
  const codigo = document.getElementById("baja-codigo").value;
  btn.disabled = true;

  try {
    const resp = await apiFetch(`/productos/${encodeURIComponent(codigo)}/desactivar`, {
      method: "PATCH",
    });
    modalConfirmarBaja.hide();
    mostrarToast(resp.mensaje || "Producto dado de baja.");
    await cargarTodo();
  } catch (error) {
    mostrarToast(error.message, "danger");
  } finally {
    btn.disabled = false;
  }
}

// ==================== INICIALIZACIÓN DE EVENTOS ====================

document.addEventListener("DOMContentLoaded", () => {
  modalNuevoProducto = new bootstrap.Modal(document.getElementById("modalNuevoProducto"));
  modalEditarProducto = new bootstrap.Modal(document.getElementById("modalEditarProducto"));
  modalMovimiento = new bootstrap.Modal(document.getElementById("modalMovimiento"));
  modalConfirmarBaja = new bootstrap.Modal(document.getElementById("modalConfirmarBaja"));

  // Recuperar sesión previa si existe
  const sesionGuardada = sessionStorage.getItem("stock_usuario");
  if (sesionGuardada) {
    try {
      iniciarVistaAplicacion(JSON.parse(sesionGuardada));
    } catch {
      sessionStorage.removeItem("stock_usuario");
    }
  }

  // Login y botones demo
  document.getElementById("form-login").addEventListener("submit", manejarLogin);
  document.getElementById("btn-logout").addEventListener("click", cerrarSesion);

  document.getElementById("btn-demo-admin").addEventListener("click", () => {
    document.getElementById("login-username").value = "admin";
    document.getElementById("login-password").value = "admin123";
    document.getElementById("form-login").requestSubmit();
  });

  document.getElementById("btn-demo-operador").addEventListener("click", () => {
    document.getElementById("login-username").value = "vendedor";
    document.getElementById("login-password").value = "ventas123";
    document.getElementById("form-login").requestSubmit();
  });

  // Dashboard
  document.getElementById("btn-refresh-dashboard").addEventListener("click", cargarDashboard);

  // Filtros de inventario
  let timerBusqueda = null;
  document.getElementById("filtro-buscar").addEventListener("input", () => {
    clearTimeout(timerBusqueda);
    timerBusqueda = setTimeout(cargarProductos, 250);
  });
  document.getElementById("filtro-categoria").addEventListener("change", cargarProductos);
  document.getElementById("filtro-solo-alertas").addEventListener("change", cargarProductos);

  // Filtros de movimientos
  document.getElementById("btn-filtrar-movimientos").addEventListener("click", () => {
    const codigo = document.getElementById("filtro-mov-codigo").value;
    cargarMovimientos(codigo);
  });
  document.getElementById("btn-limpiar-movimientos").addEventListener("click", () => {
    document.getElementById("filtro-mov-codigo").value = "";
    cargarMovimientos("");
  });

  // Formularios modales
  document.getElementById("form-nuevo-producto").addEventListener("submit", manejarCrearProducto);
  document.getElementById("form-editar-producto").addEventListener("submit", manejarEditarProducto);
  document.getElementById("form-movimiento").addEventListener("submit", manejarConfirmarMovimiento);
  document.getElementById("btn-ejecutar-baja").addEventListener("click", ejecutarBajaLogica);

  // Vista previa en vivo del movimiento
  document.getElementById("mov-tipo").addEventListener("change", actualizarPreviewMovimiento);
  document.getElementById("mov-cantidad").addEventListener("input", actualizarPreviewMovimiento);
  document.querySelectorAll(".preset-motivo").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("mov-motivo").value = btn.dataset.motivo;
    });
  });

  // Delegación de eventos en tablas dinámicas
  document.getElementById("tabla-alertas-body").addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-reponer-rapido");
    if (btn) {
      abrirModalMovimiento(btn.dataset.codigo, btn.dataset.nombre, parseInt(btn.dataset.stock, 10), "entrada");
    }
  });

  document.getElementById("tabla-productos-body").addEventListener("click", (e) => {
    const btnMov = e.target.closest(".btn-mov-prod");
    if (btnMov) {
      abrirModalMovimiento(btnMov.dataset.codigo, btnMov.dataset.nombre, parseInt(btnMov.dataset.stock, 10), "entrada");
      return;
    }

    const btnEdit = e.target.closest(".btn-editar-prod");
    if (btnEdit) {
      abrirModalEditar(btnEdit.dataset.codigo);
      return;
    }

    const btnBaja = e.target.closest(".btn-baja-prod");
    if (btnBaja) {
      abrirModalBaja(btnBaja.dataset.codigo, btnBaja.dataset.nombre);
    }
  });
});