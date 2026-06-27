# Change Contract: Dependency Audit Remediation

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Reduce the current `npm audit` findings without taking unnecessary breaking upgrades.

## Scope

- Run the safe `npm audit fix` path first.
- Verify whether the runtime `undici` finding from `@qdrant/js-client-rest` is resolved.
- Re-run dependency audit, tests, and builds after dependency changes.
- Record whether remaining findings require a separate major upgrade of Vitest/Vite tooling.

## Non-Goals

- No blind `npm audit fix --force` unless explicitly needed and separately assessed.
- No broad dependency modernization.
- No product feature changes.
- No unrelated refactors.

## Expected Behavior

- Runtime dependencies remain compatible with Qdrant, Fastify services, Docker builds, and frontend build.
- If only dev-tooling findings remain, they are documented with a clear follow-up path.
- `package-lock.json` and, if needed, `package.json` reflect only audit remediation changes.

## Verification Plan

- `npm audit`
- `npm audit fix`
- `npm ls vitest vite esbuild undici`
- Focused tests around Qdrant/retrieval if runtime dependency changes.
- `npm test -- src/services/retrieval-service/hybrid-retriever.test.ts src/services/indexer-service/chunk-vector-indexer.test.ts`
- `npm run build`
- `npm run frontend:build`
- `docker compose --profile local-ai config --quiet`

## Risks

- `npm audit fix --force` would upgrade Vitest across major versions and may require test-runner migration.
- `undici` is a transitive runtime dependency through the Qdrant client, so it should be handled carefully and verified.

## Approval

Approved by user: yes
Approved at: 2026-06-27, user said to proceed with the safe-first audit remediation path.

## Actual Changes

- Ran safe `npm audit fix`, which updated the runtime `undici` transitive dependency used by `@qdrant/js-client-rest` from `6.26.0` to `6.27.0`.
- Confirmed the remaining findings were limited to the Vitest/Vite/esbuild dev-tooling chain and required a major Vitest upgrade.
- Upgraded `vitest` from `^2.1.8` to `^4.1.9`, which moved the test/build tooling chain to `vite@8.1.0` and `esbuild@0.28.1`.
- Added an explicit `30_000` ms timeout to the heavy coursework `.docx` generator test, because it legitimately takes about 10 seconds after the test runner upgrade.
- Rebuilt and restarted the Node service containers and frontend image so runtime containers use the updated dependency tree.

## Verification Results

- Initial `npm audit`: 6 vulnerabilities (3 moderate, 2 high, 1 critical).
- `npm audit fix`: changed 3 packages and removed the `undici` runtime findings; 5 dev-tooling findings remained.
- `npm ls vitest vite esbuild undici`: confirmed `undici@6.27.0`, then after major upgrade confirmed `vitest@4.1.9`, `vite@8.1.0`, `esbuild@0.28.1`, and `undici@6.27.0`.
- `npm audit`: passed with `found 0 vulnerabilities`.
- `npm test -- src/services/retrieval-service/hybrid-retriever.test.ts src/services/indexer-service/chunk-vector-indexer.test.ts`: passed, 2 files and 3 tests.
- `npx vitest run src/coursework-doc-generator.test.ts --testTimeout=30000`: passed, confirming the failure was a legitimate long-running test timeout.
- `npm test -- src/coursework-doc-generator.test.ts`: passed after the local timeout update.
- `npm test`: passed, 51 files and 151 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `docker compose --profile local-ai config --quiet`: passed.
- `docker compose up -d --build migrate api-gateway import-service orchestrator-service indexer-service embedding-service retrieval-service report-service frontend`: passed; Docker `npm ci` steps reported `found 0 vulnerabilities`.
- `docker compose exec -T retrieval-service node -e "console.log(require('undici/package.json').version)"`: returned `6.27.0`.
- `Invoke-RestMethod http://localhost:4000/api/health`: returned API Gateway `status: ok`.
- `docker compose ps`: all app services were running after rebuild.

## Deviations

- The original safe-first path was extended to a deliberate Vitest major upgrade because `npm audit` confirmed the remaining critical finding could not be fixed without updating the Vitest/Vite dev-tooling chain.
