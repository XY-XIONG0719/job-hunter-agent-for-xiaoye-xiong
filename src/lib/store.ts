import { demoInternships } from './scrapers';
import { preference, region, roles } from './target';
import { extractMetadataFromText } from './cv-parser';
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
Coursework: Digital Marketing, Brand Marketing, E-commerce
Class project: created a sample campaign with Canva and reviewed traffic in GA4.
Tools: Excel, Shopify, SEO`;

export const DEFAULT_PROFILE: CandidateProfile = {
  fullName: 'Alex Example',
  headline: preference,
  email: '',
  phone: '',
  location: region,
  targetRoles: roles,
  defaultLanguage: 'en',
  cvFileName: 'Demo_Template_CV.txt (Upload your own PDF/Word CV)',
  cvText: DEFAULT_CV_TEXT,
  cvVersion: computeCvVersion(DEFAULT_CV_TEXT),
  detectedSkills: extractMetadataFromText(DEFAULT_CV_TEXT).detectedSkills,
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
      if (!parsed.profile.cvVersion || parsed.profile.headline !== preference) {
        Object.assign(parsed.profile, { headline: preference, location: region, targetRoles: roles });
        // Preserve older records. The feed and batch scoring only target internships.
        if (!parsed.jobs.some(j => j.contractType === 'Stage')) parsed.jobs.push(...demoInternships());
      }
      syncCv(parsed);
      return parsed;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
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
    liveSitesCount: new Set(initialJobs.filter(j => j.isLiveScraped).map(j => j.site)).size,
    avgScore:
      initialJobs.length > 0
        ? Number(
            (
              initialJobs.reduce((acc, j) => acc + (j.match?.overallScore ?? 7.5), 0) /
              initialJobs.length
            ).toFixed(1)
          )
        : 0,
    notes: 'Initial discovery run across 5 job boards for Paris & Île-de-France internships.',
  };

  const initialDb: AppDatabase = {
    profile: { ...DEFAULT_PROFILE },
    jobs: initialJobs,
    runs: [initialRun],
  };

  await writeDatabase(initialDb);
  return initialDb;
}

export async function writeDatabase(db: AppDatabase): Promise<void> {
  const filePath = getDbFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temp = filePath + '.' + crypto.randomUUID();
  await fs.writeFile(temp, JSON.stringify(db, null, 2), 'utf-8');
  await fs.rename(temp, filePath);
}

export function syncCv(db: AppDatabase) {
  const profile = db.profile;
  const version = computeCvVersion(profile.cvText);
  profile.cvVersion = version;
  profile.detectedSkills = extractMetadataFromText(profile.cvText).detectedSkills;
  for (const job of db.jobs) {
    if (job.match?.cvVersion !== version) delete job.match;
    if (job.coverLetter?.cvVersion !== version) delete job.coverLetter;
    for (const lang of ['en', 'fr'] as const) {
      const draft = job.coverLetters?.[lang];
      if (draft && (draft.cvVersion !== version || draft.language !== lang)) delete job.coverLetters?.[lang];
    }
    if (job.coverLetters && !Object.keys(job.coverLetters).length) delete job.coverLetters;
    if (!job.coverLetter && job.status === 'tailored') job.status = 'reviewing';
  }
}
