#!/usr/bin/env python3
"""
Load the DREES accessibility indicator (APL) to general practitioners into raw_apl.

Default source (open licence, one Excel workbook with one sheet per year):
  https://data.drees.solidarites-sante.gouv.fr/explore/dataset/530_l-accessibilite-potentielle-localisee-apl/

The latest "APL <year>" sheet is loaded. A CSV with the columns of FIELDS is accepted too: that is
the format of data/sample. The workbook is read with the standard library: an .xlsx file is a ZIP
of XML files, and only two text columns and one number are needed.

Environment:
  DATABASE_URL  PostgreSQL connection URI (preferred)
"""

from __future__ import annotations

import argparse
import csv
import io
import logging
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Iterable, Iterator

import psycopg
from dotenv import load_dotenv

log = logging.getLogger("load_raw_apl")

FIELDS = ["annee", "codgeo", "nom_commune", "apl_generaliste"]

INSERT_SQL = """
INSERT INTO raw_apl (source_file, source_row_number, annee, codgeo, nom_commune, apl_generaliste)
VALUES (%s, %s, %s, %s, %s, %s)
"""

_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
_COMMUNE_CODE = re.compile(r"\d[\dAB]\d{3}")


def read_workbook(data: bytes) -> Iterator[dict[str, str | None]]:
    """Yield the commune rows of the latest "APL <year>" sheet."""
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        sheets = {
            s.get("name", "").strip(): s.get(f"{_REL}id")
            for s in ET.fromstring(zf.read("xl/workbook.xml")).iter(f"{_MAIN}sheet")
        }
        years = {m.group(1): rid for n, rid in sheets.items() if (m := re.fullmatch(r"APL (\d{4})", n))}
        if not years:
            raise ValueError(f"no 'APL <year>' sheet in the workbook: {sorted(sheets)}")
        year = max(years)
        targets = {
            r.get("Id"): r.get("Target", "")
            for r in ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        }
        strings = [
            "".join(t.text or "" for t in item.iter(f"{_MAIN}t"))
            for item in ET.fromstring(zf.read("xl/sharedStrings.xml"))
        ]
        sheet = ET.fromstring(zf.read("xl/" + targets[years[year]].removeprefix("/xl/")))

    header_seen = False
    for row in sheet.iter(f"{_MAIN}row"):
        cells: dict[str, str | None] = {}
        for cell in row:
            value = cell.find(f"{_MAIN}v")
            text = value.text if value is not None else None
            if text is not None and cell.get("t") == "s":
                text = strings[int(text)]
            cells[re.sub(r"\d", "", cell.get("r", ""))] = text
        if "généralistes" in (cells.get("C") or ""):
            header_seen = True
        # Titles and units come before the first commune code.
        if _COMMUNE_CODE.fullmatch(cells.get("A") or ""):
            if not header_seen:
                raise ValueError("column C is not the general practitioner indicator, check the workbook")
            yield {
                "annee": year,
                "codgeo": cells["A"],
                "nom_commune": cells.get("B"),
                "apl_generaliste": cells.get("C"),
            }


def read_rows(data: bytes) -> Iterator[dict[str, str | None]]:
    if data.startswith(b"PK"):
        yield from read_workbook(data)
        return
    reader = csv.DictReader(io.StringIO(data.decode("utf-8"), newline=""), delimiter=";")
    missing = [f for f in FIELDS if f not in (reader.fieldnames or [])]
    if missing:
        raise ValueError(f"CSV missing expected columns: {missing}")
    yield from reader


def ensure_schema(conn: psycopg.Connection, schema_path: Path) -> None:
    sql = schema_path.read_text(encoding="utf-8")
    for stmt in (s.strip() for s in sql.split(";")):
        if stmt:
            conn.execute(stmt)
    conn.commit()


def load_rows(
    conn: psycopg.Connection,
    source_label: str,
    rows: Iterable[dict[str, str | None]],
    max_rows: int | None,
) -> int:
    values = []
    for number, row in enumerate(rows, start=1):
        values.append((source_label, number, *(row[f] or None for f in FIELDS)))
        if max_rows is not None and number >= max_rows:
            break
    if not values:
        # Raising rolls back the pending delete, so an empty file never wipes the table.
        raise ValueError("no rows to load, existing data kept")
    with conn.cursor() as cur:
        cur.executemany(INSERT_SQL, values)
    conn.commit()
    return len(values)


def main() -> int:
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description="Load the DREES APL indicator into raw_apl")
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL"))
    parser.add_argument("--file", type=Path, help="Local XLSX or CSV path")
    parser.add_argument(
        "--url",
        default=os.environ.get("APL_URL"),
        help="Remote XLSX or CSV URL (or set APL_URL)",
    )
    parser.add_argument("--max-rows", type=int, default=None)
    parser.add_argument(
        "--truncate",
        action="store_true",
        help="DELETE all rows from raw_apl before load",
    )
    parser.add_argument(
        "--schema-file",
        type=Path,
        default=Path(__file__).resolve().parent / "schema.sql",
    )
    args = parser.parse_args()

    if not args.database_url:
        log.error("Missing DATABASE_URL or --database-url")
        return 1
    if not args.file and not args.url:
        log.error("Provide --file or --url (or set APL_URL)")
        return 1

    try:
        if args.file:
            label = str(args.file.expanduser().resolve())
            data = Path(label).read_bytes()
        else:
            label = args.url
            req = urllib.request.Request(label, headers={"User-Agent": "ImmoMakoAPLLoader/1.0"})
            with urllib.request.urlopen(req, timeout=180) as resp:
                data = resp.read()
        with psycopg.connect(args.database_url) as conn:
            ensure_schema(conn, args.schema_file)
            if args.truncate:
                conn.execute("TRUNCATE TABLE raw_apl RESTART IDENTITY")
            inserted = load_rows(conn, label, read_rows(data), args.max_rows)
        log.info(f"Loaded {inserted} rows into raw_apl from {label}")
    except Exception:
        log.exception("Load failed, transaction rolled back")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
