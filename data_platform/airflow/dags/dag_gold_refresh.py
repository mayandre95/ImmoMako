"""Gold refresh DAG.

Terminal DAG triggered by the domain ingestion DAGs. Rebuilds the dbt layer
(``stg_* -> normalized_* -> dim_/fact_ -> app_*``) on the dev database and runs
the data-quality tests, reusing ``scripts/dbt.sh`` (dbt on PATH via the image's
isolated venv).

``schedule=None``: it only runs when triggered (or manually), so multiple
domain loads in the same window coalesce instead of racing — ``max_active_runs=1``
serialises overlapping triggers.
"""
from __future__ import annotations

from airflow import DAG
from airflow.operators.bash import BashOperator

from immomako import DEFAULT_ARGS, SCRIPTS_DIR, START_DATE

with DAG(
    dag_id="immomako_gold_refresh",
    description="dbt deps/build/freshness — rebuild marts after ingestion",
    default_args=DEFAULT_ARGS,
    schedule=None,  # triggered by the domain DAGs
    start_date=START_DATE,
    catchup=False,
    max_active_runs=1,
    tags=["immomako", "dbt", "gold"],
) as dag:
    dbt_deps = BashOperator(
        task_id="dbt_deps",
        bash_command=f"bash {SCRIPTS_DIR}/dbt.sh deps",
    )
    # build = run + test node by node: a failing test stops the models downstream of it.
    dbt_build = BashOperator(
        task_id="dbt_build",
        bash_command=f"bash {SCRIPTS_DIR}/dbt.sh build",
    )
    # Warns when a source has not been reloaded recently (thresholds in _sources.yml).
    dbt_freshness = BashOperator(
        task_id="dbt_source_freshness",
        bash_command=f"bash {SCRIPTS_DIR}/dbt.sh source freshness",
    )

    dbt_deps >> dbt_build >> dbt_freshness
