-- ============================================================
--   NAVAJA · Modelo de datos para un barbero
--   Una sola cuenta: el barbero que atiende a sus clientes.
--   Ejecutar: psql -U postgres -d gestion_barberia -f db/schema.sql
--   Es repetible: se puede volver a ejecutar sin perder datos.
-- ============================================================

-- El barbero: su acceso al panel y su jornada.
-- La cuenta se crea desde /ingresar.html la primera vez.
CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  nombre        VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  clave_hash    TEXT NOT NULL,
  hora_entrada  TIME NOT NULL DEFAULT '09:00',
  hora_salida   TIME NOT NULL DEFAULT '19:00',
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash  CHAR(64) PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira_en   TIMESTAMPTZ NOT NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sesiones_expira ON sesiones (expira_en);

-- Lo que ofrece y cuánto cobra.
CREATE TABLE IF NOT EXISTS servicios (
  id           SERIAL PRIMARY KEY,
  nombre       VARCHAR(100) NOT NULL UNIQUE,
  descripcion  TEXT,
  duracion_min INTEGER NOT NULL CHECK (duracion_min > 0),
  precio       NUMERIC(10, 2) NOT NULL CHECK (precio >= 0),
  activo       BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Sus clientes: ficha mínima para buscar rápido y ver el historial.
CREATE TABLE IF NOT EXISTS clientes (
  id         SERIAL PRIMARY KEY,
  nombre     VARCHAR(100) NOT NULL,
  telefono   VARCHAR(30) UNIQUE,
  notas      TEXT,
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Turnos. Guardan duración y precio del momento en que se agendaron
-- (si mañana cambia el precio del servicio, el turno de hoy no cambia).
CREATE TABLE IF NOT EXISTS citas (
  id                SERIAL PRIMARY KEY,
  servicio_id       INTEGER NOT NULL REFERENCES servicios(id),
  cliente_id        INTEGER REFERENCES clientes(id),
  cliente_nombre    VARCHAR(100) NOT NULL,
  cliente_telefono  VARCHAR(30),
  fecha             DATE NOT NULL,
  hora              TIME NOT NULL,
  duracion_min      INTEGER CHECK (duracion_min > 0),
  precio            NUMERIC(10, 2) CHECK (precio >= 0),
  estado            VARCHAR(20) NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente', 'confirmada', 'atendida', 'cancelada')),
  notas             TEXT,
  creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Caja: un cobro por turno atendido.
CREATE TABLE IF NOT EXISTS pagos (
  id         SERIAL PRIMARY KEY,
  cita_id    INTEGER NOT NULL UNIQUE REFERENCES citas(id),
  monto      NUMERIC(10, 2) NOT NULL CHECK (monto >= 0),
  metodo     VARCHAR(20) NOT NULL CHECK (metodo IN ('efectivo', 'transferencia', 'tarjeta')),
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
--   Actualización de bases creadas con versiones anteriores
--   (cuando había varios barberos, roles y comisiones).
-- ------------------------------------------------------------
ALTER TABLE citas ADD COLUMN IF NOT EXISTS cliente_id   INTEGER REFERENCES clientes(id);
ALTER TABLE citas ADD COLUMN IF NOT EXISTS duracion_min INTEGER CHECK (duracion_min > 0);
ALTER TABLE citas ADD COLUMN IF NOT EXISTS precio       NUMERIC(10, 2) CHECK (precio >= 0);
ALTER TABLE citas ADD COLUMN IF NOT EXISTS notas        TEXT;
ALTER TABLE citas DROP COLUMN IF EXISTS barbero_id;
ALTER TABLE pagos DROP COLUMN IF EXISTS comision_pct;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS hora_entrada TIME NOT NULL DEFAULT '09:00';
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS hora_salida  TIME NOT NULL DEFAULT '19:00';
ALTER TABLE usuarios DROP COLUMN IF EXISTS barbero_id;
ALTER TABLE usuarios DROP COLUMN IF EXISTS rol;
ALTER TABLE usuarios DROP COLUMN IF EXISTS activo;
DROP TABLE IF EXISTS barberos;

CREATE INDEX IF NOT EXISTS citas_fecha_hora ON citas (fecha, hora);
DROP INDEX IF EXISTS citas_fecha_barbero;

-- Turnos creados antes de guardar duración y precio: copiarlos del servicio.
UPDATE citas c
SET duracion_min = s.duracion_min, precio = s.precio
FROM servicios s
WHERE c.servicio_id = s.id AND (c.duracion_min IS NULL OR c.precio IS NULL);

-- ------------------------------------------------------------
--   Servicios de ejemplo (repetible: no duplica si ya existen)
-- ------------------------------------------------------------
INSERT INTO servicios (nombre, descripcion, duracion_min, precio) VALUES
  ('Corte de cabello', 'Corte a tijera o máquina con acabado', 30, 25000),
  ('Arreglo de barba', 'Perfilado, recorte y aceite', 20, 15000),
  ('Corte + barba', 'Paquete completo con toalla caliente', 50, 38000),
  ('Diseño de línea', 'Diseño con navaja y geometría', 25, 20000)
ON CONFLICT (nombre) DO NOTHING;
