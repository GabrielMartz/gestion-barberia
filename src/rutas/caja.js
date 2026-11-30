/* ============================================================
   /api/caja  ·  Cierre del día
   ============================================================ */
'use strict';

const express = require('express');
const { pool } = require('../db');
const { requerirSesion } = require('../auth');
const { esFecha, hoy } = require('../util');

const rutas = express.Router();
rutas.use(requerirSesion);

rutas.get('/', async (req, res, siguiente) => {
  const fecha = req.query.fecha ? String(req.query.fecha) : hoy();
  if (!esFecha(fecha)) return res.status(400).json({ error: 'La fecha no es válida.' });

  try {
    const { rows: pagos } = await pool.query(`
      SELECT p.id, p.monto, p.metodo, ci.id AS cita_id, to_char(ci.hora, 'HH24:MI') AS hora,
             COALESCE(cl.nombre, ci.cliente_nombre) AS cliente, s.nombre AS servicio
      FROM pagos p
      JOIN citas ci ON ci.id = p.cita_id
      JOIN servicios s ON s.id = ci.servicio_id
      LEFT JOIN clientes cl ON cl.id = ci.cliente_id
      WHERE ci.fecha = $1
      ORDER BY ci.hora
    `, [fecha]);

    const { rows: pendientes } = await pool.query(`
      SELECT COUNT(*)::int AS cantidad, COALESCE(SUM(precio), 0) AS monto
      FROM citas
      WHERE fecha = $1 AND estado IN ('pendiente', 'confirmada')
    `, [fecha]);

    const porMetodo = { efectivo: 0, transferencia: 0, tarjeta: 0 };
    let total = 0;

    const movimientos = pagos.map((p) => {
      const monto = Number(p.monto);
      total += monto;
      porMetodo[p.metodo] += monto;
      return {
        id: p.id,
        citaId: p.cita_id,
        hora: p.hora,
        cliente: p.cliente,
        servicio: p.servicio,
        metodo: p.metodo,
        monto
      };
    });

    res.json({
      fecha,
      total,
      servicios: movimientos.length,
      ticketPromedio: movimientos.length ? Math.round(total / movimientos.length) : 0,
      porMetodo,
      porCobrar: { turnos: pendientes[0].cantidad, monto: Number(pendientes[0].monto) },
      movimientos
    });
  } catch (error) {
    siguiente(error);
  }
});

module.exports = rutas;
