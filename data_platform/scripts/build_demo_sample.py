#!/usr/bin/env python3
"""
Build data/sample/ from the official files: the real data of a short list of communes.

Put the downloaded (and unzipped) sources in one folder, with the names used
in main() and one DVF file per year (dvf_2021.gz, dvf_2022.gz...), then run:
  .venv/bin/python scripts/build_demo_sample.py <folder>

Two reductions keep the sample small: at most SALES_PER_COMMUNE sales per commune and per year, and
only the facility types shown by the app (dbt/seeds/bpe_daily_service.csv).
"""

from __future__ import annotations

import csv
import gzip
import io
import sys
from pathlib import Path
from typing import Callable, Iterable, Iterator

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "ingestion" / "drees"))
from load_raw_apl import read_rows  # noqa: E402

OUT = ROOT / "data" / "sample"
SALES_PER_COMMUNE = 20

ARRONDISSEMENTS = (
    {f"751{n:02d}" for n in range(1, 21)}
    | {f"132{n:02d}" for n in range(1, 17)}
    | {f"6938{n}" for n in range(1, 10)}
)
SPLIT_CITIES = {"75056", "13055", "69123"}
COMMUNES = ARRONDISSEMENTS | SPLIT_CITIES | {
    "01001", "01053", "06088", "31555", "33063", "35238", "44109", "59350", "76540", "92050", "93008",
    "2A004", "2B033",  # Corsica
    "57463", "67482", "68224",  # Alsace-Moselle: no published sale prices
    "97101", "97105", "97120", "97209", "97213", "97302", "97304",  # no published income
    "97411", "97415", "97416", "97608", "97611",
    # Theme shortcuts of the home page (frontend/lib/themes.ts)
    "05061", "06029", "17300", "21231", "34172", "34301", "35288", "38185", "63113", "64122",
    "73011", "74010", "74056", "86194",
}

SERVICES = ROOT / "dbt" / "seeds" / "bpe_daily_service.csv"
with SERVICES.open(encoding="utf-8") as services:
    BPE_TYPES = {row["typequ"] for row in csv.DictReader(services)}
BPE_COLUMNS = [
    "AN", "DCIRIS", "DEP", "REG", "TYPEQU", "LAMBERT_X", "LAMBERT_Y", "QUALITE_XY",
    "NUMVOIE", "INDREP", "TYPVOIE", "LIBVOIE", "LONGITUDE", "LATITUDE", "DENS3",
]
# Left empty in the sample: the app does not show them, and DVF must not help to identify people.
PRIVATE_DVF_COLUMNS = [
    "adresse_numero", "adresse_suffixe", "adresse_nom_voie", "adresse_code_voie",
    "id_parcelle", "ancien_id_parcelle", "numero_volume",
    *(f"lot{n}_numero" for n in range(1, 6)),
]
RP_COLUMNS = ["IRIS", "COM", "P21_ACT1564"] + [f"C21_ACT1564_CS{n}" for n in range(1, 7)]

Row = dict


def read(path: Path, delimiter: str = ";", encoding: str = "utf-8-sig") -> Iterator[Row]:
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding=encoding, newline="") as handle:
        yield from csv.DictReader(handle, delimiter=delimiter)


def write(
    name: str,
    rows: Iterable[Row],
    delimiter: str = ";",
    columns: list[str] | None = None,
    encoding: str = "utf-8",
) -> None:
    rows = list(rows)
    if not rows:
        raise SystemExit(f"{name}: no row kept, check the source file")
    buffer = io.StringIO()
    writer = csv.DictWriter(
        buffer,
        fieldnames=columns or list(rows[0]),
        delimiter=delimiter,
        extrasaction="ignore",
        lineterminator="\n",
    )
    writer.writeheader()
    writer.writerows(rows)
    target = OUT / name
    data = buffer.getvalue().encode(encoding)
    if target.suffix == ".gz":
        data = gzip.compress(data, mtime=0)
    target.write_bytes(data)
    print(f"{name}: {len(rows)} rows, {len(data) // 1024} KiB")


def in_sample(column: str) -> Callable[[Row], bool]:
    return lambda row: row[column][:5] in COMMUNES


def sample_sales(folder: Path) -> Iterator[Row]:
    """Keep whole mutations, spread evenly over the year, so prices per m² stay correct."""
    for path in sorted(folder.glob("dvf_*.gz")):
        by_commune: dict[str, dict[str, list[Row]]] = {}
        for row in read(path, ","):
            if row["code_commune"] in COMMUNES:
                by_commune.setdefault(row["code_commune"], {}).setdefault(row["id_mutation"], []).append(row)
        for mutations in by_commune.values():
            homes = [
                lines
                for lines in mutations.values()
                if lines[0]["nature_mutation"] == "Vente"
                and any(line["type_local"] in ("Maison", "Appartement") for line in lines)
            ]
            homes.sort(key=lambda lines: (lines[0]["date_mutation"], lines[0]["id_mutation"]))
            step = max(1, len(homes) // SALES_PER_COMMUNE)
            for lines in homes[::step][:SALES_PER_COMMUNE]:
                for line in lines:
                    yield {**line, **dict.fromkeys(PRIVATE_DVF_COLUMNS, "")}


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)

    write("dvf.csv.gz", sample_sales(src), ",")
    write(
        "cog_commune.csv",
        (r for r in read(src / "com.csv", ",") if r["COM"] in COMMUNES and r["TYPECOM"] in ("COM", "ARM")),
        ",",
    )
    write("cog_departement.csv", read(src / "departement.csv", ","), ",")
    write("cog_region.csv", read(src / "region.csv", ","), ",")
    write(
        "bpe.csv.gz",
        (r for r in read(src / "bpe.csv") if r["DCIRIS"][:5] in COMMUNES and r["TYPEQU"] in BPE_TYPES),
        columns=BPE_COLUMNS,
    )
    write(
        "filosofi_commune.csv",
        (
            r
            for r in read(src / "filosofi_commune.csv")
            if r["GEO_OBJECT"] in ("COM", "ARM") and r["GEO"] in COMMUNES
        ),
    )
    write("filosofi_iris.csv", filter(in_sample("IRIS"), read(src / "filosofi_iris_2021.csv")))
    write("rp_csp.csv", filter(in_sample("IRIS"), read(src / "rp_csp.csv")), columns=RP_COLUMNS)
    write("rates.csv", (r for r in read(src / "rates.csv", ",") if r["TIME_PERIOD"] >= "2020"), ",")
    write("taxe_fonciere.csv", filter(in_sample("insee_com"), read(src / "tax.csv")))
    write(
        "qpv.csv",
        (r for r in read(src / "qpv.csv") if any(c.strip().zfill(5) in COMMUNES for c in r["insee_com"].split(";"))),
        columns=[
            "code_qp", "lib_qp", "insee_reg", "lib_reg", "insee_dep", "lib_dep",
            "insee_com", "lib_com", "siren_epci", "lib_epci",
        ],
    )
    crime = list(filter(in_sample("CODGEO_2025"), read(src / "del.csv.gz")))
    latest = max(r["annee"] for r in crime)
    write("delinquance.csv", (r for r in crime if r["annee"] == latest))
    write(
        "codes_postaux.csv",
        filter(in_sample("#Code_commune_INSEE"), read(src / "post.csv", encoding="latin-1")),
        encoding="latin-1",  # as published: the loader expects it
    )
    write(
        "apl.csv",
        (r for r in read_rows((src / "apl.xlsx").read_bytes()) if r["codgeo"] in COMMUNES),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
