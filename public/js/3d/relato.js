/* ============================================================
   Relato · Tres modelos, uno por paso, que se relevan con el scroll.
     01 Agenda → reloj de pared: las agujas avanzan y se encienden
                 los turnos alrededor de la esfera.
     02 Atender → tijeras de barbero que se abren y cierran.
     03 Caja   → registradora antigua: el cajón sale y el visor
                 cuenta lo facturado.
   El paso activo se calcula igual que en app.js (floor(p * 3)),
   así modelo y texto cambian a la vez.
   ============================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { crearEscena, amortiguar, limitar, suavizar, reducirMovimiento } from './comun.js';

const canvas = document.getElementById('escena-relato');
const seccion = document.getElementById('producto');
const escena = canvas && crearEscena(canvas, { fov: 30 });

if (escena) {
  const { scene, camera, cadaCuadro, alCambiarTamano, iniciar } = escena;

  /* ---------- Materiales compartidos ---------- */
  const acero = new THREE.MeshStandardMaterial({ color: 0xe6e9ee, metalness: 1, roughness: 0.18 });
  const metalOscuro = new THREE.MeshStandardMaterial({ color: 0x24272c, metalness: 0.85, roughness: 0.35 });
  const laton = new THREE.MeshStandardMaterial({ color: 0xc9a36b, metalness: 1, roughness: 0.28 });
  const hueso = new THREE.MeshStandardMaterial({ color: 0xefe9df, roughness: 0.55 });
  const brasa = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff6a1f, emissiveIntensity: 2.6 });
  const esfera = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.45, metalness: 0.2 });

  const malla = (geo, mat) => new THREE.Mesh(geo, mat);
  const caja = (w, h, d, r, mat) => malla(new RoundedBoxGeometry(w, h, d, 4, r), mat);

  /* ============ 01 · Reloj de turnos ============ */
  function crearReloj() {
    const g = new THREE.Group();

    const cuerpo = malla(new THREE.CylinderGeometry(1, 1, 0.22, 96), metalOscuro);
    cuerpo.rotation.x = Math.PI / 2;
    const bisel = malla(new THREE.TorusGeometry(1, 0.07, 24, 128), acero);
    bisel.position.z = 0.11;
    const cara = malla(new THREE.CircleGeometry(0.94, 96), esfera);
    cara.position.z = 0.112;
    g.add(cuerpo, bisel, cara);

    for (let i = 0; i < 12; i++) {
      const largo = i % 3 === 0 ? 0.16 : 0.08;
      const marca = malla(new THREE.BoxGeometry(0.03, largo, 0.01), i === 0 ? brasa : hueso);
      const a = (i / 12) * Math.PI * 2;
      const r = 0.84 - largo / 2;
      marca.position.set(Math.sin(a) * r, Math.cos(a) * r, 0.12);
      marca.rotation.z = -a;
      g.add(marca);
    }

    const aguja = (largo, ancho, mat, z) => {
      const geo = new THREE.BoxGeometry(ancho, largo, 0.015);
      geo.translate(0, largo / 2 - 0.08, 0);
      const m = malla(geo, mat);
      m.position.z = z;
      g.add(m);
      return m;
    };
    const horas = aguja(0.5, 0.06, acero, 0.135);
    const minutos = aguja(0.74, 0.04, acero, 0.15);
    const segundos = aguja(0.8, 0.012, brasa, 0.165);
    const eje = malla(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 24), laton);
    eje.rotation.x = Math.PI / 2;
    eje.position.z = 0.17;
    g.add(eje);

    /* Turnos: arcos (inicio y largo en radianes, en sentido horario desde las 12) */
    const turnos = [[0.1, 0.5], [0.72, 0.36], [1.2, 0.62], [2.0, 0.3], [2.45, 0.56],
      [3.15, 0.42], [3.7, 0.5], [4.35, 0.36], [4.85, 0.62], [5.6, 0.45]].map(([inicio, largo], i) => {
      const arco = malla(new THREE.TorusGeometry(1.24, 0.028, 8, 48, largo), i % 4 === 3 ? hueso : brasa);
      arco.rotation.z = Math.PI / 2 - inicio - largo;
      arco.position.z = 0.04;
      g.add(arco);
      return arco;
    });

    return {
      grupo: g, escala: 0.86, giroY: -0.35,
      actualizar(lp, t) {
        const giro = lp * Math.PI * 6;
        minutos.rotation.z = -giro;
        horas.rotation.z = -giro / 12 - 1.1;
        segundos.rotation.z = reducirMovimiento ? 0 : -t * 1.05;
        turnos.forEach((arco, i) => {
          const v = limitar(lp * 1.6 * turnos.length - i);
          arco.visible = v > 0.01;
          arco.position.z = 0.04 + (1 - v) * 0.4;
        });
      }
    };
  }

  /* ============ 02 · Tijeras de barbero ============ */
  function crearTijeras() {
    const g = new THREE.Group();

    const perfil = new THREE.Shape();
    perfil.moveTo(-0.08, 0.075);
    perfil.lineTo(1.15, 0.065);
    perfil.quadraticCurveTo(1.85, 0.035, 2.02, 0);
    perfil.quadraticCurveTo(1.6, -0.025, 1.0, -0.05);
    perfil.lineTo(-0.08, -0.075);
    perfil.quadraticCurveTo(-0.16, 0, -0.08, 0.075);
    const geoHoja = new THREE.ExtrudeGeometry(perfil, {
      depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 20
    });
    geoHoja.translate(0, 0, -0.015);

    const brazo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, 0, 0), new THREE.Vector3(-0.45, -0.06, 0), new THREE.Vector3(-0.82, -0.2, 0)
    ]), 24, 0.045, 12);

    function crearMitad(conEspolon) {
      const mitad = new THREE.Group();
      const anillo = malla(new THREE.TorusGeometry(0.24, 0.05, 16, 48), metalOscuro);
      anillo.position.set(-1.05, -0.3, 0);
      anillo.scale.y = 0.82;
      const luz = malla(new THREE.TorusGeometry(0.19, 0.01, 8, 48), brasa);
      luz.position.set(-1.05, -0.3, 0.05);
      luz.scale.y = 0.82;
      mitad.add(malla(geoHoja, acero), malla(brazo, metalOscuro), anillo, luz);
      if (conEspolon) {
        const espolon = malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.2, -0.48, 0), new THREE.Vector3(-1.35, -0.68, 0), new THREE.Vector3(-1.25, -0.85, 0)
        ]), 16, 0.03, 8), metalOscuro);
        mitad.add(espolon);
      }
      return mitad;
    }

    const a = crearMitad(true);
    a.position.z = 0.03;
    const b = crearMitad(false);
    b.scale.y = -1; /* espejo: el renderer invierte las caras solo */
    b.position.z = -0.03;
    const tornillo = malla(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 24), laton);
    tornillo.rotation.x = Math.PI / 2;
    g.add(a, b, tornillo);

    /* Centra el conjunto (va de -1.3 a 2.0 en x) */
    const pieza = new THREE.Group();
    g.position.x = -0.35;
    pieza.add(g);
    pieza.rotation.z = 0.45;

    return {
      grupo: pieza, escala: 0.78, giroY: -0.25,
      actualizar(lp, t) {
        /* Dos cortes durante el paso, más un leve movimiento en reposo */
        const corte = 0.5 - 0.5 * Math.cos(lp * Math.PI * 4);
        const reposo = reducirMovimiento ? 0 : Math.sin(t * 1.2) * 0.03;
        const abertura = 0.05 + corte * 0.42 + reposo;
        a.rotation.z = abertura / 2;
        b.rotation.z = -abertura / 2;
      }
    };
  }

  /* ============ 03 · Caja registradora ============ */
  function crearRegistradora() {
    const g = new THREE.Group();

    const cuerpo = caja(2.0, 0.85, 1.3, 0.08, metalOscuro);
    const franja = caja(2.03, 0.05, 1.33, 0.02, laton);
    franja.position.y = -0.3;
    const zocalo = caja(2.12, 0.1, 1.42, 0.03, metalOscuro);
    zocalo.position.y = -0.82;
    g.add(cuerpo, franja, zocalo);

    /* Teclado inclinado */
    const teclado = new THREE.Group();
    teclado.position.set(0, 0.47, 0.22);
    teclado.rotation.x = 0.42;
    teclado.add(caja(1.75, 0.08, 0.8, 0.03, metalOscuro));
    const geoTecla = new THREE.CylinderGeometry(0.07, 0.07, 0.08, 24);
    const teclas = [];
    for (let fila = 0; fila < 3; fila++) {
      for (let col = 0; col < 6; col++) {
        const especial = fila === 2 && col === 5;
        const tecla = malla(geoTecla, especial ? brasa : hueso);
        tecla.position.set(-0.65 + col * 0.26, 0.08, -0.24 + fila * 0.24);
        teclado.add(tecla);
        teclas.push(tecla);
      }
    }
    g.add(teclado);

    /* Visor con el total: textura de lienzo que se redibuja al cambiar el monto */
    const lienzo = document.createElement('canvas');
    lienzo.width = 512; lienzo.height = 160;
    const ctx = lienzo.getContext('2d');
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    const dinero = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
    let montoPintado = -1;
    function pintarMonto(monto) {
      if (monto === montoPintado) return;
      montoPintado = monto;
      ctx.fillStyle = '#0b0604';
      ctx.fillRect(0, 0, 512, 160);
      ctx.fillStyle = '#ff8a3a';
      ctx.font = '600 76px "Geist Mono", ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(dinero.format(monto), 484, 84);
      textura.needsUpdate = true;
    }
    pintarMonto(0);

    const torre = caja(1.2, 0.46, 0.26, 0.05, metalOscuro);
    torre.position.set(0, 1.0, -0.42);
    const pantalla = malla(new THREE.PlaneGeometry(1.04, 0.32), new THREE.MeshBasicMaterial({ map: textura, toneMapped: false }));
    pantalla.position.set(0, 1.0, -0.288);
    g.add(torre, pantalla);

    /* Cajón con monedas */
    const cajon = new THREE.Group();
    cajon.add(caja(1.8, 0.3, 1.2, 0.04, metalOscuro));
    const frente = caja(1.84, 0.32, 0.05, 0.02, laton);
    frente.position.z = 0.6;
    const tirador = caja(0.5, 0.06, 0.06, 0.03, acero);
    tirador.position.set(0, 0, 0.66);
    cajon.add(frente, tirador);
    const monedas = new THREE.Group();
    const geoMoneda = new THREE.CylinderGeometry(0.09, 0.09, 0.025, 28);
    [[-0.5, 6], [-0.25, 4], [0, 8], [0.25, 5], [0.5, 3]].forEach(([x, n]) => {
      for (let i = 0; i < n; i++) {
        const moneda = malla(geoMoneda, laton);
        moneda.position.set(x, 0.165 + i * 0.027, 0.32);
        monedas.add(moneda);
      }
    });
    cajon.add(monedas);
    cajon.position.set(0, -0.6, 0.05);
    g.add(cajon);

    /* Manivela lateral */
    const manivela = new THREE.Group();
    manivela.position.set(1.05, -0.05, 0.1);
    const eje = malla(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16), acero);
    eje.rotation.z = Math.PI / 2;
    const brazoManivela = caja(0.05, 0.42, 0.06, 0.02, acero);
    brazoManivela.position.set(0.08, 0.18, 0);
    const pomo = malla(new THREE.SphereGeometry(0.07, 20, 20), brasa);
    pomo.position.set(0.14, 0.38, 0);
    manivela.add(eje, brazoManivela, pomo);
    g.add(manivela);

    const pieza = new THREE.Group();
    pieza.add(g);
    pieza.rotation.x = 0.2;

    return {
      grupo: pieza, escala: 0.82, giroY: -0.55,
      actualizar(lp, t) {
        const salida = suavizar(limitar((lp - 0.15) / 0.55));
        cajon.position.z = 0.05 + salida * 0.75;
        monedas.visible = salida > 0.25;
        manivela.rotation.x = -lp * Math.PI * 4;
        pintarMonto(Math.round((486000 * suavizar(limitar(lp / 0.85))) / 500) * 500);
        /* La tecla brasa se hunde cada tanto */
        const pulso = reducirMovimiento ? 0 : Math.max(0, Math.sin(t * 2.4)) ** 8;
        teclas[17].position.y = 0.08 - pulso * 0.05;
      }
    };
  }

  const modelos = [crearReloj(), crearTijeras(), crearRegistradora()].map((m) => {
    m.mostrar = 0;
    m.grupo.visible = false;
    scene.add(m.grupo);
    return m;
  });

  /* ---------- Partículas: polvo cálido flotando en la luz ---------- */
  const cantidad = 260;
  const posiciones = new Float32Array(cantidad * 3);
  for (let i = 0; i < cantidad; i++) {
    posiciones[i * 3] = (Math.random() - 0.5) * 14;
    posiciones[i * 3 + 1] = (Math.random() - 0.5) * 8;
    posiciones[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1;
  }
  const geoPolvo = new THREE.BufferGeometry();
  geoPolvo.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
  const polvo = new THREE.Points(geoPolvo, new THREE.PointsMaterial({
    color: 0xffb27a, size: 0.025, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(polvo);

  /* ---------- Luces: clave blanca, contraluz brasa, relleno azul poste ---------- */
  scene.add(new THREE.AmbientLight(0xffffff, 0.12));
  const clave = new THREE.SpotLight(0xf2f5fa, 60, 22, 0.6, 0.7, 1.3);
  clave.position.set(2, 5, 6);
  clave.target.position.set(1.5, 0, 0);
  scene.add(clave, clave.target);
  const contraluz = new THREE.PointLight(0xff6a1f, 34, 12, 1.4);
  contraluz.position.set(3.5, 1.5, -2.5);
  const relleno = new THREE.PointLight(0x3d7bff, 9, 12, 1.6);
  relleno.position.set(-3, -1, 3);
  scene.add(contraluz, relleno);

  /* ---------- Encuadre: los modelos ocupan la mitad derecha (abajo en móvil) ---------- */
  const DISTANCIA = 8;
  const encuadre = { x: 1.5, y: 0, escala: 1 };
  alCambiarTamano((w, h) => {
    const mitadAlto = Math.tan(THREE.MathUtils.degToRad(15)) * DISTANCIA;
    const mitadAncho = mitadAlto * (w / h);
    if (w < 1024) {
      Object.assign(encuadre, { x: 0, y: -mitadAlto * 0.42, escala: Math.min(0.85, (mitadAncho * 1.4) / 2.4) });
    } else {
      Object.assign(encuadre, { x: mitadAncho * 0.42, y: -0.05, escala: Math.min(1.15, mitadAncho * 0.36) });
    }
    clave.target.position.x = encuadre.x;
  });

  function progreso() {
    const r = seccion.getBoundingClientRect();
    return limitar(-r.top / (r.height - window.innerHeight));
  }

  const puntero = { x: 0 };
  window.addEventListener('pointermove', (e) => { puntero.x = (e.clientX / window.innerWidth) * 2 - 1; }, { passive: true });

  const estado = { p: 0, camX: 0 };

  cadaCuadro((t, dt) => {
    estado.p = reducirMovimiento || dt === 0 ? progreso() : amortiguar(estado.p, progreso(), 8, dt);
    const p = estado.p;
    const activo = Math.min(modelos.length - 1, Math.floor(p * modelos.length));

    modelos.forEach((modelo, i) => {
      const objetivo = i === activo ? 1 : 0;
      modelo.mostrar = reducirMovimiento || dt === 0 ? objetivo : amortiguar(modelo.mostrar, objetivo, 7, dt);
      const e = suavizar(limitar(modelo.mostrar));
      modelo.grupo.visible = e > 0.01;
      if (!modelo.grupo.visible) return;

      /* El que se va sale hacia arriba y gira; el que entra sube desde abajo */
      const sentido = i < activo ? 1 : -1;
      const flotar = reducirMovimiento ? 0 : Math.sin(t * 0.8 + i) * 0.06;
      modelo.grupo.scale.setScalar(encuadre.escala * modelo.escala * (0.45 + 0.55 * e));
      modelo.grupo.position.set(encuadre.x, encuadre.y + flotar + (1 - e) * 1.4 * sentido, 0);
      const vaiven = reducirMovimiento ? 0 : Math.sin(t * 0.5 + i) * 0.12;
      modelo.grupo.rotation.y = modelo.giroY + vaiven + puntero.x * 0.2 + (1 - e) * 1.6 * sentido;
      modelo.actualizar(limitar(p * modelos.length - i), t);
    });

    estado.camX = amortiguar(estado.camX, puntero.x * 0.25, 2.5, dt || 1);
    camera.position.set(estado.camX, 0.2, DISTANCIA);
    camera.lookAt(0, 0, 0);

    if (!reducirMovimiento) {
      polvo.rotation.y = t * 0.02;
      polvo.position.y = Math.sin(t * 0.2) * 0.2;
    }
  });

  iniciar();
}
