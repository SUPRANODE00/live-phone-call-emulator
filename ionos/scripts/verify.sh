#!/usr/bin/env bash
# Verify AIRLINK IONOS webspace deployment. Usage:
#   bash verify.sh [base-url]
set -u
BASE="${1:-https://houstonsataniccouncil.com/airlink}"
for route in health endpoint-map hardware-spectrum ledger; do
  echo "== $BASE/api/?route=$route"
  curl -s "$BASE/api/?route=$route" | head -c 400
  echo
done
echo "== config.php must be denied (403/404):"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/config.php"
