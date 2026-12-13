#!/usr/bin/env bash
set -euo pipefail

# Deploy only a reviewed, committed snapshot. Never upload local ignored files.
if ! git diff --quiet HEAD -- || [[ -n "$(git ls-files --others --exclude-from=.vercelignore)" ]]; then
  echo "Review tracked changes and untracked deployment files first."
  exit 1
fi
if [[ -n "$(git ls-files --cached --ignored --exclude-from=.gitignore)" ]]; then
  echo "Ignored files are tracked. Review the repository first."
  exit 1
fi
echo "Deploying the read-only demo. No Gmail or Gemini credentials are needed."
vercel --prod
