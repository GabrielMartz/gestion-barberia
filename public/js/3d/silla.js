/* ============================================================
   Hero · Sillón de barbero procedural sobre rocas iluminadas.
   Se modela con primitivas (sin archivos .glb) para que la
   escena pese unos pocos KB y cargue al instante.
   ============================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { crearEscena, texturaRadial, amortiguar, limitar, reducirMovimiento } from './comun.js';

const canvas = document.getElementById('escena-silla');
const escena = canvas && crearEscena(canvas, { fov: 28 });

if (!escena) {
  document.getElementById('silla-respaldo')?.removeAttribute('hidden');
  document.dispatchEvent(new CustomEvent('escena:lista', { detail: 'escena-silla' }));
} else {
  const { scene, camera, cadaCuadro, alCambiarTamano, iniciar } = escena;

  /* ---------- Materiales ---------- */
  const cromo = new THREE.MeshStandardMaterial({ color: 0xd4d8de, metalness: 1, roughness: 0.22 });
  const metalOscuro = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.85, roughness: 0.38 });
  const cuero = new THREE.MeshPhysicalMaterial({
    color: 0x1b1d21, roughness: 0.5, metalness: 0,
    clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.6, sheenColor: new THREE.Color(0x553322)
  });
  const brasa = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff6a1f, emissiveIntensity: 3.2 });
  const roca = new THREE.MeshStandardMaterial({ color: 0x2a1b13, roughness: 0.95, flatShading: true });

  const caja = (w, h, d, r, mat) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const cilindro = (rt, rb, h, mat, seg = 48) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  /* ---------- Sillón ---------- */
  const silla = new THREE.Group();

  const base = cilindro(0.72, 0.8, 0.07, cromo, 96);
  base.position.y = 0.035;
  const anilloBase = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.012, 8, 96), brasa);
  anilloBase.rotation.x = Math.PI / 2;
  anilloBase.position.y = 0.075;

  const fuelle = cilindro(0.2, 0.24, 0.12, metalOscuro);
  fuelle.position.y = 0.13;
  const columna = cilindro(0.11, 0.13, 0.5, cromo);
  columna.position.y = 0.42;

  const plataforma = caja(1.0, 0.08, 0.95, 0.03, metalOscuro);
  plataforma.position.y = 0.7;

  const asiento = caja(1.0, 0.24, 0.98, 0.1, cuero);
  asiento.position.set(0, 0.86, 0.02);

  /* Respaldo inclinado con costuras de luz a los lados */
  const respaldo = new THREE.Group();
  const respaldoCuero = caja(0.94, 1.1, 0.2, 0.09, cuero);
  respaldo.add(respaldoCuero);
  for (const lado of [-1, 1]) {
    const tira = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.92, 0.02), brasa);
    tira.position.set(lado * 0.48, 0, 0.04);
    respaldo.add(tira);
  }
  const tiraSuperior = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.018, 0.02), brasa);
  tiraSuperior.position.set(0, 0.42, 0.105);
  respaldo.add(tiraSuperior);
  respaldo.position.set(0, 1.5, -0.44);
  respaldo.rotation.x = -0.2;

  /* Cabecero sobre varilla cromada */
  const varilla = cilindro(0.025, 0.025, 0.32, cromo, 16);
  varilla.position.set(0, 2.12, -0.58);
  varilla.rotation.x = -0.2;
  const cabecero = caja(0.5, 0.2, 0.17, 0.08, cuero);
  cabecero.position.set(0, 2.3, -0.6);
  cabecero.rotation.x = -0.2;

  /* Apoyabrazos: soporte cromado + almohadilla */
  for (const lado of [-1, 1]) {
    const soporte = cilindro(0.03, 0.03, 0.34, cromo, 16);
    soporte.position.set(lado * 0.58, 0.96, 0.25);
    const soporteTrasero = soporte.clone();
    soporteTrasero.position.z = -0.25;
    const almohadilla = caja(0.17, 0.1, 0.86, 0.045, cuero);
    almohadilla.position.set(lado * 0.58, 1.17, 0.02);
    const luz = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.7), brasa);
    luz.position.set(lado * 0.668, 1.17, 0.02);
    silla.add(soporte, soporteTrasero, almohadilla, luz);
  }

  /* Apoyapiés */
  const brazoPie = caja(0.08, 0.06, 0.5, 0.02, cromo);
  brazoPie.position.set(0, 0.55, 0.66);
  brazoPie.rotation.x = 0.7;
  const placaPie = caja(0.62, 0.035, 0.28, 0.015, metalOscuro);
  placaPie.position.set(0, 0.36, 0.86);
  placaPie.rotation.x = 0.25;
  const filoPie = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.012, 0.012), brasa);
  filoPie.position.set(0, 0.37, 1.0);

  /* Palanca hidráulica */
  const palanca = cilindro(0.018, 0.018, 0.4, cromo, 12);
  palanca.position.set(0.32, 0.5, 0.2);
  palanca.rotation.z = -0.9;
  const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), brasa);
  pomo.position.set(0.48, 0.62, 0.2);

  silla.add(base, anilloBase, fuelle, columna, plataforma, asiento, respaldo, varilla, cabecero,
    brazoPie, placaPie, filoPie, palanca, pomo);
  silla.rotation.y = -0.55;
  scene.add(silla);

  /* ---------- Suelo de rocas con brasa detrás ---------- */
  const rocas = new THREE.Group();
  const azar = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 22; i++) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const f = 0.75 + azar() * 0.45;
      pos.setXYZ(v, pos.getX(v) * f, pos.getY(v) * f * 0.7, pos.getZ(v) * f);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roca);
    /* Solo el semicírculo trasero y los flancos: el frente queda despejado */
    const angulo = Math.PI * (0.92 + azar() * 1.16);
    const radio = 1.5 + azar() * 2.4;
    const escala = 0.14 + azar() * 0.32 * (radio / 3);
    m.position.set(Math.cos(angulo) * radio * 1.5, -0.1 + escala * 0.2, Math.sin(angulo) * radio * 0.8 - 0.4);
    m.scale.setScalar(escala);
    m.rotation.set(azar() * 3, azar() * 3, azar() * 3);
    m.castShadow = true; m.receiveShadow = true;
    rocas.add(m);
  }
  scene.add(rocas);

  const suelo = new THREE.Mesh(
    new THREE.CircleGeometry(7, 64),
    new THREE.MeshStandardMaterial({
      color: 0x120c09, roughness: 1, transparent: true,
      alphaMap: texturaRadial('#ffffff', '#000000')
    })
  );
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  scene.add(suelo);

  /* Halo de brasa detrás del sillón (sprite aditivo: brillo barato, sin postproceso) */
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texturaRadial('rgba(255,110,40,0.85)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  }));
  halo.scale.set(6.5, 4, 1);
  halo.position.set(0, 0.6, -2.4);
  scene.add(halo);

  /* ---------- Luces ---------- */
  scene.add(new THREE.HemisphereLight(0x9fb3c8, 0x1a0d05, 0.35));

  const clave = new THREE.SpotLight(0xe8eef8, 38, 18, 0.45, 0.6, 1.4);
  clave.position.set(2.5, 6, 4);
  clave.target.position.set(0, 1, 0);
  clave.castShadow = true;
  clave.shadow.mapSize.set(1024, 1024);
  clave.shadow.bias = -0.0004;
  scene.add(clave, clave.target);

  const contraIzq = new THREE.PointLight(0xff6a1f, 22, 9, 1.6);
  contraIzq.position.set(-2.4, 1.6, -2.2);
  const contraDer = new THREE.PointLight(0xff8a3a, 18, 9, 1.6);
  contraDer.position.set(2.6, 1.0, -1.8);
  const rasante = new THREE.PointLight(0xff5a10, 10, 6, 1.8);
  rasante.position.set(0, 0.25, 2.2);
  scene.add(contraIzq, contraDer, rasante);

  /* ---------- Cámara adaptable ---------- */
  const objetivo = new THREE.Vector3(0, 1.05, 0);
  let distanciaBase = 8;
  alCambiarTamano((w, h) => {
    const aspecto = w / h;
    distanciaBase = aspecto < 1 ? 10.5 : aspecto < 1.6 ? 8.2 : 6.9;
  });

  /* ---------- Interacción: parallax con el puntero + scroll ---------- */
  const puntero = { x: 0, y: 0 };
  window.addEventListener('pointermove', (e) => {
    puntero.x = (e.clientX / window.innerWidth) * 2 - 1;
    puntero.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  const estado = { rot: -0.55, camX: 0, camY: 1.7, entrada: reducirMovimiento ? 1 : 0 };

  cadaCuadro((t, dt) => {
    const scroll = limitar(window.scrollY / window.innerHeight);

    /* Entrada: el sillón sube desde las rocas */
    estado.entrada = amortiguar(estado.entrada, 1, 1.8, dt);
    silla.position.y = (1 - estado.entrada) * -0.9;

    const giroIdle = reducirMovimiento ? 0 : Math.sin(t * 0.35) * 0.18;
    estado.rot = amortiguar(estado.rot, -0.55 + giroIdle + puntero.x * 0.35 + scroll * 1.4, 3, dt);
    silla.rotation.y = estado.rot;

    estado.camX = amortiguar(estado.camX, puntero.x * 0.5, 2.5, dt);
    estado.camY = amortiguar(estado.camY, 1.7 - puntero.y * 0.3 + scroll * 1.2, 2.5, dt);
    camera.position.set(estado.camX, estado.camY, distanciaBase + scroll * 2);
    camera.lookAt(objetivo);

    /* Las luces de brasa respiran levemente */
    const pulso = reducirMovimiento ? 1 : 0.9 + Math.sin(t * 1.3) * 0.1;
    brasa.emissiveIntensity = 3.2 * pulso;
    contraIzq.intensity = 22 * pulso;
  });

  iniciar();
}
