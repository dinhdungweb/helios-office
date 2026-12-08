#!/usr/bin/env bash
# CORE-31: runs as the unprivileged node user, without production credentials.
set -euo pipefail
cd /workspace
export CI=true NEXT_TELEMETRY_DISABLED=1
cp .env.example .env
npm ci --include=dev --cache /npm-cache --prefer-offline --no-audit
npm run prisma:generate
python3 -m unittest discover -s infra/deploy/tests -v
npm run test
npm run audit:features -- --strict
NODE_ENV=production npm run build -w apps/web -- --webpack
NODE_ENV=production npm run build -w apps/api
npm run typecheck
npm run lint
