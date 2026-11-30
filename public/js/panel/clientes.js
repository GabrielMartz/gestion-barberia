/* ============================================================
   Panel · Clientes (fichas e historial)
   ============================================================ */
import {
  $, api, enviar, avisar, escapar, fechaCorta, dinero, ESTADOS,
  estadoVacio, esqueleto, errorCarga, mostrarError, ocultarError, conBoton, enlaceWhatsApp
} from './comun.js';

const lista = $('clientes-lista');
const dialogo = $('dialogo-cliente');
const form = $('form-cliente');
const errorForm = $('cliente-error');

let clientes = [];
let editandoId = null;
let iniciado = false;
let temporizador;

function fila(c) {
  return `
    <li>
      <button type="button" data-cliente="${c.id}" class="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-4 text-left transition-colors hover:bg-white/[0.02] md:grid-cols-[1fr_160px_90px_130px]">
        <span class="min-w-0">
          <span class="block truncate font-medium">${escapar(c.nombre)}</span>
          ${c.notas ? `<span class="block truncate text-sm text-mute">${escapar(c.notas)}</span>` : ''}
        </span>
        <span class="order-3 font-mono text-sm text-mute md:order-none">${escapar(c.telefono) || '<span class="text-faint">—</span>'}</span>
        <span class="order-2 text-right font-mono text-sm md:order-none">${c.visitas}<span class="text-faint md:hidden"> visitas</span></span>
        <span class="order-4 text-right text-sm text-mute md:order-none">${c.ultimaVisita ? fechaCorta(c.ultimaVisita) : '<span class="text-faint">Sin visitas</span>'}</span>
      </button>
    </li>`;
}

async function cargar() {
  const q = $('clientes-buscar').value.trim();
  lista.innerHTML = esqueleto();
  try {
    clientes = await api(`/api/clientes?q=${encodeURIComponent(q)}`);
    lista.innerHTML = clientes.length
      ? clientes.map(fila).join('')
      : q
        ? estadoVacio('Sin resultados', `Ningún cliente coincide con «${escapar(q)}».`)
        : estadoVacio('Todavía no hay clientes', 'Se crean solos cuando agendás un turno, o cargalos acá.',
            '<button type="button" data-accion="nuevo-cliente" class="btn-brasa mt-6">Nuevo cliente</button>');
  } catch {
    lista.innerHTML = errorCarga('clientes');
  }
}

function pintarHistorial(c) {
  const contenedor = $('cliente-historial');
  if (!c) return (contenedor.innerHTML = '');
  const whatsapp = enlaceWhatsApp(c.telefono, `Hola ${c.nombre.split(' ')[0]}, `);
  contenedor.innerHTML = `
    <div class="grid grid-cols-2 gap-3">
      <div class="rounded-2xl border border-line bg-card p-4"><p class="etiqueta text-mute">Visitas</p><p class="mt-1 font-display text-4xl font-extrabold">${c.visitas}</p></div>
      <div class="rounded-2xl border border-line bg-card p-4"><p class="etiqueta text-mute">Cancelaciones</p><p class="mt-1 font-display text-4xl font-extrabold ${c.cancelaciones ? 'text-[#e9b44c]' : ''}">${c.cancelaciones}</p></div>
    </div>
    ${whatsapp ? `<a href="${whatsapp}" target="_blank" rel="noopener" class="btn-vidrio mt-4 w-full">Escribir por WhatsApp</a>` : ''}
    <h3 class="etiqueta mt-8 text-mute">Historial</h3>
    ${c.historial.length ? `
      <ul class="mt-3 divide-y divide-line rounded-2xl border border-line">
        ${c.historial.map((h) => `
          <li class="flex items-center justify-between gap-3 px-4 py-3">
            <div class="min-w-0">
              <p class="truncate text-sm">${escapar(h.servicio)}</p>
              <p class="font-mono text-xs text-mute">${fechaCorta(h.fecha)} · ${h.hora}</p>
            </div>
            <div class="shrink-0 text-right">
              <p class="font-mono text-sm">${dinero.format(h.precio)}</p>
              <p class="flex items-center justify-end gap-1.5 text-xs text-mute"><span class="size-1.5 rounded-full ${ESTADOS[h.estado].punto}"></span>${ESTADOS[h.estado].nombre}</p>
            </div>
          </li>`).join('')}
      </ul>` : '<p class="mt-3 text-sm text-faint">Todavía no tiene turnos.</p>'}`;
}

/* Abre la ficha (también se usa desde el detalle de un turno en la agenda) */
export async function abrirFicha(id = null) {
  iniciar();
  editandoId = id;
  form.reset();
  ocultarError(errorForm);
  pintarHistorial(null);
  $('titulo-cliente').textContent = id ? 'Ficha' : 'Nuevo cliente';
  $('btn-guardar-cliente').textContent = id ? 'Guardar cambios' : 'Crear cliente';
  dialogo.showModal();

  if (!id) return form.nombre.focus();
  try {
    const c = await api(`/api/clientes/${id}`);
    form.nombre.value = c.nombre;
    form.telefono.value = c.telefono;
    form.notas.value = c.notas;
    pintarHistorial(c);
  } catch (error) {
    mostrarError(errorForm, error.message);
  }
}

async function guardar(evento) {
  evento.preventDefault();
  const datos = {
    nombre: form.nombre.value.trim(),
    telefono: form.telefono.value.trim(),
    notas: form.notas.value.trim()
  };
  if (datos.nombre.length < 2) return mostrarError(errorForm, 'Escribí el nombre del cliente.', form.nombre);

  await conBoton($('btn-guardar-cliente'), async () => {
    try {
      await (editandoId
        ? enviar(`/api/clientes/${editandoId}`, 'PUT', datos)
        : enviar('/api/clientes', 'POST', datos));
      avisar(editandoId ? 'Ficha actualizada' : 'Cliente creado');
      dialogo.close();
      if (location.hash === '#clientes') await cargar();
    } catch (error) {
      mostrarError(errorForm, error.message);
    }
  });
}

export function iniciar() {
  if (iniciado) return;
  iniciado = true;

  form.addEventListener('submit', guardar);
  $('clientes-buscar').addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(cargar, 250);
  });
  document.querySelector('[data-vista="clientes"]').addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (!boton) return;
    if (boton.dataset.accion === 'nuevo-cliente') abrirFicha();
    if (boton.dataset.reintentar === 'clientes') cargar();
    if (boton.dataset.cliente) abrirFicha(Number(boton.dataset.cliente));
  });
}

export function mostrar() {
  cargar();
}
