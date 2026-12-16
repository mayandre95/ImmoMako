-- Raw landing table for the DREES "accessibilité potentielle localisée" (APL) to general practitioners.
-- One row per commune, latest year of the workbook. Values stay TEXT until dbt staging casts them.

CREATE TABLE IF NOT EXISTS raw_apl (
    raw_id              BIGSERIAL PRIMARY KEY,
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    source_file         TEXT NOT NULL,
    source_row_number   INTEGER NOT NULL,

    annee               TEXT,   -- year of the indicator
    codgeo              TEXT,   -- commune INSEE code (arrondissements for Paris, Lyon and Marseille)
    nom_commune         TEXT,
    apl_generaliste     TEXT    -- consultations available per year and per inhabitant
);

CREATE INDEX IF NOT EXISTS idx_raw_apl_codgeo ON raw_apl (codgeo);
