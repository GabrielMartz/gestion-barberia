/* ============================================================
   Agenda de demostración (sección clara de la landing)
   ------------------------------------------------------------
   Propósito: que el dueño de una barbería vea en segundos qué
   le resuelve NAVAJA → ocupación, huecos que son plata perdida,
   turnos sin confirmar y qué viene ahora.
   - Línea de tiempo horizontal: una fila por barbero.
   - Indicadores que funcionan como lentes sobre la grilla.
   - Panel de detalle con acciones que cambian el estado y
     recalculan todo en vivo (los estados son los de `citas`).
   ============================================================ */
'use strict';

(function () {
  const raiz = document.getElementById('agenda-demo');
  if (!raiz) return;

  const dinero = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const JORNADA = { desde: aMin('09:00'), hasta: aMin('15:00'), ahora: aMin('11:20') };
  const TOTAL = JORNADA.hasta - JORNADA.desde;

  const SERVICIOS = {
    corte: { nombre: 'Corte de cabello', min: 30, precio: 25000 },
    barba: { nombre: 'Arreglo de barba', min: 20, precio: 15000 },
    completo: { nombre: 'Corte + barba', min: 50, precio: 38000 },
    diseno: { nombre: 'Diseño de línea', min: 25, precio: 20000 }
  };

  const ESTADOS = {
    pendiente:  { nombre: 'Pendiente',  bloque: 'bg-[#fff1d6] border-[#e9b44c] text-[#5c4210]', punto: 'bg-[#e9b44c]' },
    confirmada: { nombre: 'Confirmada', bloque: 'bg-[#ffe2d1] border-[#ff6a1f] text-[#6b2604]', punto: 'bg-[#ff6a1f]' },
    atendida:   { nombre: 'Atendida',   bloque: 'bg-[#dcf5e9] border-[#2fae73] text-[#0f4a2f]', punto: 'bg-[#2fae73]' },
    cancelada:  { nombre: 'Cancelada',  bloque: 'bg-[#ece7e1] border-[#b5aca2] text-[#8a8077] line-through decoration-1', punto: 'bg-[#b5aca2]' }
  };

  const BARBEROS = [
    { id: 0, nombre: 'Andrés López', especialidad: 'Clásico y barba', iniciales: 'AL', color: 'bg-ember-deep text-white' },
    { id: 1, nombre: 'Mateo Ruiz', especialidad: 'Fades y diseño', iniciales: 'MR', color: 'bg-coal text-bone' },
    { id: 2, nombre: 'Sofía Díaz', especialidad: 'Color y textura', iniciales: 'SD', color: 'bg-brass text-coal' }
  ];

  const INICIALES = [
    [0, '09:00', 'corte', 'Julián P.', 'atendida'],
    [0, '09:45', 'completo', 'Camilo R.', 'atendida'],
    [0, '10:50', 'completo', 'Esteban M.', 'confirmada'],
    [0, '12:20', 'completo', 'Diego S.', 'pendiente'],
    [0, '13:30', 'corte', 'Ramiro T.', 'confirmada'],
    [1, '09:30', 'diseno', 'Santiago V.', 'atendida'],
    [1, '10:15', 'corte', 'Felipe G.', 'cancelada'],
    [1, '11:00', 'completo', 'Tomás A.', 'confirmada'],
    [1, '12:00', 'diseno', 'Nicolás B.', 'pendiente'],
    [1, '12:30', 'completo', 'Gael F.', 'confirmada'],
    [1, '14:15', 'diseno', 'Bruno K.', 'pendiente'],
    [2, '09:00', 'completo', 'Andrea L.', 'atendida'],
    [2, '10:00', 'corte', 'Laura C.', 'atendida'],
    [2, '10:45', 'corte', 'Valentina R.', 'atendida'],
    [2, '11:30', 'corte', 'Martín O.', 'confirmada'],
    [2, '12:15', 'barba', 'Pablo E.', 'confirmada'],
    [2, '13:00', 'completo', 'Lucas M.', 'confirmada'],
    [2, '14:20', 'corte', 'Joaquín D.', 'pendiente']
  ];

  let turnos;
  let lente = 'todos';
  let seleccion = null; /* { tipo: 'turno', id } | { tipo: 'hueco', barbero, inicio, fin } */
  let modificada = false;

  function reiniciar() {
    turnos = INICIALES.map(([b, h, s, cliente, estado], id) => ({ id, b, inicio: aMin(h), servicio: s, cliente, estado }));
    modificada = false;
    seleccion = { tipo: 'turno', id: proximo()?.id ?? 0 };
  }

  const fin = (t) => t.inicio + SERVICIOS[t.servicio].min;
  const enCurso = (t) => t.estado === 'confirmada' && t.inicio <= JORNADA.ahora && fin(t) > JORNADA.ahora;
  const activos = () => turnos.filter((t) => t.estado !== 'cancelada');

  function proximo() {
    return activos().filter((t) => t.inicio > JORNADA.ahora).sort((a, b) => a.inicio - b.inicio)[0];
  }

  /* Huecos futuros de 20 min o más, por barbero */
  function huecos() {
    const lista = [];
    BARBEROS.forEach((barbero) => {
      const ocupados = activos().filter((t) => t.b === barbero.id).map((t) => [t.inicio, fin(t)]).sort((a, b) => a[0] - b[0]);
      let cursor = Math.ceil(JORNADA.ahora / 5) * 5;
      for (const [ini, fn] of [...ocupados, [JORNADA.hasta, JORNADA.hasta]]) {
        if (ini - cursor >= 20) lista.push({ barbero: barbero.id, inicio: cursor, fin: ini });
        cursor = Math.max(cursor, fn);
      }
    });
    return lista;
  }

  /* El servicio más largo que entra en el hueco */
  function sugerencia(minutos) {
    return Object.entries(SERVICIOS).filter(([, s]) => s.min <= minutos).sort((a, b) => b[1].min - a[1].min)[0];
  }

  function metricas() {
    const ocupado = activos().reduce((a, t) => a + SERVICIOS[t.servicio].min, 0);
    const libres = huecos();
    return {
      ocupacion: Math.round((ocupado / (TOTAL * BARBEROS.length)) * 100),
      huecos: libres.length,
      porGanar: libres.reduce((a, h) => a + (sugerencia(h.fin - h.inicio)?.[1].precio || 0), 0),
      pendientes: turnos.filter((t) => t.estado === 'pendiente').length,
      facturado: turnos.filter((t) => t.estado === 'atendida').reduce((a, t) => a + SERVICIOS[t.servicio].precio, 0),
      proximo: proximo()
    };
  }

  const pct = (m) => `${((m - JORNADA.desde) / TOTAL) * 100}%`;
  const ancho = (min) => `${(min / TOTAL) * 100}%`;

  /* ---------- Indicadores (lentes) ---------- */
  function pintarIndicadores(m) {
    const prox = m.proximo;
    const datos = [
      ['todos', 'Ocupación', `${m.ocupacion}%`, `${dinero.format(m.facturado)} ya cobrados`],
      ['huecos', 'Huecos libres', String(m.huecos), m.porGanar ? `${dinero.format(m.porGanar)} por ganar` : 'Día completo'],
      ['pendiente', 'Por confirmar', String(m.pendientes), m.pendientes ? 'Turnos sin respuesta' : 'Todo confirmado'],
      ['proximo', 'Próximo turno', prox ? aHora(prox.inicio) : '—', prox ? `${prox.cliente} · en ${prox.inicio - JORNADA.ahora} min` : 'No hay más turnos']
    ];
    document.getElementById('agenda-indicadores').innerHTML = datos.map(([clave, titulo, valor, detalle]) => `
      <button type="button" data-lente="${clave}" aria-pressed="${lente === clave}"
        class="group relative flex flex-col items-start rounded-2xl border border-coal/10 bg-white/50 p-4 text-left transition-[background-color,border-color,box-shadow] duration-300 hover:border-coal/25 aria-pressed:border-coal aria-pressed:bg-coal aria-pressed:text-bone aria-pressed:shadow-[0_18px_40px_-20px_rgba(22,19,15,.6)]">
        <span class="etiqueta text-coal-mute group-aria-pressed:text-bone/60">${titulo}</span>
        <span class="mt-1 font-display text-4xl font-extrabold leading-none">${valor}</span>
        <span class="mt-1.5 text-xs text-coal-mute group-aria-pressed:text-bone/70">${escapar(detalle)}</span>
      </button>`).join('');
  }

  /* ---------- Línea de tiempo ---------- */
  function pintarGrilla() {
    const libres = huecos();
    const prox = proximo();
    const horas = [];
    for (let m = JORNADA.desde; m <= JORNADA.hasta; m += 30) horas.push(m);

    const marcas = horas.map((m) => `
      <div class="absolute inset-y-0 border-l ${m % 60 ? 'border-dashed border-coal/[0.07]' : 'border-coal/10'}" style="left:${pct(m)}"></div>`).join('');

    const etiquetas = horas.filter((m) => m % 60 === 0).map((m) => `
      <span class="absolute -translate-x-1/2 font-mono text-[11px] text-coal-mute" style="left:${pct(m)}">${aHora(m)}</span>`).join('');

    const filas = BARBEROS.map((barbero) => {
      const propios = turnos.filter((t) => t.b === barbero.id);
      const ocupado = propios.filter((t) => t.estado !== 'cancelada').reduce((a, t) => a + SERVICIOS[t.servicio].min, 0);

      const bloques = propios.map((t) => {
        const s = SERVICIOS[t.servicio];
        const e = ESTADOS[t.estado];
        const corto = s.min < 30;
        const atenuar =
          (lente === 'pendiente' && t.estado !== 'pendiente') ||
          (lente === 'proximo' && t.id !== prox?.id) ||
          (lente === 'huecos');
        const elegido = seleccion?.tipo === 'turno' && seleccion.id === t.id;
        return `
          <button type="button" data-turno="${t.id}"
            class="turno absolute inset-y-2 flex min-w-0 flex-col justify-center overflow-hidden rounded-lg border-l-[3px] px-2 text-left ${e.bloque}
                   ${atenuar ? 'atenuado' : ''} ${elegido ? 'ring-2 ring-coal ring-offset-2 ring-offset-[#f8f4ee]' : 'hover:-translate-y-0.5 hover:shadow-md'}"
            style="left:calc(${pct(t.inicio)} + 2px);width:calc(${ancho(s.min)} - 4px)"
            aria-pressed="${elegido}"
            aria-label="${aHora(t.inicio)}, ${escapar(t.cliente)}, ${s.nombre}, ${e.nombre}${enCurso(t) ? ', en curso' : ''}">
            ${enCurso(t) ? '<span class="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-ember text-ember animate-pulse-dot"></span>' : ''}
            <span class="truncate text-[13px] font-semibold leading-tight">${escapar(t.cliente)}</span>
            ${corto ? '' : `<span class="truncate text-[11px] leading-tight opacity-75">${s.nombre}</span>`}
          </button>`;
      }).join('');

      const vacios = libres.filter((h) => h.barbero === barbero.id).map((h) => {
        const elegido = seleccion?.tipo === 'hueco' && seleccion.barbero === h.barbero && seleccion.inicio === h.inicio;
        const resaltar = lente === 'huecos' || elegido;
        return `
          <button type="button" data-hueco="${h.barbero}:${h.inicio}:${h.fin}"
            class="absolute inset-y-2 grid place-items-center rounded-lg border border-dashed transition-[background-color,border-color,color,opacity] duration-300
                   ${resaltar ? 'border-ember bg-ember/10 text-ember-deep opacity-100' : 'border-coal/15 text-coal/30 opacity-70 hover:border-ember hover:text-ember-deep hover:opacity-100'}
                   ${elegido ? 'ring-2 ring-ember ring-offset-2 ring-offset-[#f8f4ee]' : ''}"
            style="left:calc(${pct(h.inicio)} + 2px);width:calc(${ancho(h.fin - h.inicio)} - 4px)"
            aria-label="Hueco libre de ${aHora(h.inicio)} a ${aHora(h.fin)} con ${barbero.nombre}">
            <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
          </button>`;
      }).join('');

      return `
        <div class="grid grid-cols-[156px_1fr] border-t border-coal/10 sm:grid-cols-[200px_1fr]">
          <div class="sticky left-0 z-20 flex items-center gap-3 border-r border-coal/10 bg-[#f8f4ee] px-3 py-3 sm:px-4">
            <span class="grid size-9 shrink-0 place-items-center rounded-full font-mono text-xs ${barbero.color}">${barbero.iniciales}</span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold">${barbero.nombre}</p>
              <div class="mt-1.5 flex items-center gap-2">
                <div class="h-1 flex-1 overflow-hidden rounded-full bg-coal/10"><div class="h-full rounded-full bg-coal/70" style="width:${Math.round((ocupado / TOTAL) * 100)}%"></div></div>
                <span class="font-mono text-[10px] text-coal-mute">${Math.round((ocupado / TOTAL) * 100)}%</span>
              </div>
            </div>
          </div>
          <div class="relative ml-4 mr-8 h-[76px]">${vacios}${bloques}</div>
        </div>`;
    }).join('');

    const ahora = pct(JORNADA.ahora);
    document.getElementById('agenda-grilla').innerHTML = `
      <div class="relative min-w-[820px]">
        <div class="grid grid-cols-[156px_1fr] sm:grid-cols-[200px_1fr]">
          <div class="sticky left-0 z-20 border-r border-coal/10 bg-[#f8f4ee]"></div>
          <div class="relative ml-4 mr-8 h-9">${etiquetas.replace(/absolute/g, 'absolute top-3')}</div>
        </div>
        <div class="relative">
          <div class="pointer-events-none absolute inset-y-0 left-[172px] right-8 sm:left-[216px]">
            ${marcas}
            <div class="absolute inset-y-0 left-0 bg-[repeating-linear-gradient(135deg,rgba(22,19,15,.045)_0_6px,transparent_6px_12px)]" style="width:${ahora}"></div>
            <div class="absolute inset-y-0 z-10 w-px bg-pole-red" style="left:${ahora}">
              <span class="absolute -bottom-7 -translate-x-1/2 whitespace-nowrap rounded-full bg-pole-red px-2 py-0.5 font-mono text-[10px] text-white">Ahora ${aHora(JORNADA.ahora)}</span>
            </div>
          </div>
          ${filas}
        </div>
      </div>`;
  }

  /* ---------- Panel de detalle: quién y cuándo · datos · acciones ---------- */
  const reiniciarHtml = () => modificada
    ? `<button type="button" data-accion="reiniciar" class="text-xs text-coal-mute underline underline-offset-4 hover:text-coal">Volver a los datos de ejemplo</button>`
    : "";

  function columnas(cabecera, cuerpo, acciones) {
    return `
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_240px] lg:items-center lg:gap-10">
        <div class="min-w-0">${cabecera}</div>
        <div class="min-w-0">${cuerpo}</div>
        <div class="flex flex-col gap-2">${acciones}${reiniciarHtml()}</div>
      </div>`;
  }

  function pintarDetalle() {
    const panel = document.getElementById("agenda-detalle");

    if (seleccion?.tipo === "hueco") {
      const { barbero, inicio, fin: hasta } = seleccion;
      const minutos = hasta - inicio;
      const sug = sugerencia(minutos);
      panel.innerHTML = columnas(
        `<p class="etiqueta text-ember-deep">Hueco libre</p>
         <p class="mt-2 font-display text-4xl font-extrabold leading-none">${aHora(inicio)} – ${aHora(hasta)}</p>
         <p class="mt-2 text-sm text-coal-mute">${minutos} min sin turno con ${BARBEROS[barbero].nombre}.</p>`,
        sug ? `<div class="rounded-xl border border-dashed border-ember/50 bg-ember/5 p-4">
            <p class="etiqueta text-coal-mute">Entra justo</p>
            <p class="mt-1 font-semibold">${sug[1].nombre}</p>
            <p class="text-sm text-coal-mute">${sug[1].min} min · ${dinero.format(sug[1].precio)} que hoy no se cobrarían</p>
          </div>` : "",
        sug ? `<button type="button" data-accion="agendar" data-servicio="${sug[0]}" class="btn-oscuro w-full">Agendar ${sug[1].nombre.toLowerCase()}</button>` : ""
      );
      return;
    }

    const t = turnos.find((x) => x.id === seleccion?.id);
    if (!t) { panel.innerHTML = '<p class="text-sm text-coal-mute">Tocá un turno o un hueco de la agenda.</p>'; return; }
    const s = SERVICIOS[t.servicio];
    const e = ESTADOS[t.estado];
    const futuro = t.inicio > JORNADA.ahora;
    const secundario = "btn border border-coal/15 text-coal hover:border-coal/40";
    const acciones = [];
    if (t.estado === "pendiente") {
      acciones.push(["confirmada", "Confirmar turno", "btn-oscuro"], ["cancelada", "Cancelar", secundario]);
    } else if (t.estado === "confirmada") {
      if (!futuro) acciones.push(["atendida", "Marcar atendido", "btn-oscuro"]);
      acciones.push(["cancelada", "Cancelar", secundario]);
    }
    const nota = {
      pendiente: "El cliente todavía no confirmó. Un recordatorio a tiempo evita la silla vacía.",
      confirmada: enCurso(t) ? "Está en la silla ahora mismo." : futuro ? `Empieza en ${t.inicio - JORNADA.ahora} min.` : "Ya debería haber terminado: marcalo como atendido.",
      atendida: `Sumó ${dinero.format(s.precio)} a la caja del día.`,
      cancelada: futuro ? "Su horario quedó libre y aparece como hueco." : "No se presentó o canceló."
    }[t.estado];

    panel.innerHTML = columnas(
      `<div class="flex items-center gap-3">
          <span class="inline-flex items-center gap-2 rounded-full bg-coal/5 px-2.5 py-1 text-xs"><span class="size-2 rounded-full ${e.punto}"></span>${enCurso(t) ? "En curso" : e.nombre}</span>
          <span class="font-mono text-xs text-coal-mute">${aHora(t.inicio)} – ${aHora(fin(t))}</span>
        </div>
        <p class="mt-3 font-display text-4xl font-extrabold uppercase leading-none">${escapar(t.cliente)}</p>
        <p class="mt-2 text-sm leading-6 text-coal-mute">${nota}</p>`,
      `<dl class="grid grid-cols-3 gap-4 text-sm">
          <div><dt class="etiqueta text-coal-mute">Servicio</dt><dd class="mt-1 font-medium">${s.nombre}</dd></div>
          <div><dt class="etiqueta text-coal-mute">Barbero</dt><dd class="mt-1 font-medium">${BARBEROS[t.b].nombre}</dd></div>
          <div><dt class="etiqueta text-coal-mute">Precio</dt><dd class="mt-1 font-mono">${dinero.format(s.precio)}</dd></div>
        </dl>`,
      acciones.map(([estado, texto, clase]) =>
        `<button type="button" data-accion="estado" data-estado="${estado}" class="${clase} w-full">${texto}</button>`).join("")
    );
  }

  function pintar() {
    const m = metricas();
    pintarIndicadores(m);
    pintarGrilla();
    pintarDetalle();
  }

  function anunciar(texto) {
    document.getElementById('agenda-anuncio').textContent = texto;
  }

  /* ---------- Eventos ---------- */
  raiz.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button');
    if (!boton) return;

    if (boton.dataset.lente) {
      lente = lente === boton.dataset.lente && lente !== 'todos' ? 'todos' : boton.dataset.lente;
      if (lente === 'proximo' && proximo()) seleccion = { tipo: 'turno', id: proximo().id };
      if (lente === 'huecos' && huecos()[0]) { const h = huecos()[0]; seleccion = { tipo: 'hueco', barbero: h.barbero, inicio: h.inicio, fin: h.fin }; }
      if (lente === 'pendiente') { const p = turnos.find((t) => t.estado === 'pendiente'); if (p) seleccion = { tipo: 'turno', id: p.id }; }
    } else if (boton.dataset.turno) {
      seleccion = { tipo: 'turno', id: Number(boton.dataset.turno) };
    } else if (boton.dataset.hueco) {
      const [barbero, inicio, hasta] = boton.dataset.hueco.split(':').map(Number);
      seleccion = { tipo: 'hueco', barbero, inicio, fin: hasta };
    } else if (boton.dataset.accion === 'estado') {
      const t = turnos.find((x) => x.id === seleccion.id);
      t.estado = boton.dataset.estado;
      modificada = true;
      anunciar(`${t.cliente}: ${ESTADOS[t.estado].nombre.toLowerCase()}.`);
    } else if (boton.dataset.accion === 'agendar') {
      const id = turnos.length;
      turnos.push({ id, b: seleccion.barbero, inicio: seleccion.inicio, servicio: boton.dataset.servicio, cliente: 'Cliente nuevo', estado: 'pendiente' });
      seleccion = { tipo: 'turno', id };
      lente = 'todos';
      modificada = true;
      anunciar('Turno agendado como pendiente.');
    } else if (boton.dataset.accion === 'reiniciar') {
      reiniciar();
      lente = 'todos';
      anunciar('Agenda restablecida.');
    } else {
      return;
    }
    pintar();
  });

  reiniciar();
  pintar();

  /* En pantallas angostas, la grilla arranca mostrando "ahora" */
  const desplazable = document.getElementById('agenda-grilla');
  requestAnimationFrame(() => {
    const columna = window.innerWidth < 640 ? 172 : 216;
    const total = desplazable.scrollWidth - columna;
    desplazable.scrollLeft = Math.max(0, columna + total * ((JORNADA.ahora - JORNADA.desde) / TOTAL) - columna - 60);
  });
})();
