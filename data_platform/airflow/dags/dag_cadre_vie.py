"""Cadre de vie & sécurité DAG.

Monthly load of the SSMSI communal recorded-crime base into ``raw_delinquance`` (safety
score) and of the DREES access to general practitioners into ``raw_apl`` (shown, not
scored), then triggers the gold refresh.

Other cadre-de-vie sources (annuaire éducation, FINESS santé, GTFS transports)
have no loader yet — they will plug in here as new ``load_*.sh`` land.
"""
from __future__ import annotations

from airflow import DAG
from airflow.operators.trigger_dagrun import TriggerDagRunOperator

from immomako import (
    DEFAULT_ARGS,
    GOLD_REFRESH_DAG_ID,
    SOURCES,
    START_DATE,
    check_task,
    load_task,
)

with DAG(
    dag_id="immomako_cadre_vie",
    description="SSMSI délinquance -> raw_delinquance, DREES APL -> raw_apl",
    default_args=DEFAULT_ARGS,
    schedule="0 7 1 * *",  # 07:00, 1st of each month
    start_date=START_DATE,
    catchup=False,
    max_active_runs=1,
    tags=["immomako", "ingestion", "cadre_vie"],
) as dag:
    check_delinquance = check_task(
        "check_delinquance_source", SOURCES["DELINQUANCE_URL"]
    )
    load_delinquance = load_task(
        "load_delinquance",
        "load_delinquance.sh",
        ["url", "--url", SOURCES["DELINQUANCE_URL"], "--truncate"],
    )

    check_apl = check_task("check_apl_source", SOURCES["APL_URL"])
    load_apl = load_task(
        "load_apl", "load_apl.sh", ["url", "--url", SOURCES["APL_URL"], "--truncate"]
    )

    trigger_gold = TriggerDagRunOperator(
        task_id="trigger_gold_refresh",
        trigger_dag_id=GOLD_REFRESH_DAG_ID,
        reset_dag_run=True,
        wait_for_completion=False,
    )

    check_delinquance >> load_delinquance
    check_apl >> load_apl
    [load_delinquance, load_apl] >> trigger_gold
