/* ============================================================
   Panel · Agenda del día
   ------------------------------------------------------------
   - Tu jornada de arriba hacia abajo; lo que queda fuera de
     horario aparece rayado.
   - Tocar un espacio libre abre «Nuevo turno» con esa hora.
   - Tocar un turno abre el detalle: confirmar, cobrar, reprogramar,
     cancelar o avisar por WhatsApp.
   - Cobrar marca el turno como atendido y lo suma a la caja.
   ============================================================ */
import {
  $, api, enviar, avisar, escapar, dinero, sesion, confirmar,
  aMin, aHora, fechaISO, sumarDias, fechaLarga, fechaCorta,
  mostrarError, ocultarError, conBoton, enlaceWhatsApp, ESTADOS, METODOS, estadoVacio
} from './comun.js';
import { abrirFicha } from './clientes.js';

const PX_POR_MIN = 1.6;
const PASO_MIN = 15;

const grilla = $('agenda-grilla');
const dialogoTurno = $('dialogo-turno');
const dialogoDetalle = $('dialogo-detalle');
const formTurno = $('form-turno');
const errorTurno = $('turno-error');

let fecha = fechaISO();
let servicios = [];
let citas = [];
let editandoId = null;      /* id del turno que se reprograma, o null si es nuevo */
let clienteElegido = null;  /* { id, nombre, telefono } */
let detalleId = null;
let iniciado = false;

const finDe = (c) => aMin(c.hora) + c.duracionMin;

/* ---------- Carga ---------- */
async function cargar() {
  $('agenda-fecha').value = fecha;
  $('agenda-fecha-larga').textContent = fecha === fechaISO() ? `${fechaLarga(fecha)} · hoy` : fechaLarga(fecha);
  grilla.innerHTML = '<div class="h-96 animate-pulse bg-white/[0.02]"></div>';
  try {
    [servicios, { citas }] = await Promise.all([api('/api/servicios'), api(`/api/citas?fecha=${fecha}`)]);
    pintar();
  } catch {
    grilla.innerHTML = estadoVacio('No pudimos leer la agenda',
      'Revisá que PostgreSQL esté encendido y que los datos de <span class="font-mono">.env</span> sean correctos.',
      '<button type="button" data-reintentar="agenda" class="btn-vidrio mt-6">Reintentar</button>', 'div');
  }
}

/* ---------- Render ---------- */
function pintarIndicadores() {
  const activas = citas.filter((c) => c.estado !== 'cancelada');
  $('ag-kpi-turnos').textContent = activas.length;
  $('ag-kpi-pendientes').textContent = citas.filter((c) => c.estado === 'pendiente').length;
  $('ag-kpi-cobrado').textContent = dinero.format(citas.reduce((a, c) => a + (c.pago?.monto || 0), 0));
  $('ag-kpi-porcobrar').textContent = dinero.format(
    citas.filter((c) => c.estado === 'pendiente' || c.estado === 'confirmada').reduce((a, c) => a + c.precio, 0)
  );
}

function bloqueTurno(c, desde) {
  const estado = ESTADOS[c.estado];
  const alto = c.duracionMin * PX_POR_MIN;
  const compacto = alto < 44;
  return `
    <button type="button" data-turno="${c.id}"
      class="absolute inset-x-1.5 overflow-hidden rounded-lg border-l-[3px] px-3 text-left transition-[filter] hover:brightness-125 focus-visible:z-10 ${estado.bloque} ${compacto ? 'py-0.5' : 'py-1.5'}"
      style="top:${(aMin(c.hora) - desde) * PX_POR_MIN}px;height:${alto - 2}px"
      aria-label="${escapar(`${c.hora} ${c.cliente.nombre}, ${c.servicio.nombre}, ${estado.nombre}`)}">
      <span class="flex items-baseline gap-2 ${compacto ? 'text-[11px]' : 'text-sm'}">
        <span class="font-mono text-[11px] opacity-70">${c.hora}–${aHora(finDe(c))}</span>
        <span class="truncate font-medium">${escapar(c.cliente.nombre)}</span>
        ${compacto ? '' : `<span class="ml-auto hidden shrink-0 font-mono text-[11px] opacity-70 sm:inline">${dinero.format(c.precio)}</span>`}
      </span>
      ${compacto ? '' : `<span class="block truncate text-xs opacity-70">${escapar(c.servicio.nombre)}${c.pago ? ' · cobrado' : ''}${c.notas ? ` · ${escapar(c.notas)}` : ''}</span>`}
    </button>`;
}

function pintar() {
  pintarIndicadores();
  const { horaEntrada, horaSalida } = sesion.usuario;

  /* Rango visible: la jornada (y lo que se salga de ella), en horas enteras */
  let desde = Math.min(aMin(horaEntrada), ...citas.map((c) => aMin(c.hora)));
  let hasta = Math.max(aMin(horaSalida), ...citas.map(finDe));
  desde = Math.floor(desde / 60) * 60;
  hasta = Math.ceil(hasta / 60) * 60;
  const alto = (hasta - desde) * PX_POR_MIN;

  const horas = [];
  for (let m = desde; m <= hasta; m += 60) horas.push(m);

  const fuera = [[desde, aMin(horaEntrada)], [aMin(horaSalida), hasta]].filter(([a, z]) => z > a);
  /* Los cancelados van debajo: si reagendaste ese hueco, se ve el nuevo */
  const ordenadas = [...citas].sort((x, y) => (x.estado === 'cancelada' ? -1 : 0) - (y.estado === 'cancelada' ? -1 : 0));

  const ahora = new Date();
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
  const lineaAhora = fecha === fechaISO() && minAhora >= desde && minAhora <= hasta
    ? `<div class="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-pole-red" style="top:${(minAhora - desde) * PX_POR_MIN}px"><span class="absolute -left-1 -top-[5px] size-2 rounded-full bg-pole-red"></span></div>`
    : '';

  grilla.innerHTML = `
    <div class="grid grid-cols-[56px_minmax(0,1fr)] py-3">
      <div class="relative" style="height:${alto}px">
        ${horas.map((m) => `<span class="absolute right-2 -translate-y-1/2 font-mono text-[10px] text-faint" style="top:${(m - desde) * PX_POR_MIN}px">${aHora(m)}</span>`).join('')}
      </div>
      <div data-columna class="relative cursor-copy border-l border-line" style="height:${alto}px;background-image:repeating-linear-gradient(to bottom, rgba(255,255,255,0.05) 0 1px, transparent 1px ${30 * PX_POR_MIN}px)">
        ${fuera.map(([a, z]) => `<div class="pointer-events-none absolute inset-x-0 bg-black/30 bg-[repeating-linear-gradient(-45deg,rgba(255,255,255,0.025)_0_6px,transparent_6px_12px)]" style="top:${(a - desde) * PX_POR_MIN}px;height:${(z - a) * PX_POR_MIN}px"></div>`).join('')}
        ${ordenadas.map((c) => bloqueTurno(c, desde)).join('')}
        ${lineaAhora}
      </div>
    </div>`;

  grilla.dataset.desde = desde;
}

/* ---------- Detalle del turno ---------- */
function abrirDetalle(id) {
  detalleId = id;
  pintarDetalle();
  if (!dialogoDetalle.open) dialogoDetalle.showModal();
}

function pintarDetalle() {
  const c = citas.find((x) => x.id === detalleId);
  if (!c) return dialogoDetalle.close();
  const estado = ESTADOS[c.estado];
  const abierto = c.estado === 'pendiente' || c.estado === 'confirmada';

  $('detalle-estado').innerHTML = `<span class="size-2 rounded-full ${estado.punto}"></span><span class="text-mute">${estado.nombre}</span>`;

  const recordatorio = enlaceWhatsApp(c.cliente.telefono,
    `Hola ${c.cliente.nombre.split(' ')[0]}, te recuerdo tu turno de ${c.servicio.nombre} el ${fechaLarga(c.fecha).toLowerCase()} a las ${c.hora}. ¿Me confirmás?`);

  const cobro = abierto ? `
    <section class="mt-8 rounded-2xl border border-line bg-card p-4" aria-labelledby="cobro-titulo">
      <h3 id="cobro-titulo" class="etiqueta text-mute">Cobrar y marcar atendido</h3>
      <div class="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Medio de pago">
        ${Object.entries(METODOS).map(([valor, nombre], i) => `
          <label class="cursor-pointer">
            <input type="radio" name="metodo" value="${valor}" class="peer sr-only" ${i === 0 ? 'checked' : ''}>
            <span class="flex h-11 items-center justify-center rounded-xl border border-line-strong text-[13px] text-mute transition-colors peer-checked:border-ember peer-checked:bg-ember/10 peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-ember">${nombre}</span>
          </label>`).join('')}
      </div>
      <div class="relative mt-3">
        <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-faint">$</span>
        <input id="cobro-monto" type="number" inputmode="numeric" min="0" step="500" value="${c.precio}" class="campo pl-7" aria-label="Monto cobrado">
      </div>
      <button type="button" data-cobrar class="btn-brasa mt-3 w-full">Cobrar ${dinero.format(c.precio)}</button>
    </section>` : '';

  const pago = c.pago ? `
    <section class="mt-8 rounded-2xl border border-ok/30 bg-ok/5 p-4">
      <p class="etiqueta text-ok">Cobrado</p>
      <p class="mt-1 font-display text-4xl font-extrabold">${dinero.format(c.pago.monto)}</p>
      <p class="text-sm text-mute">${METODOS[c.pago.metodo]}</p>
      <button type="button" data-anular-cobro class="mt-3 text-sm text-pole-red hover:underline">Anular cobro</button>
    </section>` : '';

  $('detalle-cuerpo').innerHTML = `
    <p class="font-mono text-sm text-mute">${fechaCorta(c.fecha)} · ${c.hora}–${aHora(finDe(c))}</p>
    <h2 id="detalle-cliente" class="titular mt-2 text-5xl">${escapar(c.cliente.nombre)}</h2>
    <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      ${c.cliente.telefono ? `<span class="font-mono text-mute">${escapar(c.cliente.telefono)}</span>` : '<span class="text-faint">Sin teléfono</span>'}
      ${recordatorio && abierto ? `<a href="${recordatorio}" target="_blank" rel="noopener" class="text-ember hover:underline">Recordar por WhatsApp</a>` : ''}
      ${c.cliente.id ? `<button type="button" data-ficha="${c.cliente.id}" class="text-mute underline-offset-2 hover:text-ink hover:underline">Ver ficha</button>` : ''}
    </div>

    <dl class="mt-6 divide-y divide-line rounded-2xl border border-line">
      <div class="flex justify-between gap-4 px-4 py-3"><dt class="text-sm text-mute">Servicio</dt><dd class="text-right text-sm">${escapar(c.servicio.nombre)} · ${c.duracionMin} min</dd></div>
      <div class="flex justify-between gap-4 px-4 py-3"><dt class="text-sm text-mute">Precio</dt><dd class="text-right font-mono text-sm">${dinero.format(c.precio)}</dd></div>
      ${c.notas ? `<div class="px-4 py-3"><dt class="text-sm text-mute">Notas</dt><dd class="mt-1 text-sm">${escapar(c.notas)}</dd></div>` : ''}
    </dl>
    ${cobro}${pago}
    <div class="mt-6 flex flex-wrap gap-2">
      ${c.estado === 'pendiente' ? '<button type="button" data-estado="confirmada" class="btn-vidrio h-10 px-4 text-[13px]">Marcar confirmado</button>' : ''}
      ${c.estado === 'confirmada' ? '<button type="button" data-estado="pendiente" class="btn-vidrio h-10 px-4 text-[13px]">Volver a «por confirmar»</button>' : ''}
      ${abierto ? '<button type="button" data-reprogramar class="btn-vidrio h-10 px-4 text-[13px]">Reprogramar</button>' : ''}
      ${abierto ? '<button type="button" data-estado="cancelada" class="btn h-10 px-4 text-[13px] text-pole-red hover:bg-pole-red/10">Cancelar turno</button>' : ''}
      ${c.estado === 'cancelada' ? '<button type="button" data-estado="pendiente" class="btn-vidrio h-10 px-4 text-[13px]">Reactivar turno</button>' : ''}
    </div>`;
}

async function cambiarEstado(estado) {
  if (estado === 'cancelada') {
    const ok = await confirmar({ titulo: '¿Cancelar este turno?', texto: 'El espacio queda libre para agendar a otro cliente.', boton: 'Cancelar turno' });
    if (!ok) return;
  }
  try {
    await enviar(`/api/citas/${detalleId}/estado`, 'PATCH', { estado });
    avisar(estado === 'cancelada' ? 'Turno cancelado' : estado === 'confirmada' ? 'Turno confirmado' : 'Turno actualizado');
    await recargarYDetalle();
  } catch (error) {
    avisar(error.message, 'error');
  }
}

async function cobrar(boton) {
  const metodo = $('detalle-cuerpo').querySelector('[name="metodo"]:checked')?.value;
  const monto = $('cobro-monto').value;
  await conBoton(boton, async () => {
    try {
      await enviar(`/api/citas/${detalleId}/cobro`, 'POST', { metodo, monto: monto === '' ? undefined : Number(monto) });
      avisar('Cobrado. Turno atendido.');
      await recargarYDetalle();
    } catch (error) {
      avisar(error.message, 'error');
    }
  });
}

async function anularCobro() {
  const ok = await confirmar({ titulo: '¿Anular el cobro?', texto: 'Se quita de la caja y el turno vuelve a «confirmado».', boton: 'Anular cobro' });
  if (!ok) return;
  try {
    await enviar(`/api/citas/${detalleId}/cobro`, 'DELETE');
    avisar('Cobro anulado');
    await recargarYDetalle();
  } catch (error) {
    avisar(error.message, 'error');
  }
}

async function recargarYDetalle() {
  citas = (await api(`/api/citas?fecha=${fecha}`)).citas;
  pintar();
  if (dialogoDetalle.open) pintarDetalle();
}

/* ---------- Formulario de turno ---------- */
function opcionesServicio(seleccionado) {
  return servicios
    .map((s) => `<option value="${s.id}" ${s.id === seleccionado ? 'selected' : ''}>${escapar(s.nombre)} · ${s.duracionMin} min · ${dinero.format(s.precio)}</option>`)
    .join('');
}

function elegirCliente(cliente) {
  clienteElegido = cliente;
  $('t-cliente-elegido').classList.toggle('hidden', !cliente);
  $('t-cliente-elegido').classList.toggle('flex', Boolean(cliente));
  $('t-cliente-buscador').classList.toggle('hidden', Boolean(cliente));
  if (cliente) {
    $('t-cliente-nombre').textContent = cliente.nombre;
    $('t-cliente-detalle').textContent = [cliente.telefono, cliente.visitas ? `${cliente.visitas} visitas` : 'Sin visitas todavía'].filter(Boolean).join(' · ');
  }
  cerrarSugerencias();
}

function cerrarSugerencias() {
  $('t-cliente-sugerencias').classList.add('hidden');
  $('t-cliente-q').setAttribute('aria-expanded', 'false');
}

let temporizador;
function buscarClientes() {
  clearTimeout(temporizador);
  const q = $('t-cliente-q').value.trim();
  if (q.length < 2) return cerrarSugerencias();
  temporizador = setTimeout(async () => {
    try {
      const encontrados = await api(`/api/clientes?q=${encodeURIComponent(q)}`);
      const lista = $('t-cliente-sugerencias');
      lista.innerHTML = encontrados.length
        ? encontrados.slice(0, 8).map((c) => `
            <li role="option" aria-selected="false">
              <button type="button" data-elegir-cliente='${escapar(JSON.stringify(c))}' class="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-white/5">
                <span class="truncate">${escapar(c.nombre)}</span>
                <span class="shrink-0 font-mono text-xs text-faint">${escapar(c.telefono)}</span>
              </button>
            </li>`).join('')
        : '<li class="px-3.5 py-2.5 text-sm text-faint">Sin coincidencias. Cargalo abajo como cliente nuevo.</li>';
      lista.classList.remove('hidden');
      $('t-cliente-q').setAttribute('aria-expanded', 'true');
      /* Si no existe, lo dejamos precargado como cliente nuevo */
      if (!encontrados.length && !/\d/.test(q)) $('t-cliente-nuevo-nombre').value = q;
      if (!encontrados.length && /\d/.test(q)) $('t-cliente-nuevo-tel').value = q;
    } catch {
      cerrarSugerencias();
    }
  }, 220);
}

function actualizarResumen() {
  const s = servicios.find((x) => x.id === Number(formTurno.servicioId.value));
  const hora = formTurno.hora.value;
  $('t-resumen').textContent = s && hora ? `Termina a las ${aHora(aMin(hora) + s.duracionMin)} · ${dinero.format(s.precio)}` : '';
}

function abrirFormulario({ cita = null, hora = '' } = {}) {
  if (!servicios.length) return avisar('Primero cargá al menos un servicio.', 'error');
  editandoId = cita?.id ?? null;
  formTurno.reset();
  ocultarError(errorTurno);

  formTurno.servicioId.innerHTML = opcionesServicio(cita?.servicio.id ?? servicios[0]?.id);
  formTurno.fecha.value = cita?.fecha ?? fecha;
  formTurno.hora.value = cita?.hora ?? hora;
  formTurno.notas.value = cita?.notas ?? '';

  /* Al reprogramar el cliente no cambia */
  $('t-bloque-cliente').classList.toggle('hidden', Boolean(cita));
  $('t-bloque-confirmado').classList.toggle('hidden', Boolean(cita));
  $('titulo-turno').textContent = cita ? 'Reprogramar' : 'Nuevo turno';
  $('btn-guardar-turno').textContent = cita ? 'Guardar cambios' : 'Agendar';
  elegirCliente(null);

  actualizarResumen();
  dialogoTurno.showModal();
  (cita ? formTurno.hora : $('t-cliente-q')).focus();
}

async function guardarTurno(evento) {
  evento.preventDefault();
  ocultarError(errorTurno);
  const datos = {
    servicioId: Number(formTurno.servicioId.value),
    fecha: formTurno.fecha.value,
    hora: formTurno.hora.value,
    notas: formTurno.notas.value.trim()
  };
  if (!datos.fecha) return mostrarError(errorTurno, 'Elegí la fecha.', formTurno.fecha);
  if (!datos.hora) return mostrarError(errorTurno, 'Elegí la hora.', formTurno.hora);

  if (!editandoId) {
    if (clienteElegido) {
      datos.clienteId = clienteElegido.id;
    } else {
      datos.cliente = { nombre: $('t-cliente-nuevo-nombre').value.trim(), telefono: $('t-cliente-nuevo-tel').value.trim() };
      if (datos.cliente.nombre.length < 2) return mostrarError(errorTurno, 'Buscá un cliente o escribí el nombre del nuevo.', $('t-cliente-q'));
    }
    datos.estado = formTurno.confirmado.checked ? 'confirmada' : 'pendiente';
  }

  await conBoton($('btn-guardar-turno'), async () => {
    try {
      const cita = editandoId
        ? await enviar(`/api/citas/${editandoId}`, 'PUT', datos)
        : await enviar('/api/citas', 'POST', datos);
      avisar(editandoId ? 'Turno reprogramado' : 'Turno agendado');
      dialogoTurno.close();
      dialogoDetalle.close();
      fecha = cita.fecha;
      await cargar();
    } catch (error) {
      mostrarError(errorTurno, error.message);
    }
  });
}

/* ---------- Clic en un espacio libre ---------- */
function clicEnColumna(e) {
  const columna = e.target.closest('[data-columna]');
  if (!columna || e.target.closest('[data-turno]')) return;
  const desde = Number(grilla.dataset.desde);
  const y = e.clientY - columna.getBoundingClientRect().top;
  abrirFormulario({ hora: aHora(desde + Math.floor(y / PX_POR_MIN / PASO_MIN) * PASO_MIN) });
}

/* ---------- Módulo ---------- */
export function iniciar() {
  if (iniciado) return;
  iniciado = true;

  formTurno.addEventListener('submit', guardarTurno);
  formTurno.servicioId.addEventListener('change', actualizarResumen);
  formTurno.hora.addEventListener('input', actualizarResumen);
  $('t-cliente-q').addEventListener('input', buscarClientes);
  $('t-cliente-q').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('t-cliente-sugerencias').classList.contains('hidden')) { e.preventDefault(); cerrarSugerencias(); } });
  $('t-cliente-quitar').addEventListener('click', () => { elegirCliente(null); $('t-cliente-q').focus(); });
  $('t-cliente-sugerencias').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-elegir-cliente]');
    if (boton) elegirCliente(JSON.parse(boton.dataset.elegirCliente));
  });

  $('agenda-fecha').addEventListener('change', (e) => { if (e.target.value) { fecha = e.target.value; cargar(); } });

  document.querySelector('[data-vista="agenda"]').addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (boton?.dataset.accion === 'nuevo-turno') return abrirFormulario();
    if (boton?.dataset.reintentar === 'agenda') return cargar();
    if (boton?.dataset.dia !== undefined) {
      fecha = boton.dataset.dia === '0' ? fechaISO() : sumarDias(fecha, Number(boton.dataset.dia));
      return cargar();
    }
    if (boton?.dataset.turno) return abrirDetalle(Number(boton.dataset.turno));
    clicEnColumna(e);
  });

  dialogoDetalle.addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (!boton) return;
    if (boton.dataset.estado) cambiarEstado(boton.dataset.estado);
    if (boton.matches('[data-cobrar]')) cobrar(boton);
    if (boton.matches('[data-anular-cobro]')) anularCobro();
    if (boton.matches('[data-reprogramar]')) abrirFormulario({ cita: citas.find((c) => c.id === detalleId) });
    if (boton.dataset.ficha) { dialogoDetalle.close(); abrirFicha(Number(boton.dataset.ficha)); }
  });

  /* El botón de cobrar muestra el monto que se va a registrar */
  dialogoDetalle.addEventListener('input', (e) => {
    if (e.target.id !== 'cobro-monto') return;
    const v = Number(e.target.value);
    dialogoDetalle.querySelector('[data-cobrar]').textContent = `Cobrar ${dinero.format(Number.isFinite(v) ? v : 0)}`;
  });
}

export function mostrar() {
  cargar();
}
