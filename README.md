# Job Hunter Agent

A university MVP for Digital Marketing, Brand Marketing, Marketing and E-commerce internships in Paris and Île-de-France. March 2027 and six months are preferences. Missing timing information does not exclude a listing.

## Instructor walkthrough

The production build and Vercel previews are **read-only**. Open the dashboard without signing in. Filter the nine fictional jobs, open a card to inspect its score and CV suggestions, then switch between English and French in the cover letter tab. The CV tab shows the fictional profile used for those results.

Public results use deterministic local scoring and bilingual templates. Public requests cannot upload a file, edit the profile or pipeline, scan sites, run Gemini or send mail. The public state endpoint builds a fresh example without reading the local database. No external account, database or API key is needed to run the demo locally.

## Local development

Use Node.js 22 and npm. The app uses Next.js 15, React, TypeScript and Tailwind CSS.

```sh
npm ci
npm run dev
```

Open [the loopback dashboard](http://127.0.0.1:3000). Use this on a trusted personal computer. Do not expose the development server through a tunnel or reverse proxy. Private routes require development mode, a loopback host and a matching browser origin for writes. This is a single-user workspace without accounts.

- Initial setup and **Scan 3 Sites Now** contact public job sites. Listings and application history live in `data/db.json` in plain text. Historical results may expire. Check the original link before applying.
- Upload a text-based PDF, DOCX or TXT (10 MB maximum). Legacy DOC extraction is best effort. Scanned PDFs require external OCR. The app stores extracted text and metadata locally. Changing CV text invalidates old scores and drafts.
- Local scoring uses keyword overlap, experience evidence, role, timing and location. **Re-grade with Gemini** and bulk regrading can request AI scores from 1 to 10. Missing keywords and editing prompts use local text checks. A keyword match is not proof of proficiency.
- With Gemini configured, grading and drafting can send the full CV text and job information to Google. Use fictional data for demonstrations. Drafting uses Gemini to select a theme and CV keywords, then renders localized templates. Local scoring and templates also work without a key or when a request fails. Drafts are cached by job, CV version and language. Review facts, signature and recipient before use.

### Optional environment variables

Only create a local `.env` from `.env.example` if you do not already have one. Restart development after changing settings. Never commit credentials or put them in `NEXT_PUBLIC_*` variables.

| Name | Use |
| --- | --- |
| `GEMINI_API_KEY` | Optional local AI grading and draft planning. Leave empty to avoid API usage. |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Optional local Gmail sender and Google App Password. |
| `ENABLE_GMAIL_SEND` | Disabled unless explicitly set to `true` locally. Gmail also requires both credentials, a reviewed recipient, a current CV version and explicit confirmation. No CV attachment is sent. SMTP may reject invalid credentials. |
| `CRON_SECRET` | Only for optional scheduled scans. Use an independent random secret of at least 32 characters. |

Leave Gmail and Gemini variables unset on Vercel. Production rejects private operations even if those variables are accidentally configured.

## Sources and limitations

During a local check on 13 December 2026, two sources returned ten distinct internships. Counts change and are not guarantees.

| Source | Observed live results | Method or limitation |
| --- | ---: | --- |
| Welcome to the Jungle | 4 | Public Paris marketing page, embedded data and card links. Some detail pages restrict direct access. |
| HelloWork | 6 | Public job details with JobPosting JSON-LD. Up to three detail pages per search term. |
| France Travail | 0 | Search cards need explicit internship contracts and employer details. Conflicting CDD/CDI cards were excluded. |
| APEC and Indeed | Not queried in the final scan | Earlier HTTP 403 responses. Demo only. |

Local cards distinguish **Live** from **Demo**. The latest scan counts live listings separately from fallback examples. Recruiter addresses are left empty. Missing publication dates and requirements are not invented. Public site layouts and access restrictions can change.

## Tests and production preview

```sh
npm test
npx tsc --noEmit --incremental false
npm run build
npm start -- -H 127.0.0.1
```

Stop the development server first if it uses the same port. Tests use fictional data, temporary storage and mocked network calls. The build downloads Google Fonts. The production preview uses the same read-only mode as the public site.

## Publishing on Vercel Hobby

1. Review `git status` and `git ls-files`. Keep CVs, uploads, credentials, local backups and databases outside Git. Only the empty `.env.example` template belongs in the repository.
2. When ready to publish, push the reviewed commit to a personal GitHub repository. In a personal Vercel Hobby project import the repository, choose Next.js, use the repository root and Node.js 22, and keep the default build settings. No environment variables are required for the public demo.
3. Deploy the production branch. Check the production URL in a signed-out window before sharing it with the instructor. Confirm that the dashboard shows **Read-only demo**, nine Demo jobs and no private information.

The demo requires no persistent storage. Vercel Functions have [instance-local temporary storage](https://vercel.com/docs/functions/runtimes), so this app does not use a Vercel file database. Local history is never synchronized to the public site.

### Optional four daily scans

[Vercel Hobby cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) supports a maximum frequency of once a day per job. This project registers no native Vercel cron. The optional [GitHub Actions workflow](.github/workflows/internships.yml) uses a standard Ubuntu runner in a public repository only, following [GitHub's billing rules](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Leave it unconfigured for a private repository or for a dashboard-only submission.

To enable it after publishing, set the same random `CRON_SECRET` in Vercel Production and GitHub Actions repository secrets. Redeploy after setting the Vercel secret. Set the GitHub Actions repository variable `DEMO_HOST` to your own production hostname such as `my-demo.vercel.app`, without protocol or path. The job skips without the variable. Use **Run workflow** to verify setup.

The schedule requests `GET /api/cron` at 07:15, 11:15, 15:15 and 19:15 UTC. Execution can be delayed. The endpoint requires a matching Bearer token and returns only live counts per source. Results appear in Actions logs. Scheduled scans never access private profiles, call Gemini, send mail or update the public dashboard.
