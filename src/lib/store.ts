import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { AppDatabase, CandidateProfile, JobPosting, ScheduleRunLog } from './types';

export function computeCvVersion(cvText: string): string {
  return crypto
    .createHash('sha256')
    .update((cvText || '').trim())
    .digest('hex')
    .slice(0, 12);
}

export const DEFAULT_CV_TEXT = `[DEMO CV TEMPLATE — Upload your personal PDF or Word (.docx) CV in the CV Parser Lab]

CANDIDATE: Alex Example
Location: Paris, France
Target Roles: Digital Marketing | Marketing Manager | Brand Manager | E-commerce

EDUCATION
Master / MSc in Marketing & Acquisition Strategy (Paris, France)
- Coursework: Digital Acquisition (Google Ads, Meta Ads), Brand Management, E-Commerce Strategy, CRM & Data Analytics.

EXPERIENCE HIGHLIGHTS (TEMPLATE)
Digital Marketing & E-Commerce Specialist (Project & Internship Experience)
- Executed paid social and search acquisition campaigns (Meta Ads, Google Shopping, TikTok Ads) focused on CAC reduction and ROAS growth.
- Managed Shopify / PrestaShop e-commerce merchandising, landing page A/B testing, and conversion rate optimization.
- Supported brand positioning, social media content calendars, and influencer/KOL partnerships.
- Built GA4 performance reporting dashboards and automated CRM retention sequences (Klaviyo / HubSpot).

CORE SKILLS
- Paid Media & Growth: Google Ads, Meta Ads, TikTok Ads, SEO/SEA, Acquisition Strategy
- Brand & E-Commerce: Brand Management, Shopify, PrestaShop, Amazon Marketplace, Content Strategy
- Analytics & Martech: Google Analytics 4 (GA4), Looker Studio, HubSpot, Klaviyo`;

export const DEFAULT_PROFILE: CandidateProfile = {
  fullName: 'Alex Example',
  headline: 'Digital Marketing, Brand Manager & E-Commerce Candidate — Paris, France',
  email: process.env.GMAIL_USER || '',
  phone: '',
  location: 'Paris, France',
  targetRoles: [
    'Digital Marketing',
    'Marketing Manager',
    'Brand Manager',
    'E-commerce',
  ],
  defaultLanguage: 'en',
  cvFileName: 'Demo_Template_CV.txt (Upload your own PDF/Word CV)',
  cvText: DEFAULT_CV_TEXT,
  cvVersion: computeCvVersion(DEFAULT_CV_TEXT),
  detectedSkills: [
    'Digital Marketing',
    'Brand Management',
    'E-commerce',
    'Google Ads',
    'Meta Ads',
    'SEO/SEA',
    'GA4',
    'Shopify',
    'HubSpot',
    'Klaviyo',
    'Acquisition Strategy',
  ],
  updatedAt: new Date().toISOString(),
};

function getDbFilePath(): string {
  // Vercel serverless filesystem is read-only outside /tmp
  if (process.env.VERCEL) {
    return '/tmp/job-hunter-db.json';
  }
  return path.join(process.cwd(), 'data', 'db.json');
}

export async function readDatabase(seedJobs: () => Promise<JobPosting[]>): Promise<AppDatabase> {
  const filePath = getDbFilePath();
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as AppDatabase;
    if (parsed && parsed.profile && Array.isArray(parsed.jobs)) {
      return parsed;
    }
  } catch {
    // Initialize fresh store
  }

  const initialJobs = await seedJobs();
  const initialRun: ScheduleRunLog = {
    id: `run-${Date.now()}`,
    timestamp: new Date().toISOString(),
    trigger: 'manual',
    totalFound: initialJobs.length,
    newJobsAdded: initialJobs.length,
    sitesQueried: [
      'Welcome to the Jungle',
      'APEC',
      'France Travail',
      'HelloWork',
      'Indeed',
    ],
    liveSitesCount: initialJobs.filter((j) => j.isLiveScraped).length,
    avgScore:
      initialJobs.length > 0
        ? Number(
            (
              initialJobs.reduce((acc, j) => acc + (j.match?.overallScore ?? 7.5), 0) /
              initialJobs.length
            ).toFixed(1)
          )
        : 0,
    notes: 'Initial discovery run across 5 job boards for Paris, France.',
  };

  const initialDb: AppDatabase = {
    profile: DEFAULT_PROFILE,
    jobs: initialJobs,
    runs: [initialRun],
  };

  await writeDatabase(initialDb);
  return initialDb;
}

export async function writeDatabase(db: AppDatabase): Promise<void> {
  const filePath = getDbFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(db, null, 2), 'utf-8');
}
