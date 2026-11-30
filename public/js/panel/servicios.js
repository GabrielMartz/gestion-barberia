/* ============================================================
   Panel · Servicios (catálogo)
   ============================================================ */
import {
  $, api, enviar, avisar, escapar, dinero, confirmar,
  estadoVacio, esqueleto, errorCarga, mostrarError, ocultarError, conBoton
} from './comun.js';

const lista = $('lista');
const dialogoForm = $('dialogo-form');
const form = $('form');
const errorForm = $('form-error');

let servicios = [];
let orden = 'id';
let editandoId = null;

/* ---------- Render ---------- */
function filaServicio(s) {
  const acciones = `
      <div class="order-4 flex justify-end gap-1 md:order-none">
        <button type="button" data-editar="${s.id}" class="grid size-11 place-items-center rounded-xl text-mute transition-colors hover:bg-white/5 hover:text-ink" aria-label="Editar ${escapar(s.nombre)}">
          <svg viewBox="0 0 20 20" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z"/></svg>
        </button>
        <button type="button" data-baja="${s.id}" class="grid size-11 place-items-center rounded-xl text-mute transition-colors hover:bg-pole-red/10 hover:text-pole-red" aria-label="Dar de baja ${escapar(s.nombre)}">
          <svg viewBox="0 0 20 20" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3.5 6h13M8 9v5M12 9v5M5 6l1 11h8l1-11M7.5 6V3.5h5V6"/></svg>
        </button>
      </div>`;

  return `
    <li class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-white/[0.02] md:grid-cols-[1fr_110px_140px_112px]">
      <div class="min-w-0">
        <p class="truncate font-medium">${escapar(s.nombre)}</p>
        <p class="truncate text-sm text-mute">${escapar(s.descripcion) || '<span class="text-faint">Sin descripción</span>'}</p>
      </div>
      <span class="etiqueta order-3 text-mute md:order-none">${s.duracionMin} min</span>
      <span class="order-2 text-right font-mono md:order-none">${dinero.format(s.precio)}</span>
      ${acciones}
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
      '<button type="button" data-accion="nuevo-servicio" class="btn-brasa mt-6">Crear servicio</button>');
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
  lista.innerHTML = esqueleto();
  try {
    servicios = await api('/api/servicios');
    pintar();
  } catch {
    lista.innerHTML = errorCarga('servicios');
  }
}

/* ---------- Formulario ---------- */
function abrirFormulario(servicio = null) {
  editandoId = servicio?.id ?? null;
  form.reset();
  ocultarError(errorForm);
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

async function guardar(evento) {
  evento.preventDefault();
  const datos = {
    nombre: form.nombre.value.trim(),
    descripcion: form.descripcion.value.trim(),
    duracionMin: Number(form.duracionMin.value),
    precio: Number(form.precio.value)
  };

  /* Validación en el cliente con los mismos criterios que el servidor */
  if (datos.nombre.length < 3) return mostrarError(errorForm, 'El nombre debe tener al menos 3 caracteres.', form.nombre);
  if (!Number.isInteger(datos.duracionMin) || datos.duracionMin <= 0) return mostrarError(errorForm, 'La duración debe ser un número entero de minutos.', form.duracionMin);
  if (form.precio.value === '' || !Number.isFinite(datos.precio) || datos.precio < 0) return mostrarError(errorForm, 'Ingresá un precio válido.', form.precio);

  await conBoton($('btn-guardar'), async () => {
    try {
      if (editandoId) {
        await enviar(`/api/servicios/${editandoId}`, 'PUT', datos);
        avisar('Cambios guardados');
      } else {
        await enviar('/api/servicios', 'POST', datos);
        avisar('Servicio creado');
      }
      dialogoForm.close();
      await cargar();
    } catch (error) {
      mostrarError(errorForm, error.message);
    }
  });
}

async function darDeBaja(servicio) {
  const ok = await confirmar({
    titulo: `¿Dar de baja «${servicio.nombre}»?`,
    texto: 'Deja de aparecer en la carta y al agendar. Queda guardado en el historial para no romper los turnos anteriores.',
    boton: 'Dar de baja'
  });
  if (!ok) return;
  try {
    await enviar(`/api/servicios/${servicio.id}`, 'DELETE');
    avisar('Servicio dado de baja');
    await cargar();
  } catch (error) {
    avisar(error.message, 'error');
  }
}

/* ---------- Módulo ---------- */
export function iniciar() {
  form.addEventListener('submit', guardar);
  form.precio.addEventListener('input', actualizarVistaPrecio);
  form.addEventListener('click', (e) => {
    const rapido = e.target.closest('[data-duracion]');
    if (rapido) form.duracionMin.value = rapido.dataset.duracion;
  });
  $('buscar').addEventListener('input', pintar);

  document.querySelector('[data-vista="servicios"]').addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (!boton) return;
    if (boton.dataset.accion === 'nuevo-servicio') abrirFormulario();
    if (boton.dataset.reintentar === 'servicios') cargar();
    if (boton.dataset.editar) abrirFormulario(servicios.find((s) => s.id === Number(boton.dataset.editar)));
    if (boton.dataset.baja) darDeBaja(servicios.find((s) => s.id === Number(boton.dataset.baja)));
    if (boton.dataset.orden) {
      orden = boton.dataset.orden;
      document.querySelectorAll('[data-orden]').forEach((b) => b.setAttribute('aria-pressed', String(b === boton)));
      pintar();
    }
  });

  /* Atajo: «n» abre un servicio nuevo (solo en esta sección) */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'n' && !e.metaKey && !e.ctrlKey && location.hash === '#servicios' &&
        !document.querySelector('dialog[open]') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      abrirFormulario();
    }
  });
}

export function mostrar() {
  cargar();
}
