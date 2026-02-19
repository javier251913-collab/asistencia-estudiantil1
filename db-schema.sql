-- ============================================================
-- SISTEMA DE CONTROL DE ASISTENCIA ESTUDIANTIL
-- Esquema de Base de Datos (Referencia SQL)
-- Compatible con MySQL 8+ / PostgreSQL 14+ / SQLite 3+
-- ============================================================

-- ------------------------------------------------------------
-- Tabla: cursos
-- Almacena los cursos o grupos académicos
-- ------------------------------------------------------------
CREATE TABLE cursos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre      VARCHAR(100) NOT NULL UNIQUE,
    descripcion TEXT,
    creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- Tabla: estudiantes
-- Almacena los datos de cada estudiante
-- ------------------------------------------------------------
CREATE TABLE estudiantes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    apellidos   VARCHAR(100) NOT NULL,
    nombres     VARCHAR(100) NOT NULL,
    curso_id    INTEGER NOT NULL,
    creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_estudiante_curso
        FOREIGN KEY (curso_id) REFERENCES cursos(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX idx_estudiantes_curso ON estudiantes(curso_id);
CREATE INDEX idx_estudiantes_apellidos ON estudiantes(apellidos, nombres);

-- ------------------------------------------------------------
-- Tabla: asistencia
-- Registra la asistencia diaria de cada estudiante por curso
-- ------------------------------------------------------------
CREATE TABLE asistencia (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    estudiante_id INTEGER NOT NULL,
    curso_id      INTEGER NOT NULL,
    fecha         DATE    NOT NULL,
    estado        VARCHAR(20) NOT NULL
                  CHECK (estado IN ('Asistio', 'Atrasado', 'Falta')),
    comentario    TEXT,
    registrado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_asistencia_estudiante
        FOREIGN KEY (estudiante_id) REFERENCES estudiantes(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_asistencia_curso
        FOREIGN KEY (curso_id) REFERENCES cursos(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    -- Un registro único por estudiante + curso + fecha
    CONSTRAINT uq_asistencia_diaria
        UNIQUE (estudiante_id, curso_id, fecha)
);

CREATE INDEX idx_asistencia_fecha    ON asistencia(fecha);
CREATE INDEX idx_asistencia_curso    ON asistencia(curso_id);
CREATE INDEX idx_asistencia_estado   ON asistencia(estado);

-- ------------------------------------------------------------
-- Vista: reporte_asistencia
-- Facilita la generación de reportes con datos desnormalizados
-- ------------------------------------------------------------
CREATE VIEW reporte_asistencia AS
SELECT
    a.id,
    a.fecha,
    a.estado,
    a.comentario,
    e.apellidos,
    e.nombres,
    c.nombre AS curso
FROM asistencia a
JOIN estudiantes e ON a.estudiante_id = e.id
JOIN cursos      c ON a.curso_id      = c.id
ORDER BY a.fecha DESC, c.nombre, e.apellidos, e.nombres;

-- ------------------------------------------------------------
-- Datos de ejemplo (seed data)
-- ------------------------------------------------------------
INSERT INTO cursos (nombre) VALUES
    ('1° Año A'),
    ('1° Año B'),
    ('2° Año A'),
    ('3° Año A');

INSERT INTO estudiantes (apellidos, nombres, curso_id) VALUES
    ('García López',    'María José',    1),
    ('Martínez Ruiz',   'Carlos Andrés', 1),
    ('Rodríguez Peña',  'Ana Sofía',     1),
    ('Hernández Mora',  'Luis Miguel',   2),
    ('González Torres', 'Valentina',     2);
