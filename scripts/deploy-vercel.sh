#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo " Job Hunter Agent — Vercel Production Deployment"
echo "=================================================="

if ! command -v vercel >/dev/null 2>&1; then
  echo "Error: Vercel CLI is not installed."
  echo "Install it first with: npm install -g vercel"
  exit 1
fi

if [ ! -f ".env" ]; then
  echo "Warning: .env file not found locally. Make sure GEMINI_API_KEY, GMAIL_USER, and GMAIL_APP_PASSWORD are set in your Vercel Project Settings."
else
  echo "Found local .env file."
  echo "Remember: Never commit .env to GitHub. Push secrets directly to Vercel via:"
  echo "  vercel env add GEMINI_API_KEY production"
  echo "  vercel env add GMAIL_USER production"
  echo "  vercel env add GMAIL_APP_PASSWORD production"
  echo "  vercel env add CRON_SECRET production"
fi

echo ""
echo "Running Vercel production deploy..."
vercel --prod

echo ""
echo "Done! Your 4x/day Vercel Cron (/api/cron) is defined in vercel.json:"
echo "  Schedule: 0 7,11,15,19 * * * (UTC -> 08:00, 12:00, 16:00, 20:00 CET)"
