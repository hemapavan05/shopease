#!/usr/bin/env bash
# End-to-end check: browse, register, order. Usage: ./scripts/smoke-test.sh [base-url]
set -euo pipefail
BASE=${1:-http://localhost:8080}
PRODUCTS=${PRODUCTS_URL:-$BASE}; USERS=${USERS_URL:-$BASE}; ORDERS=${ORDERS_URL:-$BASE}
EMAIL="smoke-$(date +%s)-$RANDOM@example.com"
json() { curl -fsS -H 'Content-Type: application/json' "$@"; }

for i in $(seq 1 30); do
  curl -fsS "$PRODUCTS/api/products" >/dev/null 2>&1 &&
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$ORDERS/api/orders")" = 401 ] &&
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$USERS/api/users/me")" = 401 ] && break
  [ "$i" = 30 ] && { echo "services did not become ready"; exit 1; }
  sleep 2
done

TOKEN=$(json "$USERS/api/users/register" -d "{\"email\":\"$EMAIL\",\"password\":\"smoke-test-123\"}" | sed -E 's/.*"token":"([^"]+)".*/\1/')
json "$ORDERS/api/orders" -H "Authorization: Bearer $TOKEN" -d '{"items":[{"productId":1,"quantity":2}]}' | grep -q '"totalCents":159800'
json "$ORDERS/api/orders" -H "Authorization: Bearer $TOKEN" | grep -q '"Wireless Mouse"'
echo "smoke test passed"
