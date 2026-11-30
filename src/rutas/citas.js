/* ============================================================
   /api/citas  ·  Agenda y cobro
   ------------------------------------------------------------
   - Un turno no puede pisar a otro ni salirse de la jornada
     del barbero. Se bloquea su fila mientras se valida, así
     dos pestañas no agendan el mismo hueco a la vez.
   - «Atendida» solo se marca cobrando: el turno y la caja
     quedan siempre de acuerdo.
   ============================================================ */
'use strict';

const express = require('express');
const { pool } = require('../db');
const { requerirSesion } = require('../auth');
const { normalizarTelefono } = require('./clientes');
const { enTransaccion, errorHttp, esFecha, esHora, aMin, aHora, hoy, enteroPositivo } = require('../util');

const rutas = express.Router();
rutas.use(requerirSesion);

const METODOS = ['efectivo', 'transferencia', 'tarjeta'];

const SELECCION = `
  SELECT ci.id, to_char(ci.fecha, 'YYYY-MM-DD') AS fecha, to_char(ci.hora, 'HH24:MI') AS hora,
         ci.duracion_min, ci.precio, ci.estado, ci.notas,
         ci.servicio_id, s.nombre AS servicio,
         ci.cliente_id, COALESCE(cl.nombre, ci.cliente_nombre) AS cliente_nombre,
         COALESCE(cl.telefono, ci.cliente_telefono) AS cliente_telefono,
         p.id AS pago_id, p.monto AS pago_monto, p.metodo AS pago_metodo
  FROM citas ci
  JOIN servicios s ON s.id = ci.servicio_id
  LEFT JOIN clientes cl ON cl.id = ci.cliente_id
  LEFT JOIN pagos p ON p.cita_id = ci.id
`;

function mapearCita(f) {
  return {
    id: f.id,
    fecha: f.fecha,
    hora: f.hora,
    duracionMin: f.duracion_min,
    precio: Number(f.precio),
    estado: f.estado,
    notas: f.notas || '',
    servicio: { id: f.servicio_id, nombre: f.servicio },
    cliente: { id: f.cliente_id, nombre: f.cliente_nombre, telefono: f.cliente_telefono || '' },
    pago: f.pago_id ? { id: f.pago_id, monto: Number(f.pago_monto), metodo: f.pago_metodo } : null
  };
}

async function buscarCita(db, id) {
  const { rows } = await db.query(`${SELECCION} WHERE ci.id = $1`, [id]);
  return rows.length ? mapearCita(rows[0]) : null;
}

/* Valida jornada y solapamiento. Debe llamarse dentro de una transacción. */
async function comprobarHueco(db, usuarioId, { fecha, hora, duracionMin, excluirId = 0 }) {
  const { rows: jornada } = await db.query(`
    SELECT to_char(hora_entrada, 'HH24:MI') AS entrada, to_char(hora_salida, 'HH24:MI') AS salida
    FROM usuarios WHERE id = $1
    FOR UPDATE
  `, [usuarioId]);

  const inicio = aMin(hora);
  const fin = inicio + duracionMin;
  const { entrada, salida } = jornada[0];
  if (inicio < aMin(entrada) || fin > aMin(salida)) {
    throw errorHttp(409, `Tu jornada es de ${entrada} a ${salida}; el turno terminaría a las ${aHora(fin)}.`);
  }

  const { rows: turnos } = await db.query(`
    SELECT to_char(hora, 'HH24:MI') AS hora, duracion_min, cliente_nombre
    FROM citas
    WHERE fecha = $1 AND estado <> 'cancelada' AND id <> $2
  `, [fecha, excluirId]);
  const choque = turnos.find((c) => aMin(c.hora) < fin && aMin(c.hora) + c.duracion_min > inicio);
  if (choque) {
    throw errorHttp(409, `Ya tenés a ${choque.cliente_nombre} de ${choque.hora} a ${aHora(aMin(choque.hora) + choque.duracion_min)}.`);
  }
}

async function leerServicio(db, servicioId) {
  const { rows } = await db.query(
    'SELECT duracion_min, precio FROM servicios WHERE id = $1 AND activo = TRUE', [servicioId]
  );
  if (!rows.length) throw errorHttp(400, 'El servicio no existe o está dado de baja.');
  return rows[0];
}

/* Devuelve el cliente: el elegido, uno existente con ese teléfono o uno nuevo. */
async function resolverCliente(db, cuerpo) {
  const clienteId = enteroPositivo(cuerpo.clienteId);
  if (clienteId) {
    const { rows } = await db.query('SELECT id, nombre, telefono FROM clientes WHERE id = $1', [clienteId]);
    if (!rows.length) throw errorHttp(400, 'El cliente no existe.');
    return rows[0];
  }

  const nombre = String(cuerpo.cliente?.nombre || '').trim();
  const telefonoCrudo = String(cuerpo.cliente?.telefono || '').trim();
  const telefono = normalizarTelefono(telefonoCrudo);
  if (nombre.length < 2) throw errorHttp(400, 'Escribí el nombre del cliente.');
  if (telefonoCrudo && !telefono) throw errorHttp(400, 'El teléfono debe tener al menos 7 dígitos.');

  if (telefono) {
    const { rows } = await db.query('SELECT id, nombre, telefono FROM clientes WHERE telefono = $1', [telefono]);
    if (rows.length) return rows[0];
  }
  const { rows } = await db.query(
    'INSERT INTO clientes (nombre, telefono) VALUES ($1, $2) RETURNING id, nombre, telefono', [nombre, telefono]
  );
  return rows[0];
}

function validarTurno(cuerpo = {}) {
  const servicioId = enteroPositivo(cuerpo.servicioId);
  const fecha = String(cuerpo.fecha || '');
  const hora = String(cuerpo.hora || '');
  const notas = String(cuerpo.notas || '').trim().slice(0, 500);

  if (!servicioId) return { error: 'Elegí un servicio.' };
  if (!esFecha(fecha)) return { error: 'La fecha no es válida.' };
  if (!esHora(hora)) return { error: 'La hora no es válida (HH:MM).' };
  return { datos: { servicioId, fecha, hora, notas } };
}

/* ---------- Lectura ---------- */

rutas.get('/', async (req, res, siguiente) => {
  const fecha = req.query.fecha ? String(req.query.fecha) : hoy();
  if (!esFecha(fecha)) return res.status(400).json({ error: 'La fecha no es válida.' });
  try {
    const { rows } = await pool.query(`${SELECCION} WHERE ci.fecha = $1 ORDER BY ci.hora`, [fecha]);
    res.json({ fecha, citas: rows.map(mapearCita) });
  } catch (error) {
    siguiente(error);
  }
});

rutas.get('/:id', async (req, res, siguiente) => {
  try {
    const cita = await buscarCita(pool, req.params.id);
    if (!cita) return res.status(404).json({ error: 'Turno no encontrado.' });
    res.json(cita);
  } catch (error) {
    siguiente(error);
  }
});

/* ---------- Agendar y reprogramar ---------- */

rutas.post('/', async (req, res, siguiente) => {
  const validacion = validarTurno(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  const d = validacion.datos;
  const estado = req.body.estado === 'confirmada' ? 'confirmada' : 'pendiente';

  try {
    const cita = await enTransaccion(async (db) => {
      const servicio = await leerServicio(db, d.servicioId);
      await comprobarHueco(db, req.usuario.id, { ...d, duracionMin: servicio.duracion_min });
      const cliente = await resolverCliente(db, req.body);

      const { rows } = await db.query(`
        INSERT INTO citas (servicio_id, cliente_id, cliente_nombre, cliente_telefono,
                           fecha, hora, duracion_min, precio, estado, notas)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id
      `, [d.servicioId, cliente.id, cliente.nombre, cliente.telefono,
          d.fecha, d.hora, servicio.duracion_min, servicio.precio, estado, d.notas || null]);
      return buscarCita(db, rows[0].id);
    });
    res.status(201).json(cita);
  } catch (error) {
    siguiente(error);
  }
});

rutas.put('/:id', async (req, res, siguiente) => {
  const validacion = validarTurno(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  const d = validacion.datos;

  try {
    const cita = await enTransaccion(async (db) => {
      const actual = await buscarCita(db, req.params.id);
      if (!actual) throw errorHttp(404, 'Turno no encontrado.');
      if (actual.estado === 'atendida' || actual.estado === 'cancelada') {
        throw errorHttp(409, 'Un turno atendido o cancelado no se puede reprogramar.');
      }

      /* Si cambia el servicio se toman su duración y precio actuales. */
      const servicio = d.servicioId === actual.servicio.id
        ? { duracion_min: actual.duracionMin, precio: actual.precio }
        : await leerServicio(db, d.servicioId);
      await comprobarHueco(db, req.usuario.id, { ...d, duracionMin: servicio.duracion_min, excluirId: actual.id });

      await db.query(`
        UPDATE citas SET servicio_id = $1, fecha = $2, hora = $3, duracion_min = $4, precio = $5, notas = $6
        WHERE id = $7
      `, [d.servicioId, d.fecha, d.hora, servicio.duracion_min, servicio.precio, d.notas || null, actual.id]);
      return buscarCita(db, actual.id);
    });
    res.json(cita);
  } catch (error) {
    siguiente(error);
  }
});

/* ---------- Estado: pendiente / confirmada / cancelada ---------- */

rutas.patch('/:id/estado', async (req, res, siguiente) => {
  const estado = req.body?.estado;
  if (!['pendiente', 'confirmada', 'cancelada'].includes(estado)) {
    return res.status(400).json({ error: 'Estado no válido. Para marcar como atendido, registrá el cobro.' });
  }
  try {
    const cita = await enTransaccion(async (db) => {
      const actual = await buscarCita(db, req.params.id);
      if (!actual) throw errorHttp(404, 'Turno no encontrado.');
      if (actual.estado === 'atendida') throw errorHttp(409, 'El turno ya fue cobrado. Anulá el cobro primero.');

      /* Al reactivar un turno cancelado hay que volver a comprobar el hueco. */
      if (actual.estado === 'cancelada' && estado !== 'cancelada') {
        await comprobarHueco(db, req.usuario.id, {
          fecha: actual.fecha, hora: actual.hora, duracionMin: actual.duracionMin, excluirId: actual.id
        });
      }
      await db.query('UPDATE citas SET estado = $1 WHERE id = $2', [estado, actual.id]);
      return buscarCita(db, actual.id);
    });
    res.json(cita);
  } catch (error) {
    siguiente(error);
  }
});

/* ---------- Cobro: atiende el turno y registra el pago ---------- */

rutas.post('/:id/cobro', async (req, res, siguiente) => {
  const metodo = req.body?.metodo;
  if (!METODOS.includes(metodo)) return res.status(400).json({ error: 'Elegí cómo pagó: efectivo, transferencia o tarjeta.' });

  try {
    const cita = await enTransaccion(async (db) => {
      const { rows } = await db.query(
        'SELECT id, estado, precio FROM citas WHERE id = $1 FOR UPDATE', [req.params.id]
      );
      if (!rows.length) throw errorHttp(404, 'Turno no encontrado.');
      const actual = rows[0];
      if (actual.estado === 'atendida') throw errorHttp(409, 'Este turno ya fue cobrado.');
      if (actual.estado === 'cancelada') throw errorHttp(409, 'No se puede cobrar un turno cancelado.');

      /* Por defecto se cobra el precio del turno; se puede ajustar (propina, descuento). */
      const monto = req.body.monto === undefined || req.body.monto === '' ? Number(actual.precio) : Number(req.body.monto);
      if (!Number.isFinite(monto) || monto < 0) throw errorHttp(400, 'El monto no es válido.');

      await db.query('INSERT INTO pagos (cita_id, monto, metodo) VALUES ($1, $2, $3)', [actual.id, monto, metodo]);
      await db.query("UPDATE citas SET estado = 'atendida' WHERE id = $1", [actual.id]);
      return buscarCita(db, actual.id);
    });
    res.status(201).json(cita);
  } catch (error) {
    siguiente(error);
  }
});

/* Anular un cobro mal cargado. El turno vuelve a «confirmada». */
rutas.delete('/:id/cobro', async (req, res, siguiente) => {
  try {
    const cita = await enTransaccion(async (db) => {
      const { rowCount } = await db.query('DELETE FROM pagos WHERE cita_id = $1', [req.params.id]);
      if (!rowCount) throw errorHttp(404, 'Ese turno no tiene cobro registrado.');
      await db.query("UPDATE citas SET estado = 'confirmada' WHERE id = $1", [req.params.id]);
      return buscarCita(db, req.params.id);
    });
    res.json(cita);
  } catch (error) {
    siguiente(error);
  }
});

module.exports = rutas;
