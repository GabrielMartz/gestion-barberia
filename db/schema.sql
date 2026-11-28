-- ============================================================
--   Modelo mínimo de una barbería
--   Ejecutar: psql -U postgres -d gestion_barberia -f db/schema.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS barberos (
  id           SERIAL PRIMARY KEY,
  nombre       VARCHAR(100) NOT NULL,
  especialidad VARCHAR(100),
  activo       BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS servicios (
  id           SERIAL PRIMARY KEY,
  nombre       VARCHAR(100) NOT NULL UNIQUE,
  descripcion  TEXT,
  duracion_min INTEGER NOT NULL CHECK (duracion_min > 0),
  precio       NUMERIC(10, 2) NOT NULL CHECK (precio >= 0),
  activo       BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Las citas quedan listas para el siguiente módulo (aún sin endpoints).
CREATE TABLE IF NOT EXISTS citas (
  id                SERIAL PRIMARY KEY,
  barbero_id        INTEGER NOT NULL REFERENCES barberos(id),
  servicio_id       INTEGER NOT NULL REFERENCES servicios(id),
  cliente_nombre    VARCHAR(100) NOT NULL,
  cliente_telefono  VARCHAR(30),
  fecha             DATE NOT NULL,
  hora              TIME NOT NULL,
  estado            VARCHAR(20) NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente', 'confirmada', 'atendida', 'cancelada')),
  creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Datos de ejemplo (repetible: no duplica si ya existen).
INSERT INTO barberos (nombre, especialidad)
SELECT v.nombre, v.especialidad
FROM (VALUES
  ('Andrés López', 'Corte clásico y barba'),
  ('Mateo Ruiz', 'Fades y diseño')
) AS v(nombre, especialidad)
WHERE NOT EXISTS (SELECT 1 FROM barberos b WHERE b.nombre = v.nombre);

INSERT INTO servicios (nombre, descripcion, duracion_min, precio) VALUES
  ('Corte de cabello', 'Corte a tijera o máquina con acabado', 30, 25000),
  ('Arreglo de barba', 'Perfilado, recorte y aceite', 20, 15000),
  ('Corte + barba', 'Paquete completo con toalla caliente', 50, 38000),
  ('Diseño de línea', 'Diseño con navaja y geometría', 25, 20000)
ON CONFLICT (nombre) DO NOTHING;
