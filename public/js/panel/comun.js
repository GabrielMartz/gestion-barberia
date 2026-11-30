/* ============================================================
   Panel · utilidades compartidas por todos los módulos
   ============================================================ */

export const dinero = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

export const $ = (id) => document.getElementById(id);

export function escapar(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

export const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
export const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/* Fechas en hora local, siempre como YYYY-MM-DD */
export function fechaISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function sumarDias(iso, dias) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return fechaISO(d);
}
export function fechaLarga(iso) {
  const texto = new Date(`${iso}T12:00:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
export function fechaCorta(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
}

/* ---------- Sesión ---------- */
export const sesion = { usuario: null };

/* Nombre, iniciales y jornada en la barra lateral */
export function pintarUsuario() {
  const { nombre, horaEntrada, horaSalida } = sesion.usuario;
  $('usuario-nombre').textContent = nombre;
  $('usuario-jornada').textContent = `Jornada ${horaEntrada}–${horaSalida}`;
  $('usuario-iniciales').textContent = nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

/* ---------- API ---------- */
export async function api(ruta, opciones = {}) {
  const respuesta = await fetch(ruta, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', ...(opciones.headers || {}) }
  });
  if (respuesta.status === 401) {
    window.location.href = '/ingresar.html';
    throw new Error('La sesión expiró.');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || 'No se pudo completar la operación.');
  return datos;
}

export const enviar = (ruta, metodo, cuerpo) =>
  api(ruta, { method: metodo, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });

/* ---------- Avisos ---------- */
export function avisar(mensaje, tipo = 'ok') {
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

/* ---------- Estados vacíos y de carga ---------- */
export function estadoVacio(titulo, texto, accion = '', etiqueta = 'li') {
  return `
    <${etiqueta} class="flex flex-col items-center px-6 py-16 text-center">
      <svg viewBox="0 0 48 48" class="size-12 text-faint" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 36 36 12M12 12l24 24"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="36" r="6"/></svg>
      <p class="mt-4 font-medium">${titulo}</p>
      <p class="mt-1 max-w-xs text-sm text-mute">${texto}</p>
      ${accion}
    </${etiqueta}>`;
}

export function esqueleto(filas = 4) {
  return Array.from({ length: filas }, () => `
    <li class="px-5 py-5"><div class="h-4 w-1/3 animate-pulse rounded bg-white/5"></div><div class="mt-2 h-3 w-1/2 animate-pulse rounded bg-white/5"></div></li>`).join('');
}

export function errorCarga(accion, etiqueta = 'li') {
  return estadoVacio('No pudimos leer los datos',
    'Revisá que PostgreSQL esté encendido y que los datos de <span class="font-mono">.env</span> sean correctos.',
    `<button type="button" data-reintentar="${accion}" class="btn-vidrio mt-6">Reintentar</button>`, etiqueta);
}

/* ---------- Formularios en diálogo ---------- */
export function mostrarError(elemento, mensaje, campo) {
  elemento.textContent = mensaje;
  elemento.classList.remove('hidden');
  campo?.focus();
}

export function ocultarError(elemento) {
  elemento.classList.add('hidden');
}

/* Desactiva el botón mientras corre la promesa */
export async function conBoton(boton, trabajo) {
  boton.disabled = true;
  try {
    return await trabajo();
  } finally {
    boton.disabled = false;
  }
}

/* Enlace de WhatsApp con mensaje listo (sin API, solo wa.me) */
export function enlaceWhatsApp(telefono, mensaje) {
  const numero = String(telefono || '').replace(/[^\d]/g, '');
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}` : null;
}

export const ESTADOS = {
  pendiente:  { nombre: 'Por confirmar', bloque: 'border-[#e9b44c] bg-[#e9b44c]/12', punto: 'bg-[#e9b44c]' },
  confirmada: { nombre: 'Confirmado',    bloque: 'border-ember bg-ember/14',          punto: 'bg-ember' },
  atendida:   { nombre: 'Atendido',      bloque: 'border-ok bg-ok/10',                punto: 'bg-ok' },
  cancelada:  { nombre: 'Cancelado',     bloque: 'border-line-strong bg-white/[0.03] text-faint line-through', punto: 'bg-faint' }
};

export const METODOS = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta'
};

/* ---------- Confirmación (reemplaza a confirm()) ---------- */
export function confirmar({ titulo, texto, boton }) {
  const dialogo = $('dialogo-confirmar');
  $('confirmar-titulo').textContent = titulo;
  $('confirmar-texto').textContent = texto;
  $('btn-confirmar').textContent = boton;
  dialogo.returnValue = '';
  dialogo.showModal();
  return new Promise((resolver) => {
    const aceptar = () => dialogo.close('si');
    $('btn-confirmar').addEventListener('click', aceptar, { once: true });
    dialogo.addEventListener('close', () => {
      $('btn-confirmar').removeEventListener('click', aceptar);
      resolver(dialogo.returnValue === 'si');
    }, { once: true });
  });
}
