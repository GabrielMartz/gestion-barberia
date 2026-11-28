/* ============================================================
   Utilidades compartidas por las escenas Three.js.
   - Renderer transparente sobre el fondo CSS
   - Redimensionado automático por ResizeObserver
   - El bucle solo corre si el lienzo está en pantalla
   ============================================================ */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function crearEscena(canvas, { fov = 30 } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);

  /* Reflejos de estudio para el cromo, muy tenues: la luz manda la brasa */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const tareas = [];
  const alRedimensionar = [];
  let enPantalla = false;
  let corriendo = false;
  const reloj = new THREE.Clock();

  function redimensionar() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    alRedimensionar.forEach((fn) => fn(w, h));
    if (!corriendo) renderer.render(scene, camera);
  }
  new ResizeObserver(redimensionar).observe(canvas);

  function cuadro() {
    if (!enPantalla || document.hidden) { corriendo = false; return; }
    const dt = Math.min(reloj.getDelta(), 0.05);
    const t = reloj.elapsedTime;
    tareas.forEach((fn) => fn(t, dt));
    renderer.render(scene, camera);
    requestAnimationFrame(cuadro);
  }

  function arrancar() {
    if (corriendo || !enPantalla || document.hidden) return;
    corriendo = true;
    reloj.getDelta();
    requestAnimationFrame(cuadro);
  }

  new IntersectionObserver(([entrada]) => {
    enPantalla = entrada.isIntersecting;
    arrancar();
  }, { rootMargin: '100px' }).observe(canvas);
  document.addEventListener('visibilitychange', arrancar);

  return {
    THREE, renderer, scene, camera,
    cadaCuadro: (fn) => tareas.push(fn),
    alCambiarTamano: (fn) => alRedimensionar.push(fn),
    iniciar() {
      /* Compila los shaders antes del primer cuadro: es lo que más tarda */
      redimensionar();
      /* Un paso de animación sin avance de tiempo: ubica cámara y modelos antes de dibujar */
      tareas.forEach((fn) => fn(0, 0));
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      requestAnimationFrame(() => {
        canvas.classList.add('listo');
        document.dispatchEvent(new CustomEvent('escena:lista', { detail: canvas.id }));
      });
    }
  };
}

/* Textura radial para halos de luz (sprites aditivos) y sombras de contacto */
export function texturaRadial(colorInterior, colorExterior = 'rgba(0,0,0,0)') {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 256;
  const ctx = lienzo.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, colorInterior);
  g.addColorStop(1, colorExterior);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/* Interpolación suave hacia un objetivo, independiente de los FPS */
export const amortiguar = (actual, objetivo, velocidad, dt) =>
  actual + (objetivo - actual) * (1 - Math.exp(-velocidad * dt));

export const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const suavizar = (t) => t * t * (3 - 2 * t);
