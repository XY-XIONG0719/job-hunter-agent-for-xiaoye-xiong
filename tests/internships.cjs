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
const { author, publicSession, publicText } = require('../src/lib/public-profile');
const { DEFAULT_PROFILE, syncCv, writeDatabase } = require('../src/lib/store');
const { gradeJobCompatibility, generateCoverLetter } = require('../src/lib/gemini');
const { getAppDatabase } = require('../src/lib/bootstrap');
const letter = require('../src/app/api/jobs/[id]/cover-letter/route').POST;
const save = require('../src/app/api/state/route').POST;
const upload = require('../src/app/api/cv/parse/route').POST;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-test-'));
const cwd = process.cwd();
process.chdir(dir);
process.env.NODE_ENV = 'development';
delete process.env.VERCEL;
delete process.env.ENABLE_GMAIL_SEND;
const headers = { host: 'localhost', origin: 'http://localhost' };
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
const request = data => new Request('http://localhost/', { method: 'POST', headers, body: JSON.stringify(data) });
const draft = (language, id = job.id, regenerate = false) => letter(request({ language, regenerate, cvVersion: profile.cvVersion }), { params: Promise.resolve({ id }) });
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
  const res = await upload(new Request('http://localhost/', { method: 'POST', headers, body: form }));
  assert.equal(res.status, 200);
  const next = await getAppDatabase();
  assert.deepEqual(next.profile.detectedSkills, []);
  assert.ok(!next.jobs[0].match && !next.jobs[0].coverLetters && !next.jobs[0].coverLetter);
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

test('Public cards and JSON-LD: filter by region, contract and original URL, then match and rescan', async () => {
  const calls = new Set();
  const hit = {
    slug: 'stage_paris', organization: { slug: 'demo', name: 'Fiction' },
    name: 'Stage Marketing', offices: [{ city: 'Paris', state: 'Île-de-France' }],
    contract_type: 'internship', summary: 'Google Ads', key_missions: ['SEO'],
  };
  const hits = [hit, { ...hit, slug: 'no_link' }, { ...hit, offices: [{ city: 'Lyon' }] }];
  const state = { queries: [{ state: { data: { results: [{ hits }] } } }] };
  const ft = (id, contract) => `<a href="/offres/recherche/detail/${id}">
    <span class="media-heading-title">Stage Marketing</span>
    <p class="subtext">Fiction &amp; Co - <span>92 - Nanterre</span></p>
    <p class="description">SEO</p><p class="contrat">${contract}<span>6 mois</span></p></a>`;
  global.fetch = async url => {
    const { hostname, pathname } = new URL(url);
    calls.add(hostname);
    if (hostname === 'www.welcometothejungle.com') {
      return new Response(`<a href="/fr/companies/demo/jobs/stage_paris"></a>
window.__INITIAL_DATA__ = ${JSON.stringify(JSON.stringify(state))}
`);
    }
    if (hostname === 'candidat.francetravail.fr') return new Response(ft(1, 'CDD') + ft(2, 'Stage'));
    if (pathname.endsWith('recherche.html')) {
      return new Response([1, 2, 3].map(id =>
        `<a href="/fr-fr/emplois/${id}.html" title="Stage Marketing" data-cy="offerTitle"></a>`).join(''));
    }
    const post = {
      '@type': 'JobPosting', title: 'Stage Marketing', hiringOrganization: { name: 'Fiction' },
      employmentType: ['INTERN', 'FULL_TIME'], description: '<p>Excel &amp; SEO</p>',
      jobLocation: { address: { addressLocality: pathname.endsWith('2.html') ? 'Lyon' : 'Paris' } },
      validThrough: pathname.endsWith('3.html') ? '2000-01-01' : undefined,
    };
    return new Response(`<script type="application/ld&#x2B;json">${JSON.stringify(post)}</script>`);
  };
  const result = await searchAllFiveJobSites(profile.targetRoles, profile.location);
  assert.deepEqual([...calls].sort(), ['candidat.francetravail.fr','www.hellowork.com','www.welcometothejungle.com']);
  const live = result.jobs.filter(j => j.isLiveScraped);
  assert.equal(live.length, 3);
  assert.equal(result.liveSitesCount, 3);
  assert.ok(live.every(j => !j.publishedAt && !j.recipientEmail && !j.requirements.length));
  assert.equal(live.find(j => j.site === 'HelloWork').description, 'Excel & SEO');
  assert.equal(live.find(j => j.site === 'France Travail').company, 'Fiction & Co');
  assert.ok(live.some(j => j.url.endsWith('/detail/2')));
  assert.equal(result.jobs.filter(j => !j.isLiveScraped).length, 3);
  await writeDatabase({ profile, jobs: [], runs: [] });
  const scan = require('../src/app/api/jobs/search/route').POST;
  const first = await (await scan(request({}))).json();
  assert.equal(first.run.totalFound, 3);
  assert.equal(first.run.newJobsAdded, 3);
  assert.ok(first.jobs.filter(j => j.isLiveScraped).every(j =>
    j.match.cvVersion === profile.cvVersion && j.match.overallScore >= 1 && j.match.overallScore <= 10));
  const second = await (await scan(request({}))).json();
  assert.equal(second.run.newJobsAdded, 0);
  assert.equal(second.jobs.length, first.jobs.length);
});

test('Blocked or empty responses leave only clearly labelled demo records', async () => {
  global.fetch = async () => new Response('', { status: 403 });
  const result = await searchAllFiveJobSites(profile.targetRoles, profile.location);
  assert.equal(result.liveSitesCount, 0);
  assert.equal(result.jobs.length, 9);
  assert.ok(result.jobs.every(j => !j.isLiveScraped && !j.recipientEmail && !j.publishedAt));
});

test('Production and Vercel previews expose only public snapshots, without private operations or outbound calls', async () => {
  const state = require('../src/app/api/state/route');
  const handlers = [
    save, upload, letter,
    require('../src/app/api/jobs/search/route').POST,
    require('../src/app/api/jobs/[id]/route').PATCH,
    require('../src/app/api/jobs/[id]/analyze/route').POST,
    require('../src/app/api/email/send/route').POST,
  ];
  let outbound = 0;
  global.fetch = async () => { outbound++; throw Error('unexpected network request'); };
  process.env.GEMINI_API_KEY = 'test-only';
  process.env.GMAIL_USER = 'private@example.invalid';
  process.env.GMAIL_APP_PASSWORD = 'test-only';
  process.env.ENABLE_GMAIL_SEND = 'true';
  try {
    for (const mode of ['production', 'development']) {
      process.env.NODE_ENV = mode;
      if (mode === 'development') process.env.VERCEL = '1';
      const response = await state.GET(new Request('http://localhost/', { headers }));
      const demo = await response.json();
      assert.equal(demo.capabilities.readOnly, true);
      assert.equal(demo.capabilities.gmailConfigured, false);
      assert.equal(demo.profile.cvText, publicText);
      assert.equal(demo.profile.fullName, author);
      assert.equal(demo.profile.email + demo.profile.phone, '');
      assert.deepEqual(demo.profile.cvText.split('Education:\n')[1].split('\nSkills:')[0].split('\n'), [
        'MSc in Digital Marketing and E-commerce, INSEEC Business School (Currently enrolled).',
        'BA in Advertising, Huazhong Agricultural University',
      ]);
      assert.doesNotMatch(JSON.stringify(demo), /Sam Demo|private@example|test-only/);
      assert.equal(demo.jobs.length, 10);
      assert.ok(demo.jobs.every(j => j.isLiveScraped && j.match.engine === 'heuristic' &&
        j.coverLetters.en.engine === 'template' && j.coverLetters.fr.language === 'fr'));
      for (const fn of handlers) {
        const denied = await fn(request({ confirmed: true }), { params: Promise.resolve({ id: job.id }) });
        assert.equal(denied.status, 403);
      }
    }
    assert.equal(outbound, 0);
  } finally {
    process.env.NODE_ENV = 'development';
    for (const k of ['VERCEL','GEMINI_API_KEY','GMAIL_USER','GMAIL_APP_PASSWORD','ENABLE_GMAIL_SEND']) delete process.env[k];
  }
});

test('Local cross-origin requests, disabled Gmail and non-boolean confirmation are rejected', async () => {
  const send = require('../src/app/api/email/send/route').POST;
  const external = new Request('http://localhost/', { method: 'POST', headers: { ...headers, origin: 'https://example.invalid' } });
  assert.equal((await save(external)).status, 403);
  assert.equal((await send(request({ confirmed: true }))).status, 403);
  process.env.GMAIL_USER = 'test@example.invalid';
  process.env.GMAIL_APP_PASSWORD = 'test-only';
  process.env.ENABLE_GMAIL_SEND = 'true';
  assert.equal((await send(request({ confirmed: 'false' }))).status, 400);
  delete process.env.ENABLE_GMAIL_SEND;
});

test('Cron fails closed and returns only aggregate live counts on authorization', async () => {
  const cron = require('../src/app/api/cron/route').GET;
  let calls = 0;
  global.fetch = async () => { calls++; return new Response(''); };
  const get = token => cron(new Request('https://demo.invalid/api/cron', { headers: { authorization: 'Bearer ' + token } }));
  delete process.env.CRON_SECRET;
  assert.equal((await get('undefined')).status, 401);
  process.env.CRON_SECRET = 'x'.repeat(40);
  assert.equal((await get('y'.repeat(40))).status, 401);
  assert.equal(calls, 0);
  const data = await (await get(process.env.CRON_SECRET)).json();
  assert.deepEqual(Object.keys(data), ['total','sources']);
  assert.equal(data.total, 0);
  assert.ok(calls > 0);
  delete process.env.CRON_SECRET;
});

test('Visitor profiles independently re-grade the snapshot and reset without retaining previous results', () => {
  const snapshot = require('../src/lib/internships.json');
  assert.equal(new Set(snapshot.map(j => j.url)).size, 10);
  const listings = snapshot.map(j => ({ ...j, tags: [], requirements: [], contractType: 'Stage' }));
  const base = publicSession(listings);
  const first = publicSession(base.jobs, { name: 'one.pdf', text: 'Taylor Sample\nProject: SQL and Python' });
  const second = publicSession(base.jobs, { name: 'two.docx', text: 'Robin Sample\nProject: CRM and Social Media' });
  const data = first.jobs.find(j => j.company === 'Carrefour');
  assert.equal(data.match.strengths.length, 2);
  assert.ok(data.match.missingKeywords.includes('E-commerce'));
  assert.ok(data.match.cvSuggestions.length > 0);
  assert.match(data.coverLetters.en.body, /SQL/);
  assert.match(data.coverLetters.fr.body, /Python/);
  assert.doesNotMatch(JSON.stringify(second), /Taylor Sample|one\.pdf/);
  assert.doesNotMatch(JSON.stringify(first), /Robin Sample|two\.docx|Xiaoye XIONG/);
  assert.notEqual(data.match.overallScore, second.jobs.find(j => j.id === data.id).match.overallScore);
  const reset = publicSession(first.jobs);
  assert.deepEqual(reset.profile.cvText, base.profile.cvText);
  assert.deepEqual(reset.jobs.map(j => j.match.overallScore), base.jobs.map(j => j.match.overallScore));
  assert.doesNotMatch(JSON.stringify(reset), /Taylor Sample|one\.pdf/);
});
