/* ============================================================
   /api/servicios  ·  Catálogo de servicios
   La lectura es pública (la landing muestra la carta);
   crear, editar y dar de baja pide sesión.
   ============================================================ */
'use strict';

const express = require('express');
const { pool } = require('../db');
const { requerirSesion } = require('../auth');

const rutas = express.Router();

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

rutas.get('/', async (req, res, siguiente) => {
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

rutas.get('/:id', async (req, res, siguiente) => {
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

rutas.post('/', requerirSesion, async (req, res, siguiente) => {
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

rutas.put('/:id', requerirSesion, async (req, res, siguiente) => {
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

/* Baja lógica: se mantiene el historial para las citas anteriores. */
rutas.delete('/:id', requerirSesion, async (req, res, siguiente) => {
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

module.exports = rutas;
