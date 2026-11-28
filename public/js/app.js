/* ============================================================
   Landing de NAVAJA: interacciones de la página pública.
   - Animaciones de entrada y navegación con fondo al scrollear
   - Estado real del backend (/api/salud)
   - Catálogo en vivo (/api/servicios)
   - Relato por pasos sincronizado con el scroll
   ============================================================ */
'use strict';

const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const dinero = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
});

function escapar(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[caracter]);
}

/* ---------- Entrada de elementos al hacer scroll ---------- */
const observadorRevelar = new IntersectionObserver((entradas) => {
  for (const entrada of entradas) {
    if (!entrada.isIntersecting) continue;
    entrada.target.classList.add('visible');
    entrada.target.querySelectorAll('[data-contador]').forEach(animarContador);
    if (entrada.target.matches('[data-contador]')) animarContador(entrada.target);
    observadorRevelar.unobserve(entrada.target);
  }
}, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });

document.querySelectorAll('[data-revelar]').forEach((el) => observadorRevelar.observe(el));

/* ---------- Contadores numéricos ---------- */
function formatearContador(el, valor) {
  const sufijo = el.dataset.sufijo || '';
  return el.dataset.formato === 'dinero' ? dinero.format(valor) : `${Math.round(valor)}${sufijo}`;
}

function animarContador(el) {
  if (el.dataset.animado) return;
  el.dataset.animado = '1';
  const destino = Number(el.dataset.contador);
  if (reducirMovimiento) { el.textContent = formatearContador(el, destino); return; }

  const duracion = 1600;
  const inicio = performance.now();
  const paso = (ahora) => {
    const t = Math.min(1, (ahora - inicio) / duracion);
    const curva = 1 - Math.pow(1 - t, 4);
    el.textContent = formatearContador(el, destino * curva);
    if (t < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

/* ---------- Navegación ---------- */
const nav = document.getElementById('nav');
const actualizarNav = () => nav.classList.toggle('con-fondo', window.scrollY > 40);
actualizarNav();

/* ---------- Estrellas del hero (puntos finos, sin imágenes) ---------- */
(function pintarEstrellas() {
  const contenedor = document.getElementById('estrellas');
  if (!contenedor) return;
  const puntos = [];
  for (let i = 0; i < 70; i++) {
    const x = (Math.random() * 100).toFixed(2);
    const y = (Math.random() * 55).toFixed(2);
    const a = (0.15 + Math.random() * 0.5).toFixed(2);
    puntos.push(`radial-gradient(1px 1px at ${x}% ${y}%, rgba(255,255,255,${a}), transparent)`);
  }
  contenedor.style.backgroundImage = puntos.join(',');
})();

/* ---------- Estado del sistema ---------- */
async function comprobarEstado() {
  const el = document.getElementById('estado-sistema');
  try {
    const respuesta = await fetch('/api/salud');
    const salud = await respuesta.json();
    el.innerHTML = salud.ok
      ? '<span class="size-2 rounded-full bg-ok text-ok animate-pulse-dot"></span> Base de datos conectada'
      : '<span class="size-2 rounded-full bg-ember"></span> Servidor activo · base sin conexión';
  } catch {
    el.innerHTML = '<span class="size-2 rounded-full bg-pole-red"></span> Servidor fuera de línea';
  }
}

/* ---------- Catálogo en vivo ---------- */
const SERVICIOS_DEMO = [
  { nombre: 'Corte de cabello', descripcion: 'Corte a tijera o máquina con acabado', duracionMin: 30, precio: 25000 },
  { nombre: 'Arreglo de barba', descripcion: 'Perfilado, recorte y aceite', duracionMin: 20, precio: 15000 },
  { nombre: 'Corte + barba', descripcion: 'Paquete completo con toalla caliente', duracionMin: 50, precio: 38000 },
  { nombre: 'Diseño de línea', descripcion: 'Diseño con navaja y geometría', duracionMin: 25, precio: 20000 }
];

function filaServicio(servicio, indice, maxDuracion) {
  const ancho = Math.max(12, Math.round((servicio.duracionMin / maxDuracion) * 100));
  return `
    <li class="group grid grid-cols-[auto_1fr] gap-x-5 py-6">
      <span class="pt-1 font-mono text-xs text-faint">${String(indice + 1).padStart(2, '0')}</span>
      <div>
        <div class="flex items-baseline gap-3">
          <h3 class="font-display text-[28px] font-extrabold uppercase leading-none tracking-wide transition-colors group-hover:text-ember">${escapar(servicio.nombre)}</h3>
          <span aria-hidden="true" class="mb-1.5 flex-1 border-b border-dotted border-white/20"></span>
          <span class="font-mono text-lg text-ink">${dinero.format(servicio.precio)}</span>
        </div>
        <p class="mt-2 text-sm leading-6 text-mute">${escapar(servicio.descripcion) || 'Sin descripción.'}</p>
        <div class="mt-3 flex items-center gap-3">
          <div class="h-1 w-32 overflow-hidden rounded-full bg-white/5" aria-hidden="true">
            <div class="h-full rounded-full bg-ember/70" style="width:${ancho}%"></div>
          </div>
          <span class="etiqueta text-faint">${servicio.duracionMin} min</span>
        </div>
      </div>
    </li>`;
}

async function cargarServicios() {
  const lista = document.getElementById('lista-servicios');
  const fuente = document.getElementById('catalogo-fuente');
  let servicios = SERVICIOS_DEMO;
  let enVivo = false;

  try {
    const respuesta = await fetch('/api/servicios');
    if (!respuesta.ok) throw new Error('sin datos');
    servicios = await respuesta.json();
    enVivo = true;
  } catch { /* sin base: se muestra la carta de ejemplo */ }

  fuente.innerHTML = enVivo
    ? '<span class="size-1.5 rounded-full bg-ok text-ok animate-pulse-dot"></span> En vivo'
    : '<span class="size-1.5 rounded-full bg-ember"></span> Ejemplo';

  if (!servicios.length) {
    lista.innerHTML = '<li class="py-10 text-sm text-mute">Todavía no hay servicios. <a href="/panel.html" class="text-ember underline-offset-4 hover:underline">Cargá el primero</a>.</li>';
    return;
  }
  const maxDuracion = Math.max(...servicios.map((s) => s.duracionMin));
  lista.innerHTML = servicios.map((s, i) => filaServicio(s, i, maxDuracion)).join('');
}

/* ---------- Relato por pasos (sección pegajosa) ---------- */
const relato = document.getElementById('producto');
const pasos = [...document.querySelectorAll('.paso')];
const barraProgreso = document.getElementById('progreso-relato');

function progresoRelato() {
  const r = relato.getBoundingClientRect();
  const recorrido = r.height - window.innerHeight;
  return Math.min(1, Math.max(0, -r.top / recorrido));
}

function actualizarRelato() {
  const p = progresoRelato();
  const activo = Math.min(pasos.length - 1, Math.floor(p * pasos.length));
  pasos.forEach((paso, i) => paso.classList.toggle('activo', i === activo));
  barraProgreso.style.transform = `scaleX(${p})`;
}

/* ---------- Bucle de scroll único ---------- */
let pendiente = false;
window.addEventListener('scroll', () => {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => {
    actualizarNav();
    actualizarRelato();
    pendiente = false;
  });
}, { passive: true });

actualizarRelato();
comprobarEstado();
cargarServicios();
