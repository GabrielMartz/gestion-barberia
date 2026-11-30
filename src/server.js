/* ============================================================
   src/server.js  ·  Backend de la barbería (Express + PostgreSQL)
   ------------------------------------------------------------
   Programa para el barbero que atiende a sus clientes:
     /api/auth       Ingreso, sesión, jornada y contraseña
     /api/servicios  Catálogo (lectura pública, gestión con sesión)
     /api/clientes   Fichas con historial
     /api/citas      Agenda y cobro de turnos
     /api/caja       Cierre del día
   Frontend estático hecho con Tailwind en /

   Uso:  npm run dev     (recarga automática)
         npm start       (producción)
   ============================================================ */
'use strict';

require('dotenv').config();
const path = require('node:path');
const express = require('express');
const { probarConexion } = require('./db');
const auth = require('./auth');

const app = express();
const PUERTO = Number(process.env.PORT) || 3000;
const PUBLICO = path.join(__dirname, '..', 'public');

/* Detrás de un proxy (Render, Railway, localtunnel…) req.secure y req.ip
   tienen que reflejar al visitante real: así la cookie sale con «Secure»
   y el límite de intentos de login cuenta por persona.
   En la nube: TRUST_PROXY=1 (un proxy delante). En local alcanza con loopback. */
const confianza = process.env.TRUST_PROXY;
app.set('trust proxy', confianza === undefined ? 'loopback' : /^d+$/.test(confianza) ? Number(confianza) : confianza);

app.use(express.json());
app.use(auth.cargarSesion);

/* El panel exige sesión: sin ella se redirige a la pantalla de ingreso. */
app.get(['/panel', '/panel.html'], (req, res) => {
  if (!req.usuario) return res.redirect('/ingresar.html');
  res.sendFile(path.join(PUBLICO, 'panel.html'));
});

app.use(express.static(PUBLICO));

/* Three.js se sirve desde node_modules: los modelos 3D funcionan sin CDN. */
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three')));

/* Registro sencillo de cada petición en consola. */
app.use((req, res, siguiente) => {
  const inicio = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - inicio;
    console.log(`  ${req.method.padEnd(6)} ${req.originalUrl.padEnd(34)} -> ${res.statusCode} (${ms} ms)`);
  });
  siguiente();
});

/* ------------------------------------------------------------
   Healthcheck: confirma que Express y PostgreSQL están vivos.
   ------------------------------------------------------------ */
app.get('/api/salud', async (req, res) => {
  try {
    const info = await probarConexion();
    res.json({
      ok: true,
      servicio: 'gestion-barberia',
      baseDeDatos: 'conectada',
      nombre: info.base,
      usuario: info.usuario,
      horaServidor: info.ahora
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      baseDeDatos: 'sin conexión',
      detalle: error.message
    });
  }
});

/* ------------------------------------------------------------
   Módulos
   ------------------------------------------------------------ */
app.use('/api/auth', auth.rutas);
app.use('/api/servicios', require('./rutas/servicios'));
app.use('/api/clientes', require('./rutas/clientes').rutas);
app.use('/api/citas', require('./rutas/citas'));
app.use('/api/caja', require('./rutas/caja'));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

/* ------------------------------------------------------------
   Manejo de errores
   ------------------------------------------------------------ */

/* Mensajes para las restricciones UNIQUE de la base. */
const DUPLICADOS = {
  servicios_nombre_key: 'Ya existe un servicio con ese nombre.',
  clientes_telefono_key: 'Ya hay un cliente con ese teléfono.',
  usuarios_email_key: 'Ese email ya está en uso.',
  pagos_cita_id_key: 'Este turno ya fue cobrado.'
};

app.use((error, req, res, next) => {
  /* Errores esperados lanzados por las rutas (errorHttp) */
  if (error.estado) return res.status(error.estado).json({ error: error.message });

  /* JSON mal formado en el cuerpo */
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido.' });
  }

  console.error('[error]', error.message);

  if (error.code === '23505') {
    return res.status(409).json({ error: DUPLICADOS[error.constraint] || 'Ese registro ya existe.' });
  }
  if (error.code === '22P02') {
    return res.status(400).json({ error: 'El id debe ser un número entero.' });
  }

  res.status(500).json({ error: 'Error interno del servidor.' });
});

if (require.main === module) {
  app.listen(PUERTO, () => {
    console.log('');
    console.log('==============================================');
    console.log('  Barbería · Backend iniciado');
    console.log(`  URL      : http://localhost:${PUERTO}`);
    console.log(`  Panel    : http://localhost:${PUERTO}/panel.html`);
    console.log(`  Salud    : http://localhost:${PUERTO}/api/salud`);
    console.log('  Base     : PostgreSQL (' + (process.env.DB_NAME || 'gestion_barberia') + ')');
    console.log('==============================================');
    console.log('');
  });
}

module.exports = app;
