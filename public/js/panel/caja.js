/* ============================================================
   Panel · Caja del día
   ============================================================ */
import { $, api, escapar, dinero, fechaISO, sumarDias, fechaLarga, METODOS, estadoVacio } from './comun.js';

const contenido = $('caja-contenido');
let fecha = fechaISO();
let iniciado = false;

function tarjetaCifra(etiqueta, valor, clase = '', nota = '') {
  return `
    <div class="panel p-4 sm:p-5">
      <p class="etiqueta text-mute">${etiqueta}</p>
      <p class="mt-2 font-display text-3xl font-extrabold sm:text-4xl ${clase}">${valor}</p>
      ${nota ? `<p class="mt-1 text-xs text-faint">${nota}</p>` : ''}
    </div>`;
}

const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? '' : 's'}`;

function pintar(c) {
  const maxMetodo = Math.max(1, ...Object.values(c.porMetodo));

  contenido.innerHTML = `
    <p class="text-sm text-mute">${fechaLarga(c.fecha)}${c.fecha === fechaISO() ? ' · hoy' : ''}</p>

    <section aria-label="Totales" class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      ${tarjetaCifra('Cobrado', dinero.format(c.total), 'text-ok', plural(c.servicios, 'servicio'))}
      ${tarjetaCifra('En efectivo', dinero.format(c.porMetodo.efectivo), 'text-ember', 'lo que tiene que haber en el cajón')}
      ${tarjetaCifra('Ticket promedio', dinero.format(c.ticketPromedio))}
      ${tarjetaCifra('Por cobrar', dinero.format(c.porCobrar.monto), '', `${plural(c.porCobrar.turnos, 'turno')} sin cobrar`)}
    </section>

    <div class="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <section class="panel self-start p-5" aria-labelledby="caja-metodos">
        <h2 id="caja-metodos" class="etiqueta text-mute">Por medio de pago</h2>
        <ul class="mt-5 space-y-4">
          ${Object.entries(METODOS).map(([clave, nombre]) => `
            <li>
              <div class="flex justify-between text-sm"><span>${nombre}</span><span class="font-mono">${dinero.format(c.porMetodo[clave])}</span></div>
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5"><div class="h-full rounded-full ${clave === 'efectivo' ? 'bg-ok' : 'bg-ember'}" style="width:${(c.porMetodo[clave] / maxMetodo) * 100}%"></div></div>
            </li>`).join('')}
        </ul>
      </section>

      <section class="panel overflow-hidden" aria-labelledby="caja-movimientos">
        <h2 id="caja-movimientos" class="etiqueta border-b border-line px-5 py-4 text-mute">Movimientos</h2>
        ${c.movimientos.length ? `
          <ul class="divide-y divide-line">
            ${c.movimientos.map((m) => `
              <li class="flex items-center justify-between gap-3 px-5 py-3.5">
                <div class="min-w-0">
                  <p class="truncate text-sm"><span class="font-mono text-mute">${m.hora}</span> · ${escapar(m.cliente)}</p>
                  <p class="truncate text-xs text-faint">${escapar(m.servicio)}</p>
                </div>
                <div class="shrink-0 text-right">
                  <p class="font-mono text-sm">${dinero.format(m.monto)}</p>
                  <p class="text-xs text-mute">${METODOS[m.metodo]}</p>
                </div>
              </li>`).join('')}
          </ul>` : estadoVacio('Sin cobros este día', 'Cobrá un turno desde la agenda y aparece acá.', '<a href="#agenda" class="btn-vidrio mt-6">Ir a la agenda</a>', 'div')}
      </section>
    </div>`;
}

async function cargar() {
  $('caja-fecha').value = fecha;
  contenido.innerHTML = '<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">' +
    Array.from({ length: 4 }, () => '<div class="panel h-28 animate-pulse"></div>').join('') + '</div>';
  try {
    pintar(await api(`/api/caja?fecha=${fecha}`));
  } catch {
    contenido.innerHTML = `<div class="panel">${estadoVacio('No pudimos leer la caja',
      'Revisá que PostgreSQL esté encendido y que los datos de <span class="font-mono">.env</span> sean correctos.',
      '<button type="button" data-reintentar="caja" class="btn-vidrio mt-6">Reintentar</button>', 'div')}</div>`;
  }
}

export function iniciar() {
  if (iniciado) return;
  iniciado = true;
  $('caja-fecha').addEventListener('change', (e) => { if (e.target.value) { fecha = e.target.value; cargar(); } });
  document.querySelector('[data-vista="caja"]').addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (!boton) return;
    if (boton.dataset.reintentar === 'caja') cargar();
    if (boton.dataset.cajaDia !== undefined) {
      fecha = boton.dataset.cajaDia === '0' ? fechaISO() : sumarDias(fecha, Number(boton.dataset.cajaDia));
      cargar();
    }
  });
}

export function mostrar() {
  cargar();
}
