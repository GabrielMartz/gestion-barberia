/* ============================================================
   db/migrar.js  ·  Aplica db/schema.sql con la conexión de .env
   Sirve en cualquier sistema (no necesita psql) y es lo que
   corre el servidor en la nube en cada deploy.
   Uso:  npm run db:migrar
   El schema es repetible: correrlo de nuevo no pierde datos.
   ============================================================ */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../src/db');

async function migrar() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(schema);
    await cliente.query('COMMIT');
    const { rows } = await cliente.query('SELECT current_database() AS base');
    console.log(`Schema aplicado en «${rows[0].base}».`);
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
    await pool.end();
  }
}

migrar().catch((error) => {
  console.error('No se pudo aplicar el schema:', error.message);
  process.exit(1);
});
