-- Light versions of the three heavy tables, for free hosting. Same column names and types as the
-- dbt models, so the API runs unchanged. Filled by scripts/export_online.sh.
DROP TABLE IF EXISTS public.dvf_mutation_price, public.fact_transaction, public.fact_equipment;

-- Every sale of every year, without the columns the API never reads.
CREATE TABLE public.dvf_mutation_price (
    code_commune TEXT,
    date_mutation DATE,
    has_house BOOLEAN,
    has_apartment BOOLEAN,
    valeur_fonciere NUMERIC,
    price_per_sqm_built NUMERIC
);

-- Sales shown on the map: latest year only, without parcel numbers.
CREATE TABLE public.fact_transaction (
    transaction_id BIGINT,
    location_id TEXT,
    date_mutation DATE,
    nature_mutation TEXT,
    valeur_fonciere NUMERIC,
    surface_reelle_bati NUMERIC,
    price_per_sqm_built NUMERIC,
    type_local TEXT,
    code_type_local TEXT,
    id_parcelle TEXT,
    code_postal TEXT,
    longitude DOUBLE PRECISION,
    latitude DOUBLE PRECISION,
    source_file TEXT,
    ingested_at TIMESTAMPTZ
);

-- Left empty: the app only reads app_city_equipment_summary.
CREATE TABLE public.fact_equipment (
    equipment_id BIGINT,
    location_id TEXT,
    code_commune TEXT,
    code_iris TEXT,
    millesime SMALLINT,
    typequ TEXT,
    equipment_category TEXT,
    lambert_x DOUBLE PRECISION,
    lambert_y DOUBLE PRECISION,
    qualite_xy TEXT,
    source_file TEXT,
    ingested_at TIMESTAMPTZ
);
