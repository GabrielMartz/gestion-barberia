/* ============================================================
   src/auth.js  ·  Acceso al panel (login, sesión y ajustes)
   ------------------------------------------------------------
   Sin dependencias nuevas: todo con el módulo crypto de Node.
   - Las claves se guardan con scrypt + sal aleatoria.
   - La sesión es un token aleatorio en una cookie HttpOnly;
     en la base solo se guarda su hash SHA-256.
   - Una sola cuenta: la del barbero que usa el programa.
   ============================================================ */
'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const express = require('express');
const { pool } = require('./db');
const { esHora, aMin } = require('./util');

const scrypt = promisify(crypto.scrypt);

const COOKIE = 'navaja_sesion';
const DURACION_SESION_MS = 7 * 24 * 60 * 60 * 1000; /* 7 días: el celular del barbero queda logueado */
const LARGO_MIN_CLAVE = 8;

/* ---------- Claves ---------- */

async function hashearClave(clave) {
  const sal = crypto.randomBytes(16);
  const hash = await scrypt(clave, sal, 64);
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`;
}

async function verificarClave(clave, guardado) {
  const [algoritmo, salHex, hashHex] = String(guardado).split('$');
  if (algoritmo !== 'scrypt' || !salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = await scrypt(clave, Buffer.from(salHex, 'hex'), esperado.length);
  return crypto.timingSafeEqual(esperado, calculado);
}

/* Hash de relleno: si el email no existe igual se calcula scrypt,
   así la respuesta tarda lo mismo y no delata qué emails existen. */
const hashDeRelleno = hashearClave(crypto.randomBytes(16).toString('hex'));

function validarClave(clave) {
  if (typeof clave !== 'string' || clave.length < LARGO_MIN_CLAVE) {
    return `La contraseña debe tener al menos ${LARGO_MIN_CLAVE} caracteres.`;
  }
  if (clave.length > 200) return 'La contraseña es demasiado larga.';
  return null;
}

function normalizarEmail(email) {
  const limpio = String(email || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio) && limpio.length <= 150 ? limpio : null;
}

/* ---------- Sesiones ---------- */

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function leerCookie(req, nombre) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > -1 && parte.slice(0, i).trim() === nombre) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return null;
}

function escribirCookie(req, res, valor, maxAgeMs) {
  const partes = [
    `${COOKIE}=${encodeURIComponent(valor)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`
  ];
  if (req.secure) partes.push('Secure');
  res.setHeader('Set-Cookie', partes.join('; '));
}

async function abrirSesion(req, res, usuarioId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query('DELETE FROM sesiones WHERE expira_en < NOW()');
  await pool.query(
    'INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES ($1, $2, $3)',
    [hashToken(token), usuarioId, new Date(Date.now() + DURACION_SESION_MS)]
  );
  escribirCookie(req, res, token, DURACION_SESION_MS);
}

const CAMPOS_USUARIO = `
  u.id, u.nombre, u.email,
  to_char(u.hora_entrada, 'HH24:MI') AS hora_entrada,
  to_char(u.hora_salida, 'HH24:MI') AS hora_salida
`;

function mapearUsuario(fila) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    email: fila.email,
    horaEntrada: fila.hora_entrada,
    horaSalida: fila.hora_salida
  };
}

/* Middleware global: si hay cookie válida, deja el usuario en req.usuario. */
async function cargarSesion(req, res, siguiente) {
  const token = leerCookie(req, COOKIE);
  if (!token) return siguiente();
  try {
    const { rows } = await pool.query(`
      SELECT ${CAMPOS_USUARIO}
      FROM sesiones s
      JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token_hash = $1 AND s.expira_en > NOW()
    `, [hashToken(token)]);
    if (rows.length) req.usuario = mapearUsuario(rows[0]);
  } catch (error) {
    /* Sin base de datos no hay sesión; las rutas protegidas responderán 401. */
    console.error('[auth] No se pudo leer la sesión:', error.message);
  }
  siguiente();
}

function requerirSesion(req, res, siguiente) {
  if (!req.usuario) return res.status(401).json({ error: 'Tenés que iniciar sesión.' });
  siguiente();
}

/* ---------- Límite de intentos (en memoria, por IP) ---------- */

const MAX_INTENTOS = 5;
const VENTANA_MS = 15 * 60 * 1000;
const intentos = new Map();

function bloqueado(ip) {
  const registro = intentos.get(ip);
  if (!registro) return false;
  if (Date.now() - registro.desde > VENTANA_MS) {
    intentos.delete(ip);
    return false;
  }
  return registro.fallos >= MAX_INTENTOS;
}

function registrarFallo(ip) {
  const registro = intentos.get(ip);
  if (!registro || Date.now() - registro.desde > VENTANA_MS) intentos.set(ip, { fallos: 1, desde: Date.now() });
  else registro.fallos += 1;
}

/* ---------- Rutas /api/auth ---------- */

const rutas = express.Router();

/* Le dice a la pantalla de ingreso si hay que crear la cuenta. */
rutas.get('/estado', async (req, res, siguiente) => {
  try {
    const { rows } = await pool.query('SELECT EXISTS (SELECT 1 FROM usuarios) AS hay');
    res.json({ configurado: rows[0].hay, usuario: req.usuario || null });
  } catch (error) {
    siguiente(error);
  }
});

/* Primera vez: crea la cuenta del barbero. Solo funciona si no hay ninguna. */
rutas.post('/configurar', async (req, res, siguiente) => {
  const nombre = String(req.body?.nombre || '').trim();
  const email = normalizarEmail(req.body?.email);
  const clave = req.body?.clave;

  if (nombre.length < 2) return res.status(400).json({ error: 'Escribí tu nombre.' });
  if (!email) return res.status(400).json({ error: 'El email no es válido.' });
  const errorClave = validarClave(clave);
  if (errorClave) return res.status(400).json({ error: errorClave });

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('LOCK TABLE usuarios IN EXCLUSIVE MODE');
    const { rows: existentes } = await cliente.query('SELECT 1 FROM usuarios LIMIT 1');
    if (existentes.length) {
      await cliente.query('ROLLBACK');
      return res.status(409).json({ error: 'Ya hay una cuenta creada. Iniciá sesión.' });
    }
    const { rows } = await cliente.query(`
      INSERT INTO usuarios (nombre, email, clave_hash)
      VALUES ($1, $2, $3)
      RETURNING id
    `, [nombre, email, await hashearClave(clave)]);
    await cliente.query('COMMIT');

    await abrirSesion(req, res, rows[0].id);
    res.status(201).json(await buscarUsuario(rows[0].id));
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    siguiente(error);
  } finally {
    cliente.release();
  }
});

rutas.post('/ingresar', async (req, res, siguiente) => {
  if (bloqueado(req.ip)) {
    return res.status(429).json({ error: 'Demasiados intentos. Esperá unos minutos y probá de nuevo.' });
  }
  const email = normalizarEmail(req.body?.email);
  const clave = typeof req.body?.clave === 'string' ? req.body.clave : '';

  try {
    const { rows } = email
      ? await pool.query(
          `SELECT ${CAMPOS_USUARIO}, u.clave_hash FROM usuarios u WHERE u.email = $1`,
          [email]
        )
      : { rows: [] };

    const valida = await verificarClave(clave, rows[0]?.clave_hash ?? await hashDeRelleno);
    if (!rows.length || !valida) {
      registrarFallo(req.ip);
      return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
    }

    intentos.delete(req.ip);
    await abrirSesion(req, res, rows[0].id);
    res.json(mapearUsuario(rows[0]));
  } catch (error) {
    siguiente(error);
  }
});

rutas.post('/salir', async (req, res, siguiente) => {
  const token = leerCookie(req, COOKIE);
  try {
    if (token) await pool.query('DELETE FROM sesiones WHERE token_hash = $1', [hashToken(token)]);
    escribirCookie(req, res, '', 0);
    res.json({ ok: true });
  } catch (error) {
    siguiente(error);
  }
});

rutas.get('/yo', requerirSesion, (req, res) => {
  res.json(req.usuario);
});

/* ---------- Ajustes de la cuenta ---------- */

async function buscarUsuario(id) {
  const { rows } = await pool.query(`SELECT ${CAMPOS_USUARIO} FROM usuarios u WHERE u.id = $1`, [id]);
  return mapearUsuario(rows[0]);
}

/* Nombre y jornada: la jornada limita en qué horario se puede agendar. */
rutas.put('/perfil', requerirSesion, async (req, res, siguiente) => {
  const nombre = String(req.body?.nombre || '').trim();
  const horaEntrada = String(req.body?.horaEntrada || '');
  const horaSalida = String(req.body?.horaSalida || '');

  if (nombre.length < 2) return res.status(400).json({ error: 'Escribí tu nombre.' });
  if (!esHora(horaEntrada) || !esHora(horaSalida)) return res.status(400).json({ error: 'Usá el formato HH:MM para el horario.' });
  if (aMin(horaSalida) <= aMin(horaEntrada)) return res.status(400).json({ error: 'La salida tiene que ser después de la entrada.' });

  try {
    await pool.query(
      'UPDATE usuarios SET nombre = $1, hora_entrada = $2, hora_salida = $3 WHERE id = $4',
      [nombre, horaEntrada, horaSalida, req.usuario.id]
    );
    res.json(await buscarUsuario(req.usuario.id));
  } catch (error) {
    siguiente(error);
  }
});

/* Cambiar la contraseña pide la actual y cierra las otras sesiones abiertas. */
rutas.put('/clave', requerirSesion, async (req, res, siguiente) => {
  const actual = typeof req.body?.actual === 'string' ? req.body.actual : '';
  const nueva = req.body?.nueva;
  const errorClave = validarClave(nueva);
  if (errorClave) return res.status(400).json({ error: errorClave });

  try {
    const { rows } = await pool.query('SELECT clave_hash FROM usuarios WHERE id = $1', [req.usuario.id]);
    if (!(await verificarClave(actual, rows[0].clave_hash))) {
      return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
    }
    await pool.query('UPDATE usuarios SET clave_hash = $1 WHERE id = $2', [await hashearClave(nueva), req.usuario.id]);
    await pool.query('DELETE FROM sesiones WHERE usuario_id = $1', [req.usuario.id]);
    await abrirSesion(req, res, req.usuario.id);
    res.json({ ok: true });
  } catch (error) {
    siguiente(error);
  }
});

module.exports = { rutas, cargarSesion, requerirSesion };
