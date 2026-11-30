/* ============================================================
   src/util.js  ·  Utilidades compartidas por las rutas
   ============================================================ */
'use strict';

const { pool } = require('./db');

/* Ejecuta `trabajo(cliente)` dentro de BEGIN/COMMIT; si falla, ROLLBACK. */
async function enTransaccion(trabajo) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}

/* Error con código HTTP: el manejador global lo devuelve tal cual. */
function errorHttp(estado, mensaje) {
  const error = new Error(mensaje);
  error.estado = estado;
  return error;
}

const esFecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const esHora = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const aMin = (hora) => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/* Fecha local del servidor en formato YYYY-MM-DD (la barbería trabaja en su hora local). */
function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function enteroPositivo(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = { enTransaccion, errorHttp, esFecha, esHora, aMin, aHora, hoy, enteroPositivo };
