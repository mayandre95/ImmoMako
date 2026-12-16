from __future__ import annotations

import os
import stat
import subprocess

import pytest

from conftest import FIXTURES, SCRIPTS, run_load_script, table_count


LOAD_SCRIPTS = [
    "load_dvf.sh",
    "load_cog.sh",
    "load_bpe.sh",
    "load_filosofi.sh",
    "load_rates.sh",
    "load_taxe_fonciere.sh",
    "load_qpv.sh",
    "load_rp_csp.sh",
    "load_delinquance.sh",
    "load_codes_postaux.sh",
    "load_apl.sh",
]


class TestLoadScriptHelp:
    @pytest.mark.parametrize("script", LOAD_SCRIPTS)
    def test_help_exits_zero(self, script: str):
        result = run_load_script(script, "--help")
        assert result.returncode == 0
        assert "Usage:" in result.stdout


class TestLoadScriptExecutable:
    @pytest.mark.parametrize("script", LOAD_SCRIPTS)
    def test_script_is_executable(self, script: str):
        mode = os.stat(SCRIPTS / script).st_mode
        assert mode & stat.S_IXUSR


class TestLoadScriptFileSubcommand:
    def test_load_dvf_file(self, require_postgres: str, db_conn):
        result = run_load_script(
            "load_dvf.sh",
            "file",
            "tests/fixtures/dvf_sample.csv",
            "--truncate",
        )
        assert result.returncode == 0, result.stderr
        assert table_count(db_conn, "raw_dvf_transaction") == 312

    def test_load_cog_file(self, require_postgres: str, db_conn):
        result = run_load_script(
            "load_cog.sh",
            "file",
            "tests/fixtures/cog_commune_sample.csv",
            "--truncate",
        )
        assert result.returncode == 0, result.stderr
        assert table_count(db_conn, "raw_insee_cog_commune") == 26

    def test_load_bpe_file(self, require_postgres: str, db_conn):
        result = run_load_script(
            "load_bpe.sh",
            "file",
            "tests/fixtures/bpe_sample.csv",
            "--truncate",
        )
        assert result.returncode == 0, result.stderr
        assert table_count(db_conn, "raw_bpe_equipement") == 208

    def test_load_filosofi_file(self, require_postgres: str, db_conn, clean_filosofi):
        result = run_load_script(
            "load_filosofi.sh",
            "file",
            "tests/fixtures/filosofi_sample.csv",
            "--truncate",
        )
        assert result.returncode == 0, result.stderr
        assert table_count(db_conn, "raw_filosofi") == 26


class TestLoadScriptDefaultSample:
    @pytest.mark.parametrize(
        ("script", "table", "expected_rows"),
        [
            ("load_dvf.sh", "raw_dvf_transaction", 312),
            ("load_cog.sh", "raw_insee_cog_commune", 26),
            ("load_bpe.sh", "raw_bpe_equipement", 208),
            ("load_filosofi.sh", "raw_filosofi", 78),
        ],
    )
    def test_default_sample_load(
        self,
        require_postgres: str,
        db_conn,
        script: str,
        table: str,
        expected_rows: int,
        clean_filosofi,
    ):
        if script == "load_filosofi.sh":
            clean_filosofi
        result = run_load_script(script, "sample")
        assert result.returncode == 0, result.stderr
        assert table_count(db_conn, table) == expected_rows

    def test_sample_files_exist(self):
        expected = [
            "dvf_sample.csv",
            "cog_commune_sample.csv",
            "cog_departement_sample.csv",
            "cog_region_sample.csv",
            "bpe_sample.csv",
            "filosofi_sample.csv",
            "filosofi_iris_sample.csv",
            "filosofi_v2_sample.csv",
        ]
        for name in expected:
            assert (FIXTURES / name).is_file(), name


class TestLoadScriptErrors:
    def test_file_subcommand_requires_path(self):
        result = run_load_script("load_dvf.sh", "file")
        assert result.returncode == 1
        assert "error:" in result.stderr

    def test_cog_requires_subcommand(self):
        result = run_load_script("load_cog.sh")
        assert result.returncode == 1
        assert "requires a subcommand" in result.stderr

    def test_filosofi_requires_subcommand(self):
        result = run_load_script("load_filosofi.sh")
        assert result.returncode == 1
        assert "requires a subcommand" in result.stderr

    def test_dvf_requires_subcommand(self):
        result = run_load_script("load_dvf.sh")
        assert result.returncode == 1
        assert "requires a subcommand" in result.stderr

    def test_bpe_requires_subcommand(self):
        result = run_load_script("load_bpe.sh")
        assert result.returncode == 1
        assert "requires a subcommand" in result.stderr


class TestLoadAllResume:
    """load_all_default.sh with fake loaders: no network, no database."""

    @pytest.fixture
    def load_all(self, tmp_path):
        for name in LOAD_SCRIPTS:
            fake = tmp_path / name
            fake.write_text(
                '#!/usr/bin/env bash\necho "$(basename "$0")" >> "$CALLS"\n'
                '[[ "$(basename "$0")" != "${BROKEN:-}" ]]\n'
            )
            fake.chmod(0o755)
        (tmp_path / "_common.sh").write_text(
            "immomako_use_dev_db() { :; }\nimmomako_require_venv_python() { :; }\nimmomako_activate_venv() { :; }\n"
        )
        script = tmp_path / "load_all_default.sh"
        script.write_text((SCRIPTS / "load_all_default.sh").read_text())

        def run(**env):
            calls = tmp_path / "calls"
            calls.write_text("")
            result = subprocess.run(
                ["bash", str(script)],
                env={**os.environ, "CALLS": str(calls), "SKIP_DBT": "1", "RETRY_DELAY": "0", **env},
                capture_output=True,
                text=True,
            )
            return result, calls.read_text().split()

        return run

    def test_loads_every_source(self, load_all):
        result, calls = load_all()
        assert result.returncode == 0, result.stderr
        assert set(calls) == set(LOAD_SCRIPTS)

    def test_failure_retries_then_gives_the_resume_command(self, load_all):
        result, calls = load_all(BROKEN="load_qpv.sh")
        assert result.returncode == 1
        assert calls.count("load_qpv.sh") == 5
        assert "load_rp_csp.sh" not in calls
        assert "make data START_FROM=qpv" in result.stderr

    def test_start_from_skips_previous_steps(self, load_all):
        result, calls = load_all(START_FROM="filosofi_iris")
        assert result.returncode == 0, result.stderr
        assert calls[:2] == ["load_filosofi.sh", "load_rates.sh"]
        assert "load_dvf.sh" not in calls

    def test_start_from_dbt_loads_nothing(self, load_all):
        result, calls = load_all(START_FROM="dbt")
        assert result.returncode == 0, result.stderr
        assert calls == []

    def test_unknown_step_is_refused(self, load_all):
        result, calls = load_all(START_FROM="nope")
        assert result.returncode == 1
        assert calls == []
