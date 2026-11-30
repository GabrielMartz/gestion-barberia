/* ============================================================
   src/db.js  ·  Pool de conexiones a PostgreSQL
   La configuración se lee de .env (ver .env.example):
   - En la nube (Neon, Render, Railway…): DATABASE_URL, con SSL.
   - En local: DB_HOST, DB_PORT, DB_NAME, DB_USER y DB_PASSWORD.
   ============================================================ */
'use strict';

require('dotenv').config();
const { Pool } = require('pg');

const comunes = {
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
};

const pool = process.env.DATABASE_URL
  ? new Pool({
      ...comunes,
      connectionString: process.env.DATABASE_URL,
      /* Las bases administradas exigen SSL; DB_SSL=false lo apaga si no hace falta. */
      ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false }
    })
  : new Pool({
      ...comunes,
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME || 'gestion_barberia',
      user: process.env.DB_USER || 'barberia_user',
      password: process.env.DB_PASSWORD || ''
    });

pool.on('error', (error) => {
  console.error('[pg] Error inesperado en el pool:', error.message);
});

/* Consulta mínima para comprobar que el backend "ve" la base de datos. */
async function probarConexion() {
  const { rows } = await pool.query(
    'SELECT NOW() AS ahora, current_database() AS base, current_user AS usuario'
  );
  return rows[0];
}

module.exports = { pool, probarConexion };
