#!/usr/bin/env bash
# Compiles every JSON Schema and validates the example files against them.
set -euo pipefail
cd "$(dirname "$0")/.."
ALL="common map profile log-entry event export"
check() {
  local main=$1 data=$2 refs=()
  for s in $ALL; do [ "$s" = "$main" ] || refs+=(-r "schemas/$s.schema.json"); done
  node_modules/.bin/ajv validate --spec=draft2020 --strict=true --strict-required=false -c ajv-formats \
    -s "schemas/$main.schema.json" "${refs[@]}" -d "$data"
}
check map examples/map.json
check profile examples/profile.json
check log-entry examples/log-entry-question.json
check log-entry examples/log-entry-solve.json
check event examples/event.json
check export examples/export.json
