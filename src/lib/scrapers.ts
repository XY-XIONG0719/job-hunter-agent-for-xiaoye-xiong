import { JobPosting, JobSite } from './types';
import { inRegion, roles } from './target';
import { createHash } from 'crypto';

export const ALL_JOB_SITES: JobSite[] = [
  'Welcome to the Jungle', 'APEC', 'France Travail', 'HelloWork', 'Indeed',
];

function searchUrl(site: JobSite, role: string) {
  const q = encodeURIComponent('stage ' + role);
  const area = encodeURIComponent('Île-de-France');
  switch (site) {
    case 'Welcome to the Jungle': return `https://www.welcometothejungle.com/fr/jobs?query=${q}&aroundQuery=${area}`;
    case 'APEC': return `https://www.apec.fr/candidat/recherche-emploi.html/emploi?motsCles=${q}%20${area}`;
    case 'France Travail': return `https://candidat.francetravail.fr/offres/recherche?motsCles=${q}&lieux=11R`;
    case 'HelloWork': return `https://www.hellowork.com/fr-fr/emploi/recherche.html?k=${q}&l=${area}`;
    case 'Indeed': return `https://fr.indeed.com/jobs?q=${q}&l=${area}`;
  }
}

// Keep demo records distinct from extracted postings. Some intentionally omit timing.
export function demoInternships(): JobPosting[] {
  const examples: [string, string, string[], string][] = [
    ['Paris', 'Atelier Azur', ['Google Ads', 'GA4'], 'March 2027, six months'],
    ['Nanterre', 'Studio Éclat', ['Canva', 'Social Media'], ''],
    ['Paris', 'Maison Pixel', ['Excel', 'CRM'], 'Six months'],
    ['Montreuil', 'Marché Bleu', ['Shopify', 'SEO'], 'March 2027'],
    ['Versailles', 'Lumière Lab', ['SEO', 'Google Analytics'], 'Mars 2027, 6 mois'],
    ['Paris', 'Studio Sillage', ['Brand Strategy', 'Figma'], ''],
    ['Courbevoie', 'Arc Démo', ['CRM', 'HubSpot'], 'March 2027, six months'],
    ['Paris', 'Panier Démo', ['PrestaShop', 'Excel'], ''],
    ['Levallois-Perret', 'Nuage Studio', ['Meta Ads', 'Canva'], 'March 2027, six months'],
  ];
  return examples.map(([location, company, requirements, timing], i) => {
    const site = ALL_JOB_SITES[i % ALL_JOB_SITES.length];
    const role = roles[i % roles.length];
    return {
      id: 'demo-stage-' + i, title: role + ' Intern', company, location, site,
      contractType: 'Stage', url: searchUrl(site, role), recipientEmail: '',
      status: 'discovered', isLiveScraped: false,
      description: `Support the ${role} team with ${requirements.join(' and ')}. ${timing}`.trim(),
      requirements, tags: [role, ...requirements],
    };
  });
}

export const LIVE_SITES: JobSite[] = ['Welcome to the Jungle', 'France Travail', 'HelloWork'];

async function page(url: string) {
  try {
    const response = await fetch(url, {
      headers: { 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.7' },
      cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    return response.ok ? await response.text() : '';
  } catch {
    return '';
  }
}

function text(value: unknown): string {
  if (typeof value !== 'string') return '';
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/<[^>]+>/g, ' ').replace(/&(amp|lt|gt|quot|apos|nbsp|#x[\da-f]+|#\d+);/gi, (original, entity) => {
    if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? original;
    const code = Number(entity.slice(1).replace(/^x/i, '0x'));
    return code <= 0x10ffff ? String.fromCodePoint(code) : original;
  }).replace(/\s+/g, ' ').trim();
}

function listing(site: JobSite, url: string, title: string, company: string, location: string,
  description: string, publishedAt?: string): JobPosting[] {
  if (!company || !location || !/marketing|e[- ]?commerce/i.test(title) ||
      /\b(cdi|cdd|alternance|apprentissage)\b/i.test(title)) return [];
  return [{
    id: 'stage-' + createHash('sha256').update(url).digest('hex').slice(0, 16),
    site, url, title, company, location, description, contractType: 'Stage',
    publishedAt: typeof publishedAt === 'string' && Number.isFinite(Date.parse(publishedAt)) ? publishedAt : undefined,
    status: 'discovered', isLiveScraped: true, recipientEmail: '', requirements: [], tags: [],
  }];
}

async function jungleJobs(): Promise<JobPosting[]> {
  // The curated page includes the rendered cards and their serialized public data.
  const origin = 'https://www.welcometothejungle.com';
  const html = await page(origin + '/fr/pages/stage-marketing-paris');
  const raw = html.match(/window\.__INITIAL_DATA__\s*=\s*([^\r\n]+)/)?.[1];
  if (!raw) return [];
  const paths = new Set(Array.from(html.matchAll(/href="(\/fr\/companies\/[\w-]+\/jobs\/[\w-]+)"/g), m => m[1]));
  const jobs: JobPosting[] = [];
  try {
    const state = JSON.parse(JSON.parse(raw.trim().replace(/;$/, '')));
    for (const query of state.queries ?? []) {
      for (const result of query.state?.data?.results ?? []) {
        for (const hit of result.hits ?? []) {
          const path = `/fr/companies/${hit.organization?.slug}/jobs/${hit.slug}`;
          if (hit.contract_type !== 'internship' || !paths.has(path)) continue;
          const office = hit.offices?.find((o: { city: string; state: string }) =>
            o.city && inRegion(o.state || o.city));
          if (!office) continue;
          const missions = Array.isArray(hit.key_missions) ? hit.key_missions : [];
          jobs.push(...listing('Welcome to the Jungle', origin + path, text(hit.name),
            text(hit.organization.name), text(office.city),
            [hit.summary, ...missions].map(text).filter(Boolean).join('\n'), hit.published_at));
        }
      }
    }
  } catch { /* Missing or changed public data should not affect other sources. */ }
  return jobs;
}

function franceTravailJobs(html: string): JobPosting[] {
  const jobs: JobPosting[] = [];
  for (const card of Array.from(html.matchAll(/<a\b[^>]*href="(\/offres\/recherche\/detail\/[\w-]+)"[^>]*>([\s\S]*?)<\/a>/gi))) {
    const body = card[2];
    // Partner offers can say Stage in the title but CDI or CDD on the card.
    const contract = text(body.match(/class="contrat">([^<]+)/)?.[1]);
    if (!/^(stage|internship)$/i.test(contract)) continue;
    const byline = body.match(/class="subtext">([\s\S]*?)<span>([^<]+)<\/span>/);
    const location = text(byline?.[2]);
    if (!/^(75|77|78|91|92|93|94|95)\s*-/.test(location)) continue;
    jobs.push(...listing('France Travail', 'https://candidat.francetravail.fr' + card[1],
      text(body.match(/class="media-heading-title">([\s\S]*?)<\/span>/)?.[1]),
      text(byline?.[1]).replace(/\s*-$/, ''), location,
      text(body.match(/class="description">([\s\S]*?)<\/p>/)?.[1])));
  }
  return jobs;
}

async function helloDetail(path: string): Promise<JobPosting[]> {
  const url = 'https://www.hellowork.com' + path;
  const html = await page(url);
  for (const script of Array.from(html.matchAll(/<script[^>]*type=["']application\/ld(?:\+|&#x2b;|&#43;)json["'][^>]*>([\s\S]*?)<\/script>/gi))) {
    let post;
    try { post = JSON.parse(script[1]); } catch { continue; }
    if (post?.['@type'] !== 'JobPosting' || ![post.employmentType].flat().includes('INTERN')) continue;
    if (post.validThrough && Date.parse(post.validThrough) < Date.now()) continue;
    const address = [post.jobLocation].flat().map(x => x?.address).find(a =>
      a?.addressLocality && inRegion(a.addressRegion || a.postalCode || a.addressLocality));
    if (!address) continue;
    return listing('HelloWork', url, text(post.title), text(post.hiringOrganization?.name),
      text(address.addressLocality), text(post.description), post.datePosted);
  }
  return [];
}

async function helloJobs(queries: string[]) {
  const paths = new Set<string>();
  const pages = await Promise.all(queries.map(q => page(searchUrl('HelloWork', q))));
  for (const html of pages) {
    // Limit detail requests to the first three distinct internship cards per query.
    let count = 0;
    for (const card of Array.from(html.matchAll(/href="(\/fr-fr\/emplois\/\d+\.html)"[^>]*data-cy="offerTitle"[^>]*>/g))) {
      if (paths.has(card[1]) || !/\bstage\b/i.test(card[0])) continue;
      paths.add(card[1]);
      if (++count === 3) break;
    }
  }
  const jobs: JobPosting[] = [];
  const links = Array.from(paths);
  for (let i = 0; i < links.length; i += 3) {
    const batch = await Promise.all(links.slice(i, i + 3).map(helloDetail));
    jobs.push(...batch.flat());
  }
  return jobs;
}

export async function searchAllFiveJobSites(targetRoles: string[], _location: string) {
  const queries = Array.from(new Set(targetRoles.map(role => /marketing/i.test(role) ? 'marketing' : role)));
  const groups = await Promise.all([
    jungleJobs(), helloJobs(queries),
    ...queries.map(async q => franceTravailJobs(await page(searchUrl('France Travail', q)))),
  ]);
  const live = Array.from(new Map(groups.flat().map(j => [j.url, j])).values());
  const liveSites = new Set(live.map(j => j.site));
  // APEC and Indeed are demo-only. Never retry their blocked search pages.
  const demos = demoInternships().filter(j => !liveSites.has(j.site));
  return { jobs: [...live, ...demos], liveSitesCount: liveSites.size, sitesQueried: LIVE_SITES };
}
