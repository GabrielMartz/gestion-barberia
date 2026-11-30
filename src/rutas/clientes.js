/* ============================================================
   /api/clientes  ·  Ficha de clientes con historial
   ============================================================ */
'use strict';

const express = require('express');
const { pool } = require('../db');
const { requerirSesion } = require('../auth');

const rutas = express.Router();
rutas.use(requerirSesion);

function mapearCliente(fila) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    telefono: fila.telefono || '',
    notas: fila.notas || '',
    visitas: fila.visitas ?? 0,
    cancelaciones: fila.cancelaciones ?? 0,
    ultimaVisita: fila.ultima_visita || null
  };
}

/* Solo dígitos y un «+» inicial: así «300 123 4567» y «3001234567» son el mismo cliente. */
function normalizarTelefono(valor) {
  const limpio = String(valor || '').trim().replace(/(?!^\+)[^\d]/g, '');
  return limpio.length >= 7 ? limpio : null;
}

function validarCliente(cuerpo = {}) {
  const nombre = String(cuerpo.nombre || '').trim();
  const telefonoCrudo = String(cuerpo.telefono || '').trim();
  const telefono = normalizarTelefono(telefonoCrudo);
  const notas = String(cuerpo.notas || '').trim();

  if (nombre.length < 2) return { error: 'El nombre debe tener al menos 2 caracteres.' };
  if (telefonoCrudo && !telefono) return { error: 'El teléfono debe tener al menos 7 dígitos.' };
  return { datos: { nombre, telefono, notas } };
}

const RESUMEN = `
  c.id, c.nombre, c.telefono, c.notas,
  COUNT(ci.id) FILTER (WHERE ci.estado = 'atendida')::int AS visitas,
  COUNT(ci.id) FILTER (WHERE ci.estado = 'cancelada')::int AS cancelaciones,
  to_char(MAX(ci.fecha) FILTER (WHERE ci.estado = 'atendida'), 'YYYY-MM-DD') AS ultima_visita
`;

/* Búsqueda por nombre o teléfono (para el autocompletado de la agenda). */
rutas.get('/', async (req, res, siguiente) => {
  const termino = String(req.query.q || '').trim();
  const telefono = termino.replace(/[^\d]/g, '');
  try {
    const { rows } = await pool.query(`
      SELECT ${RESUMEN}
      FROM clientes c
      LEFT JOIN citas ci ON ci.cliente_id = c.id
      WHERE $1 = '' OR c.nombre ILIKE '%' || $1 || '%' OR ($2 <> '' AND c.telefono LIKE '%' || $2 || '%')
      GROUP BY c.id
      ORDER BY MAX(ci.fecha) DESC NULLS LAST, c.nombre
      LIMIT 50
    `, [termino, telefono]);
    res.json(rows.map(mapearCliente));
  } catch (error) {
    siguiente(error);
  }
});

rutas.get('/:id', async (req, res, siguiente) => {
  try {
    const { rows } = await pool.query(`
      SELECT ${RESUMEN} FROM clientes c LEFT JOIN citas ci ON ci.cliente_id = c.id
      WHERE c.id = $1 GROUP BY c.id
    `, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const { rows: historial } = await pool.query(`
      SELECT ci.id, to_char(ci.fecha, 'YYYY-MM-DD') AS fecha, to_char(ci.hora, 'HH24:MI') AS hora,
             ci.estado, ci.precio, s.nombre AS servicio
      FROM citas ci
      JOIN servicios s ON s.id = ci.servicio_id
      WHERE ci.cliente_id = $1
      ORDER BY ci.fecha DESC, ci.hora DESC
      LIMIT 30
    `, [req.params.id]);

    res.json({
      ...mapearCliente(rows[0]),
      historial: historial.map((h) => ({ ...h, precio: Number(h.precio) }))
    });
  } catch (error) {
    siguiente(error);
  }
});

rutas.post('/', async (req, res, siguiente) => {
  const validacion = validarCliente(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  const { nombre, telefono, notas } = validacion.datos;
  try {
    const { rows } = await pool.query(
      'INSERT INTO clientes (nombre, telefono, notas) VALUES ($1, $2, $3) RETURNING *',
      [nombre, telefono, notas]
    );
    res.status(201).json(mapearCliente(rows[0]));
  } catch (error) {
    siguiente(error);
  }
});

rutas.put('/:id', async (req, res, siguiente) => {
  const validacion = validarCliente(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  const { nombre, telefono, notas } = validacion.datos;
  try {
    const { rows } = await pool.query(
      'UPDATE clientes SET nombre = $1, telefono = $2, notas = $3 WHERE id = $4 RETURNING *',
      [nombre, telefono, notas, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Cliente no encontrado.' });
    res.json(mapearCliente(rows[0]));
  } catch (error) {
    siguiente(error);
  }
});

module.exports = { rutas, normalizarTelefono };
