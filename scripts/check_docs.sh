#!/usr/bin/env bash
set -euo pipefail

required_files=(
  "README.md"
  "AGENTS.md"
  "docs/01-planning/product-spec.md"
  "docs/01-planning/release-targets.md"
  "docs/03-architecture/ad-monetization.md"
  "docs/05-markets/google-play.md"
  "docs/05-markets/analytics-and-firebase.md"
  "docs/06-release/release-checklist.md"
  "play-store/google-play.config.json"
)

for file in "${required_files[@]}"; do
  if [ ! -f "${file}" ]; then
    echo "Missing required doc or metadata file: ${file}" >&2
    exit 1
  fi
done

node <<'NODE'
const { defaultLanguage, storeListing } = require('./play-store/google-play.config.json');
for (const [field, limit] of Object.entries({ appName: 30, shortDescription: 80, fullDescription: 4000 })) {
  const localized = storeListing?.[field];
  if (!localized?.[defaultLanguage]?.trim() || Object.values(localized).some(value =>
    typeof value !== 'string' || !value.trim() || Array.from(value).length > limit)) {
    console.error(`Invalid or missing localized Play listing field: ${field}`);
    process.exitCode = 1;
  }
}
NODE

echo "Docs source-of-truth structure check passed."
