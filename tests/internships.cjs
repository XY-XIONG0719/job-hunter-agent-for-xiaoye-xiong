// Run with node --test tests/internships.cjs. No network or personal data.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ts = require('typescript');
const Module = require('node:module');

// Load the existing TS modules without a new test dependency.
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, ...args) {
  return resolve.call(this, name.startsWith('@/') ? path.join(__dirname, '../src', name.slice(2)) : name, ...args);
};
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

const { demoInternships, searchAllFiveJobSites } = require('../src/lib/scrapers');
const { DEFAULT_PROFILE, syncCv, writeDatabase } = require('../src/lib/store');
const { gradeJobCompatibility, generateCoverLetter } = require('../src/lib/gemini');
const { getAppDatabase } = require('../src/lib/bootstrap');
const letter = require('../src/app/api/jobs/[id]/cover-letter/route').POST;
const save = require('../src/app/api/state/route').POST;
const upload = require('../src/app/api/cv/parse/route').POST;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-test-'));
const cwd = process.cwd();
process.chdir(dir);
delete process.env.VERCEL;
delete process.env.GEMINI_API_KEY;
test.after(() => {
  process.chdir(cwd);
  fs.rmSync(dir, { recursive: true });
});

const profile = { ...DEFAULT_PROFILE, fullName: 'Sam Demo', cvText: 'Sam Demo\nProject: Google Ads\nNo GA4 experience' };
const jobs = demoInternships();
const job = jobs[0];
const db = { profile, jobs, runs: [] };
syncCv(db);
const request = data => new Request('http://localhost/', { method: 'POST', body: JSON.stringify(data) });
const draft = (language, id = job.id, regenerate = false) => letter(request({ language, regenerate, cvVersion: profile.cvVersion }), { params: { id } });
const response = data => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }] });
function check(d, lang) {
  assert.equal(d.language, lang);
  assert.match(d.subject, lang === 'en' ? /^Application for/ : /^Candidature au/);
  assert.match(d.body, lang === 'en' ? /^Dear Hiring Team/ : /^Madame, Monsieur/);
  assert.match(d.body, /Google Ads/);
  assert.doesNotMatch(d.body, /GA4|%|Salesforce|Alex Example/);
}

test('Both local languages, no invented skills or results', async () => {
  for (const lang of ['en', 'fr']) check(await generateCoverLetter(job, profile, lang), lang);
  job.match = await gradeJobCompatibility(job, profile);
  assert.deepEqual(job.match.missingKeywords, ['Digital Marketing', 'GA4']);
  assert.doesNotMatch(JSON.stringify(job.match.cvSuggestions), /GA4/);
  await writeDatabase(db);
});

test('Gemini scores, untrusted claims, concurrent duplicate requests and language cache', async () => {
  process.env.GEMINI_API_KEY = 'fictional-test';
  let calls = 0;
  global.fetch = async () => {
    calls++;
    await new Promise(resolve => setTimeout(resolve, 20));
    return response({ theme: 0, skills: [0, 99], overallScore: 8, strengths: ['Salesforce'], subject: 'Candidature', body: 'GA4 +50%' });
  };
  const score = await gradeJobCompatibility(job, profile);
  assert.equal(score.overallScore, 8);
  assert.doesNotMatch(JSON.stringify(score.strengths), /Salesforce/);
  const responses = await Promise.all([draft('en'), draft('en'), draft('fr')]);
  for (const [i, res] of responses.entries()) check((await res.json()).job.coverLetter, i === 2 ? 'fr' : 'en');
  for (const lang of ['fr','en']) check((await (await draft(lang)).json()).job.coverLetter, lang);
  assert.equal(calls, 3);
  await draft('en', jobs[1].id);
  await draft('fr', job.id, true);
  assert.equal(calls, 5);
});

test('Manual edit invalidates all jobs and rejects late generation', async () => {
  let release, started;
  const waiting = new Promise(resolve => { started = resolve; });
  global.fetch = () => new Promise(resolve => {
    release = () => resolve(response({ theme: 1, skills: [] }));
    started();
  });
  const late = draft('en', job.id, true);
  await waiting;
  const res = await save(request({ profile: { ...profile, cvText: 'Sam Demo\nExcel' } }));
  assert.equal(res.status, 200);
  release();
  assert.equal((await late).status, 409);
  const current = await getAppDatabase();
  assert.notEqual(current.profile.cvVersion, profile.cvVersion);
  assert.deepEqual(current.profile.detectedSkills, ['Excel']);
  assert.ok(current.jobs.every(j => !j.match && !j.coverLetter && !j.coverLetters));
});

test('Upload invalidates a current score and draft even with no detected skills', async () => {
  delete process.env.GEMINI_API_KEY;
  const current = await getAppDatabase();
  current.jobs[0].match = await gradeJobCompatibility(job, current.profile);
  const en = await generateCoverLetter(job, current.profile, 'en');
  Object.assign(current.jobs[0], { coverLetter: en, coverLetters: { en } });
  await writeDatabase(current);
  const form = new FormData();
  form.set('file', new File(['Sam Demo\nStudent project on museum visitor interviews and community events.'], 'fictional.txt'));
  const res = await upload(new Request('http://localhost/', { method: 'POST', body: form }));
  assert.equal(res.status, 200);
  const next = await getAppDatabase();
  assert.deepEqual(next.profile.detectedSkills, []);
  assert.ok(!next.jobs[0].match && !next.jobs[0].coverLetters && !next.jobs[0].coverLetter);
});

test('Five portal queries, regional internships without dates, no CDI or outside jobs', async () => {
  const sites = new Set();
  global.fetch = async url => {
    sites.add(new URL(url).hostname);
    assert.match(decodeURIComponent(url), /stage /);
    const item = { '@type': 'JobPosting', title: 'Stage Marketing', hiringOrganization: { name: 'Fiction' },
      jobLocation: { address: { addressLocality: 'Nanterre' } }, url: url.split('?')[0] };
    return new Response('<script type="application/ld+json">' + JSON.stringify([item,
      { ...item, title: 'Marketing CDI', url: url + 'cdi' },
      { ...item, jobLocation: { address: { addressLocality: 'Lyon' } }, url: url + 'lyon' },
    ]) + '</script>');
  };
  const result = await searchAllFiveJobSites(profile.targetRoles, profile.location);
  assert.equal(sites.size, 5);
  assert.equal(result.liveSitesCount, 5);
  assert.equal(result.jobs.length, 5);
  assert.ok(result.jobs.every(j => j.location === 'Nanterre' && j.contractType === 'Stage'));
});

test('Legacy profile migration preserves CV and past applications while adding internship listings', async () => {
  const legacy = { ...profile, headline: 'Old target', cvVersion: undefined, targetRoles: ['Marketing Manager'] };
  await writeDatabase({ profile: legacy, jobs: [{ ...job, contractType: 'CDI', id: 'legacy', status: 'applied', match: { overallScore: 9 } }], runs: [] });
  const next = await getAppDatabase();
  assert.equal(next.profile.cvText, legacy.cvText);
  assert.deepEqual(next.profile.targetRoles, ['Digital Marketing', 'Brand Marketing', 'Marketing', 'E-commerce']);
  assert.equal(next.jobs[0].status, 'applied');
  assert.equal(next.jobs[0].match, undefined);
  assert.ok(next.jobs.slice(1).length && next.jobs.slice(1).every(j => j.contractType === 'Stage'));
});
