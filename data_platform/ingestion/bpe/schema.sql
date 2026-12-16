-- Raw landing table for INSEE BPE (Base Permanente des Équipements).
-- One row per équipement. The DCIRIS column encodes both the IRIS code (9 chars)
-- and the commune code (first 5 chars of DCIRIS). Values stay TEXT until dbt staging.

CREATE TABLE IF NOT EXISTS raw_bpe_equipement (
    raw_id              BIGSERIAL PRIMARY KEY,
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    source_file         TEXT NOT NULL,
    source_row_number   INTEGER NOT NULL,
    millesime           SMALLINT,

    an                  TEXT,  -- Année de la base (e.g. 2022)
    dciris              TEXT,  -- Code commune (5 chars) or code IRIS (9 chars)
    dep                 TEXT,  -- Code département
    reg                 TEXT,  -- Code région
    typequ              TEXT,  -- Code type d'équipement (e.g. C107 = école maternelle)
    lambert_x           TEXT,  -- Coordonnée X Lambert 93
    lambert_y           TEXT,  -- Coordonnée Y Lambert 93
    qualite_xy          TEXT   -- Qualité du géocodage (Bonne/Acceptable/Mauvaise/Non géocodé)
);

-- Added later: ALTER also upgrades tables created before these columns existed.
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS numvoie TEXT;    -- street number
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS indrep TEXT;     -- bis, ter...
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS typvoie TEXT;    -- street type
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS libvoie TEXT;    -- street name
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS longitude TEXT;  -- WGS 84
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS latitude TEXT;   -- WGS 84
ALTER TABLE raw_bpe_equipement ADD COLUMN IF NOT EXISTS dens3 TEXT;      -- commune density: 1 dense, 2 intermediate, 3 rural

CREATE INDEX IF NOT EXISTS idx_raw_bpe_source  ON raw_bpe_equipement (source_file);
CREATE INDEX IF NOT EXISTS idx_raw_bpe_dciris  ON raw_bpe_equipement (dciris);
CREATE INDEX IF NOT EXISTS idx_raw_bpe_typequ  ON raw_bpe_equipement (typequ);
CREATE INDEX IF NOT EXISTS idx_raw_bpe_millesime ON raw_bpe_equipement (millesime);
