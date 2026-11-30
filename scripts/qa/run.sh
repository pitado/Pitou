#!/usr/bin/env bash
set -euo pipefail
[[ "${DATABASE_URL:-}" == "postgresql://qa:qa@localhost:5432/pitou_qa" && "${E2E_BASE_URL:-}" == "http://localhost:3000" ]] || exit 2
mkdir -p qa-results
failed=0
run() {
  local name=$1; shift
  echo "::group::$name"
  if "$@" 2>&1 | tee "qa-results/$name.log"; then
    echo "| $name | PASS |" >> "$GITHUB_STEP_SUMMARY"
  else
    echo "| $name | FAIL |" >> "$GITHUB_STEP_SUMMARY"
    failed=1
  fi
  echo "::endgroup::"
}
printf '| Suite | Result |\n|---|---|\n' >> "$GITHUB_STEP_SUMMARY"
for suite in painel equipe marca operacao importar-cardapio pedidos-cardapio assinatura; do
  run "$suite" node "scripts/e2e-$suite.mjs"
done
run recuperacao-senha node scripts/qa/password-reset.mjs
run navegador node scripts/qa/browser.mjs
run jornadas node scripts/qa/journeys.mjs
run seguranca node --experimental-strip-types scripts/qa/security-regression.mjs
run concorrencia node scripts/qa/concurrency.mjs
run navegacao node --experimental-strip-types scripts/qa/navigation.mjs
run smoke npm run test:smoke
run seo npm run test:seo
exit "$failed"
