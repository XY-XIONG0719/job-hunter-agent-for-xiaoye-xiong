#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo " Job Hunter Agent — Safe GitHub Publish Script"
echo "=================================================="

REPO_URL="${1:-}"

if [ ! -d ".git" ]; then
  echo "Initializing new Git repository..."
  git init
  git branch -M main
fi

# Verify .gitignore contains critical exclusions
for pattern in ".env" "data/" "*.pdf" "*.docx" "*.doc"; do
  if ! grep -qF "$pattern" .gitignore; then
    echo "ERROR: .gitignore is missing required protection pattern: $pattern"
    exit 1
  fi
done

# Ensure sensitive files are never staged
git add -A

# Catch forced or previously tracked private files. Only the root template is allowed.
ignored=$(git ls-files --cached --ignored --exclude-from=.gitignore)
if [[ -n "$ignored" ]]; then
  echo "ABORTED: Ignored files found in the Git index."
  exit 1
fi

# Accept only empty assignments and comments in the staged template.
template=$(git show :.env.example)
if grep -Ev '^(#.*|[[:space:]]*|(GEMINI_API_KEY|ENABLE_GMAIL_SEND|GMAIL_USER|GMAIL_APP_PASSWORD|CRON_SECRET)=)$' <<< "$template" >/dev/null; then
  echo "ABORTED: Invalid .env.example. Leave all values empty."
  exit 1
fi

# Inspect the index without printing any matched content. Fail closed on Git errors.
if git grep --cached -qE 'AIza[0-9A-Za-z_-]{30,}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|^[[:space:]]*(GEMINI_API_KEY|GMAIL_APP_PASSWORD|CRON_SECRET)[[:space:]]*=[[:space:]]*[^[:space:]]' --; then
  echo "ABORTED: Possible credential in staged files."
  exit 1
elif [[ $? -ne 1 ]]; then
  echo "ABORTED: Could not scan staged files."
  exit 1
fi

echo "Repository privacy checks passed."
git status --short

if ! git diff --cached --quiet; then
  git commit -m "feat: Job Hunter Agent dashboard, CV parser, 5-site search, and 4x/day cron"
else
  echo "No new changes to commit."
fi

if [ -n "$REPO_URL" ]; then
  if git remote get-url origin >/dev/null 2>&1; then
    git remote set-url origin "$REPO_URL"
  else
    git remote add origin "$REPO_URL"
  fi
  echo "Pushing main to origin..."
  git push -u origin main
else
  echo ""
  echo "Commit ready! To push to your GitHub repository, run:"
  echo "  bash scripts/publish-github.sh https://github.com/<your-username>/job-hunter-agent.git"
fi
