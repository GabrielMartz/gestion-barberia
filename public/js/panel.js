/* ============================================================
   Panel de gestión · CRUD de servicios contra /api/servicios
   ============================================================ */
'use strict';

const dinero = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

const $ = (id) => document.getElementById(id);
const lista = $('lista');
const dialogoForm = $('dialogo-form');
const dialogoBaja = $('dialogo-baja');
const form = $('form');
const errorForm = $('form-error');

let servicios = [];
let orden = 'id';
let editandoId = null;
let bajaId = null;

function escapar(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

/* ---------- API ---------- */
async function api(ruta, opciones = {}) {
  const respuesta = await fetch(ruta, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', ...(opciones.headers || {}) }
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || 'No se pudo completar la operación.');
  return datos;
}

/* ---------- Avisos ---------- */
function avisar(mensaje, tipo = 'ok') {
  const aviso = document.createElement('div');
  const color = tipo === 'ok' ? 'bg-ok' : 'bg-pole-red';
  aviso.className = 'vidrio pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 text-sm transition-all duration-500 ease-out-expo translate-y-4 opacity-0';
  aviso.innerHTML = `<span class="size-2 shrink-0 rounded-full ${color}"></span>${escapar(mensaje)}`;
  $('avisos').append(aviso);
  requestAnimationFrame(() => aviso.classList.remove('translate-y-4', 'opacity-0'));
  setTimeout(() => {
    aviso.classList.add('opacity-0');
    setTimeout(() => aviso.remove(), 500);
  }, 3200);
}

/* ---------- Estado del sistema ---------- */
async function comprobarEstado() {
  let html;
  try {
    const salud = await fetch('/api/salud').then((r) => r.json());
    html = salud.ok
      ? ['bg-ok', 'Base de datos conectada']
      : ['bg-ember', 'Base de datos sin conexión'];
  } catch {
    html = ['bg-pole-red', 'Servidor fuera de línea'];
  }
  $('estado-panel-largo').innerHTML = `<span class="size-2 rounded-full ${html[0]}"></span> ${html[1]}`;
  $('estado-panel').innerHTML = `<span class="size-2 rounded-full ${html[0]}"></span><span class="sr-only">${html[1]}</span>`;
}

/* ---------- Render ---------- */
function filaServicio(s) {
  return `
    <li class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-white/[0.02] md:grid-cols-[1fr_110px_140px_112px]">
      <div class="min-w-0">
        <p class="truncate font-medium">${escapar(s.nombre)}</p>
        <p class="truncate text-sm text-mute">${escapar(s.descripcion) || '<span class="text-faint">Sin descripción</span>'}</p>
      </div>
      <span class="etiqueta order-3 text-mute md:order-none">${s.duracionMin} min</span>
      <span class="order-2 text-right font-mono md:order-none">${dinero.format(s.precio)}</span>
      <div class="order-4 flex justify-end gap-1 md:order-none">
        <button type="button" data-editar="${s.id}" class="grid size-11 place-items-center rounded-xl text-mute transition-colors hover:bg-white/5 hover:text-ink" aria-label="Editar ${escapar(s.nombre)}">
          <svg viewBox="0 0 20 20" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z"/></svg>
        </button>
        <button type="button" data-baja="${s.id}" class="grid size-11 place-items-center rounded-xl text-mute transition-colors hover:bg-pole-red/10 hover:text-pole-red" aria-label="Dar de baja ${escapar(s.nombre)}">
          <svg viewBox="0 0 20 20" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3.5 6h13M8 9v5M12 9v5M5 6l1 11h8l1-11M7.5 6V3.5h5V6"/></svg>
        </button>
      </div>
    </li>`;
}

function estadoVacio(titulo, texto, accion = '') {
  return `
    <li class="flex flex-col items-center px-6 py-16 text-center">
      <svg viewBox="0 0 48 48" class="size-12 text-faint" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 36 36 12M12 12l24 24"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="36" r="6"/></svg>
      <p class="mt-4 font-medium">${titulo}</p>
      <p class="mt-1 max-w-xs text-sm text-mute">${texto}</p>
      ${accion}
    </li>`;
}

function pintar() {
  const termino = $('buscar').value.trim().toLowerCase();
  const visibles = servicios
    .filter((s) => s.nombre.toLowerCase().includes(termino))
    .sort((a, b) => orden === 'precio' ? b.precio - a.precio
      : orden === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es')
      : b.id - a.id);

  if (!servicios.length) {
    lista.innerHTML = estadoVacio('Todavía no hay servicios', 'Cargá el primero y aparecerá en la carta de la página principal.',
      '<button type="button" data-accion="nuevo" class="btn-brasa mt-6">Crear servicio</button>');
  } else if (!visibles.length) {
    lista.innerHTML = estadoVacio('Sin resultados', `Ningún servicio coincide con «${escapar(termino)}».`);
  } else {
    lista.innerHTML = visibles.map(filaServicio).join('');
  }

  const n = servicios.length;
  $('kpi-total').textContent = n;
  $('kpi-precio').textContent = n ? dinero.format(servicios.reduce((a, s) => a + s.precio, 0) / n) : '—';
  $('kpi-duracion').textContent = n ? `${Math.round(servicios.reduce((a, s) => a + s.duracionMin, 0) / n)} min` : '—';
}

async function cargar() {
  lista.innerHTML = Array.from({ length: 4 }, () => `
    <li class="px-5 py-5"><div class="h-4 w-1/3 animate-pulse rounded bg-white/5"></div><div class="mt-2 h-3 w-1/2 animate-pulse rounded bg-white/5"></div></li>`).join('');
  try {
    servicios = await api('/api/servicios');
    pintar();
  } catch {
    lista.innerHTML = estadoVacio('No pudimos leer los servicios',
      'Revisá que PostgreSQL esté encendido y que los datos de <span class="font-mono">.env</span> sean correctos.',
      '<button type="button" data-accion="reintentar" class="btn-vidrio mt-6">Reintentar</button>');
  }
}

/* ---------- Formulario ---------- */
function abrirFormulario(servicio = null) {
  editandoId = servicio?.id ?? null;
  form.reset();
  errorForm.classList.add('hidden');
  $('titulo-form').textContent = servicio ? 'Editar servicio' : 'Nuevo servicio';
  $('btn-guardar').textContent = servicio ? 'Guardar cambios' : 'Crear servicio';
  if (servicio) {
    form.nombre.value = servicio.nombre;
    form.descripcion.value = servicio.descripcion;
    form.duracionMin.value = servicio.duracionMin;
    form.precio.value = servicio.precio;
  }
  actualizarVistaPrecio();
  dialogoForm.showModal();
  form.nombre.focus();
}

function actualizarVistaPrecio() {
  const v = Number(form.precio.value);
  $('f-precio-vista').textContent = form.precio.value && Number.isFinite(v) ? dinero.format(v) : '';
}

function mostrarError(mensaje, campo) {
  errorForm.textContent = mensaje;
  errorForm.classList.remove('hidden');
  campo?.focus();
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const datos = {
    nombre: form.nombre.value.trim(),
    descripcion: form.descripcion.value.trim(),
    duracionMin: Number(form.duracionMin.value),
    precio: Number(form.precio.value)
  };

  /* Validación en el cliente con los mismos criterios que el servidor */
  if (datos.nombre.length < 3) return mostrarError('El nombre debe tener al menos 3 caracteres.', form.nombre);
  if (!Number.isInteger(datos.duracionMin) || datos.duracionMin <= 0) return mostrarError('La duración debe ser un número entero de minutos.', form.duracionMin);
  if (form.precio.value === '' || !Number.isFinite(datos.precio) || datos.precio < 0) return mostrarError('Ingresá un precio válido.', form.precio);

  const boton = $('btn-guardar');
  boton.disabled = true;
  try {
    if (editandoId) {
      await api(`/api/servicios/${editandoId}`, { method: 'PUT', body: JSON.stringify(datos) });
      avisar('Cambios guardados');
    } else {
      await api('/api/servicios', { method: 'POST', body: JSON.stringify(datos) });
      avisar('Servicio creado');
    }
    dialogoForm.close();
    await cargar();
  } catch (error) {
    mostrarError(error.message);
  } finally {
    boton.disabled = false;
  }
});

form.precio.addEventListener('input', actualizarVistaPrecio);
form.addEventListener('click', (e) => {
  const rapido = e.target.closest('[data-duracion]');
  if (rapido) form.duracionMin.value = rapido.dataset.duracion;
});

/* ---------- Baja ---------- */
$('btn-confirmar-baja').addEventListener('click', async () => {
  const boton = $('btn-confirmar-baja');
  boton.disabled = true;
  try {
    await api(`/api/servicios/${bajaId}`, { method: 'DELETE' });
    dialogoBaja.close();
    avisar('Servicio dado de baja');
    await cargar();
  } catch (error) {
    dialogoBaja.close();
    avisar(error.message, 'error');
  } finally {
    boton.disabled = false;
  }
});

/* ---------- Eventos generales ---------- */
document.addEventListener('click', (e) => {
  const objetivo = e.target.closest('button');
  if (!objetivo) return;

  if (objetivo.matches('[data-cerrar]')) objetivo.closest('dialog').close();
  if (objetivo.id === 'btn-nuevo' || objetivo.dataset.accion === 'nuevo') abrirFormulario();
  if (objetivo.dataset.accion === 'reintentar') cargar();

  if (objetivo.dataset.editar) {
    abrirFormulario(servicios.find((s) => s.id === Number(objetivo.dataset.editar)));
  }
  if (objetivo.dataset.baja) {
    const s = servicios.find((x) => x.id === Number(objetivo.dataset.baja));
    bajaId = s.id;
    $('baja-nombre').textContent = `«${s.nombre}»`;
    dialogoBaja.showModal();
  }
  if (objetivo.dataset.orden) {
    orden = objetivo.dataset.orden;
    document.querySelectorAll('[data-orden]').forEach((b) => b.setAttribute('aria-pressed', String(b === objetivo)));
    pintar();
  }
});

/* Cerrar diálogos al hacer clic en el fondo */
for (const dialogo of [dialogoForm, dialogoBaja]) {
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
}

$('buscar').addEventListener('input', pintar);

/* Atajo: «n» abre un servicio nuevo */
document.addEventListener('keydown', (e) => {
  if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !document.querySelector('dialog[open]') &&
      !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    e.preventDefault();
    abrirFormulario();
  }
});

comprobarEstado();
cargar();
