#!/usr/bin/env bash
# Load the DREES APL indicator (access to general practitioners) into raw_apl (wraps ingestion/drees/load_raw_apl.py).
#
# Usage:
#   load_apl.sh url --url https://.../apl.xlsx --truncate
#   load_apl.sh file path/to.xlsx --truncate
#   load_apl.sh sample
#   load_apl.sh --help
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

usage() {
  cat <<'EOF'
Usage: load_apl.sh --help | url <loader-args...> | file <path> [loader-args...] | sample [loader-args...]

  url [args...]            Load the remote DREES workbook (use --url or APL_URL).
  file <path> [args...]    Load a local XLSX or CSV; relative paths are under data_platform/.
  sample [args...]         Load tests/fixtures/apl_sample.csv with --truncate.
EOF
}

immomako_require_venv_python

LOADER=(python3 "$DATA_PLATFORM_ROOT/ingestion/drees/load_raw_apl.py")
SAMPLE_FILES=("$DATA_PLATFORM_ROOT/tests/fixtures/apl_sample.csv")

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then usage; exit 0; fi

if [[ "${1:-}" == "url" ]]; then
  shift
  exec "${LOADER[@]}" "$@"
fi

if [[ "${1:-}" == "file" ]]; then
  shift
  if [[ $# -lt 1 ]]; then echo "error: load_apl.sh file <path> [...]" >&2; exit 1; fi
  path=$1; shift
  if [[ "$path" != /* ]]; then path="$DATA_PLATFORM_ROOT/$path"; fi
  exec "${LOADER[@]}" --file "$path" "$@"
fi

if [[ "${1:-}" == "sample" ]]; then
  shift
  extra=(--truncate)
  if (($# > 0)); then extra+=("$@"); fi
  for sample in "${SAMPLE_FILES[@]}"; do
    "${LOADER[@]}" --file "$sample" "${extra[@]}"
  done
  exit 0
fi

echo "error: load_apl.sh requires a subcommand: url, file, or sample" >&2
usage >&2
exit 1
