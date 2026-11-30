#!/usr/bin/env bash
# Run from the repository root. Capture the complete output before summarizing it.
set -u
mkdir -p security/dependency-audit
date -u +'%Y-%m-%dT%H:%M:%SZ' > security/dependency-audit/started-at.txt
npm_config_fetch_retries=0 npm_config_fetch_timeout=15000 pnpm audit --json \
  > security/dependency-audit/audit-full.json \
  2> security/dependency-audit/audit-stderr.txt
status=$?
printf '%s\n' "$status" > security/dependency-audit/audit-exit-code.txt
node scripts/dependency-audit.mjs
