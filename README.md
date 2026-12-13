# Job Hunter Agent — Internships

Find **Digital Marketing, Brand Marketing, Marketing and E-commerce internships** in Paris and Île-de-France. March 2027 and six months are preferences. Listings with unspecified dates or duration remain eligible.

## Features

- **4x/Day Automated Job Search**: Scheduled via Vercel Cron (`vercel.json` -> `0 7,11,15,19 * * *` UTC, corresponding to **08:00, 12:00, 16:00, and 20:00 CET / Paris time**).
- **Live internship search** reads the public Welcome to the Jungle Paris marketing page, France Travail cards with explicit internship contracts and HelloWork posting details (up to three per query). Listings without confirmed details can be skipped. APEC and Indeed are demo-only. Demo records have separate labels and do not count as live results.
- **Scan 3 Sites Now** scores new listings locally for a fast preview. Use **Re-grade with Gemini** on any listing for AI scoring. Saved listings remain in the feed across scans, so check the original posting before applying.
- **Gemini CV Match Grader (1–10)**: Scores each job against your active CV across Skills, Experience, Role Fit, and Paris Location/Language, highlighting strengths, gaps, and missing ATS keywords.
- **Cover Letter Studio (EN Default / FR Switch)**: Gemini selects a focus and CV keywords for localized drafts. English and French drafts are cached separately per job and CV version. Review the signature and save edits before closing.
- **CV Suggestions Reviewer**: Side-by-side CV bullet point improvements with Approve / Skip toggles.
- **CV Parser (PDF & Word)**:
  - Integrated Node.js upload endpoint (`/api/cv/parse`) supporting `.pdf`, `.docx`, `.doc`, and `.txt` in the **CV Parser Lab** tab.
  - Standalone Python CLI parser (`scripts/cv_parser.py`) for local CLI testing.
- **Gmail Application Dispatcher (Confirmation-Gated)**: Sends applications through your Gmail account **only after explicit confirmation** in the confirmation modal.
- **Privacy** Keep private files in `data/` or `uploads/`. Use fictional data for shared demos. The API has no user authentication.

---

## Quick Start (Local Development)

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables** in `.env` (see `.env.example`):
   ```env
   GEMINI_API_KEY=
   GMAIL_USER=
   GMAIL_APP_PASSWORD=
   CRON_SECRET=
   ```
   > **Gmail App Password**: Enable 2-Step Verification in your Google Account → Security → App Passwords → generate a 16-character password for Mail.

3. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Testing the CV Parser (Python CLI & Web UI)

- **Web UI**: Open the **CV Parser Lab (PDF / Word)** tab and drag-and-drop any `.pdf`, `.docx`, `.doc`, or `.txt` CV file.
- **Python CLI**:
  ```bash
  python3 scripts/cv_parser.py /path/to/your_cv.docx --json
  python3 scripts/cv_parser.py /path/to/your_cv.pdf
  ```

---

## Publishing Safely to GitHub

Review all local files before running this script. It stages changes, checks ignored files and common credential patterns, then commits and pushes when given a repository URL.

```bash
bash scripts/publish-github.sh https://github.com/<your-username>/job-hunter-agent.git
```

---

## Deploying Live to Vercel

1. Install Vercel CLI (`npm install -g vercel`) and sign in (`vercel login`).
2. Add your secrets in Vercel (never via git):
   ```bash
   vercel env add GEMINI_API_KEY production
   vercel env add GMAIL_USER production
   vercel env add GMAIL_APP_PASSWORD production
   vercel env add CRON_SECRET production
   ```
3. Run the deployment script:
   ```bash
   bash scripts/deploy-vercel.sh
   ```
