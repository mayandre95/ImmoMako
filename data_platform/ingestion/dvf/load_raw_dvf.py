#!/usr/bin/env python3
"""
Load geo-DVF CSV files (gzip or plain) into raw_dvf_transaction.

The public source has one file per year (~100 MB compressed, ~4 million lines): pass several
--url to load several years at once, all or nothing.
For local development use tests/fixtures/dvf_sample.csv with --file.

Environment:
  DATABASE_URL  PostgreSQL connection URI (preferred), e.g. postgresql://user:pass@localhost:5432/immomako
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import logging
import os
import urllib.request
from pathlib import Path
from typing import BinaryIO, Iterable, Iterator, TextIO

import psycopg
from dotenv import load_dotenv

log = logging.getLogger("load_raw_dvf")

# Expected header (geo-DVF national export, 2025). Loader maps rows by column name.
EXPECTED_FIELDS = [
    "id_mutation",
    "date_mutation",
    "numero_disposition",
    "nature_mutation",
    "valeur_fonciere",
    "adresse_numero",
    "adresse_suffixe",
    "adresse_nom_voie",
    "adresse_code_voie",
    "code_postal",
    "code_commune",
    "nom_commune",
    "code_departement",
    "ancien_code_commune",
    "ancien_nom_commune",
    "id_parcelle",
    "ancien_id_parcelle",
    "numero_volume",
    "lot1_numero",
    "lot1_surface_carrez",
    "lot2_numero",
    "lot2_surface_carrez",
    "lot3_numero",
    "lot3_surface_carrez",
    "lot4_numero",
    "lot4_surface_carrez",
    "lot5_numero",
    "lot5_surface_carrez",
    "nombre_lots",
    "code_type_local",
    "type_local",
    "surface_reelle_bati",
    "nombre_pieces_principales",
    "code_nature_culture",
    "nature_culture",
    "code_nature_culture_speciale",
    "nature_culture_speciale",
    "surface_terrain",
    "longitude",
    "latitude",
]

COPY_SQL = (
    "COPY raw_dvf_transaction (source_file, source_row_number, "
    + ", ".join(EXPECTED_FIELDS)
    + ") FROM STDIN"
)


def _open_csv_stream(
    path: Path | None,
    url: str | None,
) -> tuple[str, Iterator[dict[str, str]], TextIO]:
    """Return (label, row iterator, text_io to close if needed)."""
    if path and url:
        raise ValueError("Pass only one of --file or --url")

    if path:
        p = path.expanduser().resolve()
        label = str(p)
        if p.suffix == ".gz":
            raw = gzip.open(p, "rt", encoding="utf-8", newline="")
            reader = csv.DictReader(raw)
            return label, reader, raw
        raw = p.open("r", encoding="utf-8", newline="")
        reader = csv.DictReader(raw)
        return label, reader, raw

    if not url:
        raise ValueError("Either --file or --url is required")

    req = urllib.request.Request(url, headers={"User-Agent": "ImmoMakoDVFLoader/1.0"})
    resp = urllib.request.urlopen(req, timeout=120)
    body: BinaryIO = resp
    if url.endswith(".gz") or url.endswith(".csv.gz"):
        gz = gzip.GzipFile(fileobj=body)
        text = io.TextIOWrapper(gz, encoding="utf-8", newline="")
        reader = csv.DictReader(text)
        return url, reader, text

    text = io.TextIOWrapper(body, encoding="utf-8", newline="")
    reader = csv.DictReader(text)
    return url, reader, text


def _row_tuple(source_file: str, row_num: int, row: dict[str, str]) -> tuple:
    def g(key: str) -> str | None:
        v = row.get(key)
        if v is None or v == "":
            return None
        return v

    return (
        source_file,
        row_num,
        *(g(k) for k in EXPECTED_FIELDS),
    )


def ensure_schema(conn: psycopg.Connection, schema_path: Path) -> None:
    sql = schema_path.read_text(encoding="utf-8")
    for stmt in (s.strip() for s in sql.split(";")):
        if stmt:
            conn.execute(stmt)
    conn.commit()


def load_rows(
    conn: psycopg.Connection,
    source_label: str,
    rows: Iterable[dict[str, str]],
    max_rows: int | None,
) -> int:
    """Copy rows into the table. The caller commits."""
    header_checked = False
    row_num = 0

    # COPY is the only realistic way to load 20 million lines.
    with conn.cursor() as cur, cur.copy(COPY_SQL) as copy:
        for row in rows:
            row_num += 1
            if not header_checked:
                missing = [f for f in EXPECTED_FIELDS if f not in row]
                if missing:
                    raise ValueError(
                        f"CSV missing expected columns: {missing}. "
                        "Use geo-DVF export from data.gouv (see README)."
                    )
                header_checked = True

            copy.write_row(_row_tuple(source_label, row_num, row))

            if max_rows is not None and row_num >= max_rows:
                break

    if row_num == 0:
        # Raising rolls back the pending delete, so an empty file never wipes the table.
        raise ValueError("no rows to load, existing data kept")
    return row_num


def main() -> int:
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description="Load DVF CSV into raw_dvf_transaction")
    parser.add_argument(
        "--database-url",
        default=os.environ.get("DATABASE_URL"),
        help="PostgreSQL URI (or set DATABASE_URL)",
    )
    parser.add_argument(
        "--file",
        type=Path,
        help="Local CSV or CSV.gz path",
    )
    parser.add_argument(
        "--url",
        nargs="+",
        default=os.environ.get("DVF_CSV_URL", "").split(),
        help="Remote CSV or CSV.gz URLs, one per year (or set DVF_CSV_URL, separated by spaces)",
    )
    parser.add_argument(
        "--max-rows",
        type=int,
        default=None,
        help="Stop after N data rows per file (excluding header); for dev sampling",
    )
    parser.add_argument(
        "--truncate",
        action="store_true",
        help="DELETE all rows from raw_dvf_transaction before load",
    )
    parser.add_argument(
        "--schema-file",
        type=Path,
        default=Path(__file__).resolve().parent / "schema.sql",
        help="Path to schema.sql (CREATE TABLE)",
    )
    args = parser.parse_args()

    if not args.database_url:
        log.error("Missing DATABASE_URL or --database-url")
        return 1

    if not args.file and not args.url:
        log.error("Provide --file or --url (or set DVF_CSV_URL)")
        return 1

    sources = [(args.file, None)] if args.file else [(None, url) for url in args.url]
    try:
        with psycopg.connect(args.database_url) as conn:
            ensure_schema(conn, args.schema_file)
            if args.truncate:
                conn.execute("TRUNCATE TABLE raw_dvf_transaction RESTART IDENTITY")
            for path, url in sources:
                label, reader, text_io = _open_csv_stream(path, url)
                with text_io:
                    inserted = load_rows(conn, label, reader, args.max_rows)
                log.info(f"Loaded {inserted} rows into raw_dvf_transaction from {label}")
            conn.commit()
    except Exception:
        log.exception("Load failed, transaction rolled back")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
