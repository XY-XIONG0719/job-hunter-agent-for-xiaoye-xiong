import { isInternship } from './target';
import { buildHeuristicAnalysis, gradeJobCompatibility } from './gemini';
import { searchAllFiveJobSites } from './scrapers';
import { DEFAULT_PROFILE, readDatabase, writeDatabase } from './store';
import { AppDatabase, JobPosting, ScheduleRunLog } from './types';

async function seedInitialJobs(): Promise<JobPosting[]> {
  const { jobs } = await searchAllFiveJobSites(
    DEFAULT_PROFILE.targetRoles,
    DEFAULT_PROFILE.location
  );
  // Use fast deterministic grading on first cold seed so initial dashboard load is instant
  return jobs.map((job) => ({
    ...job,
    match: buildHeuristicAnalysis(job, DEFAULT_PROFILE),
  }));
}

export async function getAppDatabase(): Promise<AppDatabase> {
  return readDatabase(seedInitialJobs);
}

export async function executeJobScan(
  trigger: 'cron' | 'manual',
  useGeminiGrading = true
): Promise<{ db: AppDatabase; run: ScheduleRunLog }> {
  const db = await getAppDatabase();
  const { jobs: discovered, liveSitesCount, sitesQueried } =
    await searchAllFiveJobSites(db.profile.targetRoles, db.profile.location);

  const existingIds = new Set(db.jobs.map((j) => j.id));
  const existingKeys = new Set(
    db.jobs.map((j) => `${j.title.toLowerCase()}::${j.company.toLowerCase()}`)
  );

  const newlyAdded: JobPosting[] = [];
  for (const candidate of discovered) {
    const key = `${candidate.title.toLowerCase()}::${candidate.company.toLowerCase()}`;
    if (!existingIds.has(candidate.id) && !existingKeys.has(key)) {
      const match = useGeminiGrading
        ? await gradeJobCompatibility(candidate, db.profile)
        : buildHeuristicAnalysis(candidate, db.profile);
      newlyAdded.push({ ...candidate, match });
    }
  }

  // Also re-grade existing un-analyzed jobs if CV changed
  const updatedExisting = await Promise.all(
    db.jobs.filter(isInternship).map(async (job) => {
      if (!job.match) {
        const match = useGeminiGrading
          ? await gradeJobCompatibility(job, db.profile)
          : buildHeuristicAnalysis(job, db.profile);
        return { ...job, match };
      }
      return job;
    })
  );

  const allJobs = [...newlyAdded, ...updatedExisting];
  const avgScore =
    allJobs.length > 0
      ? Number(
          (
            allJobs.reduce((sum, j) => sum + (j.match?.overallScore ?? 7.0), 0) /
            allJobs.length
          ).toFixed(1)
        )
      : 0;

  const run: ScheduleRunLog = {
    id: `run-${Date.now()}`,
    timestamp: new Date().toISOString(),
    trigger,
    totalFound: discovered.length,
    newJobsAdded: newlyAdded.length,
    sitesQueried,
    liveSitesCount,
    avgScore,
    notes:
      newlyAdded.length > 0
        ? `Added ${newlyAdded.length} new Île-de-France internships graded 1–10.`
        : `Scanned all 5 sites (${discovered.length} matches checked, all up to date).`,
  };

  return updateDatabase(db.profile.cvVersion, current => {
    for (const job of current.jobs) job.match ??= updatedExisting.find(j => j.id === job.id)?.match;
    current.jobs.unshift(...newlyAdded.filter(j => !current.jobs.some(old => old.id === j.id)));
    current.runs = [run, ...current.runs].slice(0, 25);
    return { db: current, run };
  });
}

// Serialize short read/modify/write operations. Gemini calls stay outside this queue.
let pending = Promise.resolve();
export function updateDatabase<T>(version: string | undefined, edit: (db: AppDatabase) => T) {
  const result = pending.then(async () => {
    const db = await getAppDatabase();
    if (version && db.profile.cvVersion !== version) throw new Error('CV changed. Refresh and retry.');
    const value = edit(db);
    await writeDatabase(db);
    return value;
  });
  pending = result.then(() => {}, () => {});
  return result;
}
