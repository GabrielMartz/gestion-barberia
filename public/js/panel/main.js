/* ============================================================
   Panel · arranque, sesión y navegación entre módulos
   Cada módulo exporta { iniciar, mostrar } y vive en su archivo.
   La sección activa se elige con el hash: #agenda, #caja, …
   ============================================================ */
import { $, api, enviar, sesion, pintarUsuario } from './comun.js';
import * as agenda from './agenda.js';
import * as clientes from './clientes.js';
import * as caja from './caja.js';
import * as servicios from './servicios.js';
import * as ajustes from './ajustes.js';

const MODULOS = { agenda, clientes, caja, servicios, ajustes };
const INICIAL = 'agenda';
const iniciados = new Set();

function navegar() {
  const nombre = MODULOS[location.hash.slice(1)] ? location.hash.slice(1) : INICIAL;
  document.querySelectorAll('[data-vista]').forEach((s) => { s.hidden = s.dataset.vista !== nombre; });
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === nombre) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = `${nombre.charAt(0).toUpperCase() + nombre.slice(1)} · NAVAJA`;

  const modulo = MODULOS[nombre];
  if (!iniciados.has(nombre)) {
    iniciados.add(nombre);
    modulo.iniciar();
  }
  modulo.mostrar();
  window.scrollTo(0, 0);
}

async function comprobarEstado() {
  let estado;
  try {
    const salud = await fetch('/api/salud').then((r) => r.json());
    estado = salud.ok ? ['bg-ok', 'Base de datos conectada'] : ['bg-ember', 'Base de datos sin conexión'];
  } catch {
    estado = ['bg-pole-red', 'Servidor fuera de línea'];
  }
  $('estado-panel-largo').innerHTML = `<span class="size-2 rounded-full ${estado[0]}"></span> ${estado[1]}`;
  $('estado-panel').innerHTML = `<span class="size-2 rounded-full ${estado[0]}"></span><span class="sr-only">${estado[1]}</span>`;
}

/* ---------- Eventos globales ---------- */
document.addEventListener('click', async (e) => {
  const boton = e.target.closest('button');
  if (!boton) return;
  if (boton.matches('[data-cerrar]')) boton.closest('dialog').close();
  if (boton.matches('[data-salir]')) {
    boton.disabled = true;
    await enviar('/api/auth/salir', 'POST').catch(() => {});
    location.href = '/ingresar.html';
  }
});

/* Cerrar cualquier diálogo al hacer clic en el fondo */
document.querySelectorAll('dialog').forEach((dialogo) => {
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
});

window.addEventListener('hashchange', navegar);

/* ---------- Arranque ---------- */
try {
  sesion.usuario = await api('/api/auth/yo');
  pintarUsuario();
  comprobarEstado();
  navegar();
} catch {
  /* api() ya redirige a /ingresar.html si no hay sesión */
}
