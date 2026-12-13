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
      publishedAt: new Date().toISOString(), status: 'discovered', isLiveScraped: false,
      description: `Support the ${role} team with ${requirements.join(' and ')}. ${timing}`.trim(),
      requirements, tags: [role, ...requirements],
    };
  });
}

async function searchPortal(site: JobSite, role: string): Promise<JobPosting[]> {

  const jobs: JobPosting[] = [];
  try {
    const res = await fetch(searchUrl(site, role), {
      headers: { 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.7' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    for (const script of Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))) {
      let data;
      try { data = JSON.parse(script[1]); } catch { continue; }
      for (const p of [data].flat().flatMap(item => item?.['@graph'] ?? item)) {
        if (p?.['@type'] !== 'JobPosting' || typeof p.title !== 'string') continue;
        const contract = p.title + ' ' + p.employmentType;
        if (!/\b(stage|stagiaire|intern|internship)\b/i.test(contract) || /\b(cdi|cdd|alternance)\b/i.test(contract)) continue;
        if (!/marketing|e[- ]?commerce/i.test(p.title)) continue;
        const address = [p.jobLocation].flat().map(x => x?.address).find(a =>
          inRegion([a?.addressLocality, a?.addressRegion, a?.postalCode].join(' ')));
        const company = p.hiringOrganization?.name;
        if (!address || !company || !/^https?:\/\//i.test(p.url)) continue;
        jobs.push({
          id: 'stage-' + createHash('sha256').update(p.url).digest('hex').slice(0, 16),
          site, company, title: p.title, location: address.addressLocality || address.addressRegion || address.postalCode,
          url: p.url, contractType: 'Stage', recipientEmail: '', status: 'discovered',
          description: String(p.description || '').replace(/<[^>]+>/g, ' ').slice(0, 4000),
          publishedAt: p.datePosted || new Date().toISOString(), isLiveScraped: true,
          requirements: [], tags: [],
        });
      }
    }
  } catch { /* No live results on timeout. */ }
  return jobs;
}

export async function searchAllFiveJobSites(targetRoles: string[], _location: string) {
  // Search broad terms on each portal. Never require a particular date or duration.
  const groups = await Promise.all(ALL_JOB_SITES.map(async site => {
    const queries = Array.from(new Set(targetRoles.map(role => /marketing/i.test(role) ? 'marketing' : role)));
    return (await Promise.all(queries.map(role => searchPortal(site, role)))).flat();
  }));
  const live = groups.flat();
  const liveSites = new Set(live.map(j => j.site));
  const demos = demoInternships().filter(j => !liveSites.has(j.site));
  return {
    jobs: Array.from(new Map([...live, ...demos].map(j => [j.id, j])).values()),
    liveSitesCount: liveSites.size,
    sitesQueried: ALL_JOB_SITES,
  };
}
