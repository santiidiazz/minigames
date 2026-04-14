-- internal/db/queries.sql
-- Este archivo se ejecuta automáticamente cuando Docker inicia la BD por primera vez.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS players (
    id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(50)  NOT NULL,
    edad   INT          CHECK (edad > 0 AND edad < 120),
    pais   VARCHAR(50)  NOT NULL DEFAULT 'Uruguay',
    elo    INT          NOT NULL DEFAULT 800,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_results (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_id  UUID REFERENCES players(id) ON DELETE CASCADE,
    game_type  VARCHAR(30) NOT NULL,
    score      INT         NOT NULL DEFAULT 0,
    won        BOOLEAN     NOT NULL DEFAULT FALSE,
    played_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índice para que el leaderboard sea rápido
CREATE INDEX IF NOT EXISTS idx_players_elo ON players(elo DESC);

-- Datos de prueba para que el leaderboard no aparezca vacío al inicio
INSERT INTO players (nombre, edad, pais, elo) VALUES
    ('RetadorBot',  99, 'Uruguay',   2450),
    ('MaestroX',    25, 'Argentina', 2150),
    ('DiamondAce',  22, 'Brasil',    1850),
    ('PlatGamer',   19, 'Chile',     1550),
    ('OroRanked',   21, 'España',    1250),
    ('PlataFarmer', 18, 'Uruguay',    950),
    ('BroncePro',   17, 'Argentina',  650),
    ('IronGrind',   16, 'Brasil',     400)
ON CONFLICT DO NOTHING;