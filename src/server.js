/* ============================================================
   src/server.js  ·  Backend de la barbería (Express + PostgreSQL)
   ------------------------------------------------------------
   Parte entregable para el taller:
     1. Servidor escuchando en http://localhost:3000
     2. Conexión real a PostgreSQL con healthcheck en /api/salud
     3. CRUD del catálogo de servicios en /api/servicios
     4. Frontend estático hecho con Tailwind en /

   Uso:  npm run dev     (recarga automática)
         npm start       (producción)
   ============================================================ */
'use strict';

require('dotenv').config();
const path = require('node:path');
const express = require('express');
const { pool, probarConexion } = require('./db');

const app = express();
const PUERTO = Number(process.env.PORT) || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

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
   Utilidades del módulo de servicios
   ------------------------------------------------------------ */

/* PostgreSQL devuelve NUMERIC como string; lo convertimos a número. */
function mapearServicio(fila) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion || '',
    duracionMin: fila.duracion_min,
    precio: Number(fila.precio),
    activo: fila.activo,
    creadoEn: fila.creado_en
  };
}

function validarServicio(cuerpo = {}) {
  const nombre = String(cuerpo.nombre || '').trim();
  const descripcion = String(cuerpo.descripcion || '').trim();
  const duracionMin = Number(cuerpo.duracionMin);
  const precio = Number(cuerpo.precio);

  if (nombre.length < 3) return { error: 'El nombre debe tener al menos 3 caracteres.' };
  if (!Number.isInteger(duracionMin) || duracionMin <= 0) {
    return { error: 'La duración debe ser un número entero mayor que 0.' };
  }
  if (!Number.isFinite(precio) || precio < 0) {
    return { error: 'El precio debe ser un número mayor o igual que 0.' };
  }

  return { datos: { nombre, descripcion, duracionMin, precio } };
}

/* ------------------------------------------------------------
   CRUD de servicios
   ------------------------------------------------------------ */

app.get('/api/servicios', async (req, res, siguiente) => {
  try {
    const { rows } = await pool.query(`
      SELECT id, nombre, descripcion, duracion_min, precio, activo, creado_en
      FROM servicios
      WHERE activo = TRUE
      ORDER BY id ASC
    `);
    res.json(rows.map(mapearServicio));
  } catch (error) {
    siguiente(error);
  }
});

app.get('/api/servicios/:id', async (req, res, siguiente) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, descripcion, duracion_min, precio, activo, creado_en
       FROM servicios WHERE id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Servicio no encontrado.' });
    }
    res.json(mapearServicio(rows[0]));
  } catch (error) {
    siguiente(error);
  }
});

app.post('/api/servicios', async (req, res, siguiente) => {
  const validacion = validarServicio(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });

  const { nombre, descripcion, duracionMin, precio } = validacion.datos;
  try {
    const { rows } = await pool.query(`
      INSERT INTO servicios (nombre, descripcion, duracion_min, precio)
      VALUES ($1, $2, $3, $4)
      RETURNING id, nombre, descripcion, duracion_min, precio, activo, creado_en
    `, [nombre, descripcion, duracionMin, precio]);

    res.status(201).json(mapearServicio(rows[0]));
  } catch (error) {
    siguiente(error);
  }
});

app.put('/api/servicios/:id', async (req, res, siguiente) => {
  const validacion = validarServicio(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });

  const { nombre, descripcion, duracionMin, precio } = validacion.datos;
  try {
    const { rows } = await pool.query(`
      UPDATE servicios
      SET nombre = $1, descripcion = $2, duracion_min = $3, precio = $4
      WHERE id = $5
      RETURNING id, nombre, descripcion, duracion_min, precio, activo, creado_en
    `, [nombre, descripcion, duracionMin, precio, req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Servicio no encontrado.' });
    }
    res.json(mapearServicio(rows[0]));
  } catch (error) {
    siguiente(error);
  }
});

/* Baja lógica: se mantiene el historial para futuras citas. */
app.delete('/api/servicios/:id', async (req, res, siguiente) => {
  try {
    const { rowCount } = await pool.query(
      'UPDATE servicios SET activo = FALSE WHERE id = $1 AND activo = TRUE',
      [req.params.id]
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Servicio no encontrado.' });
    }
    res.json({ ok: true, mensaje: 'Servicio dado de baja.' });
  } catch (error) {
    siguiente(error);
  }
});

/* ------------------------------------------------------------
   Manejo de errores
   ------------------------------------------------------------ */
app.use((error, req, res, next) => {
  console.error('[error]', error.message);

  if (error.code === '23505') {
    return res.status(409).json({ error: 'Ya existe un servicio con ese nombre.' });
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
    console.log(`  API      : http://localhost:${PUERTO}/api/servicios`);
    console.log(`  Salud    : http://localhost:${PUERTO}/api/salud`);
    console.log('  Base     : PostgreSQL (' + (process.env.DB_NAME || 'gestion_barberia') + ')');
    console.log('==============================================');
    console.log('');
  });
}

module.exports = app;
