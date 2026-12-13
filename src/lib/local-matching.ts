import { extractMetadataFromText } from './skills';
import { inRegion } from './target';
import type { CandidateProfile, CoverLetterDraft, CoverLetterLanguage, JobPosting, MatchAnalysis } from './types';

export function clampScore(val: number): number {
  if (Number.isNaN(val)) return 7.0;
  return Number(Math.min(10, Math.max(1, val)).toFixed(1));
}

export function evidence(job: JobPosting, profile: CandidateProfile) {
  const listing = [job.title, job.description, ...job.requirements, ...job.tags].join(' ');
  const required = extractMetadataFromText(listing).detectedSkills;
  const cv = extractMetadataFromText(profile.cvText).detectedSkills;
  const matched = required.filter(skill => cv.includes(skill));
  const missing = required.filter(skill => !cv.includes(skill));
  return { matched, missing, required };
}

export function localMatch(job: JobPosting, profile: CandidateProfile): MatchAnalysis {
  const { matched, missing, required } = evidence(job, profile);
  const skills = required.length ? clampScore(1 + 9 * matched.length / required.length) : 1;
  const experience = matched.some(skill => profile.cvText.split('\n').some(line =>
    line.toLowerCase().includes(skill.toLowerCase()) && /project|projet|stage|intern|experience|expérience/i.test(line))) ? 7 : 1;
  const timing = Number(/\b(march|mars) 2027/i.test(job.description)) +
    Number(/\b(6|six)[ -](months?|mois)/i.test(job.description));
  const roleFit = /stage|intern/i.test(job.contractType) ? 8 + timing : 1;
  const locationLang = inRegion(job.location) ? 10 : 1;
  return {
    overallScore: profile.cvText.trim() ? clampScore(skills * .5 + experience * .25 + roleFit * .15 + locationLang * .1) : 1,
    breakdown: { skills, experience, roleFit, locationLang },
    strengths: matched.map(skill => 'CV mentions: ' + skill),
    gaps: missing.map(skill => 'Not evidenced in CV: ' + skill),
    missingKeywords: missing,
    strategicAngle: matched.length ? 'Discuss a specific example behind a CV keyword.' : 'Review the requirements and add evidence only if you have it.',
    cvSuggestions: matched.slice(0, 3).map((skill, i) => ({
      id: job.id + '-' + i, section: 'Relevant examples', original: skill,
      suggested: `Explain where you used ${skill}, if applicable. Include only verifiable details.`,
      reason: 'This term appears in both the listing and your CV.',
    })),
    analyzedAt: new Date().toISOString(), engine: 'heuristic', cvVersion: profile.cvVersion,
  };
}

// Gemini selects the emphasis and CV evidence. Only localized, future-oriented
// sentences and verified keyword IDs reach the draft, never free-form assertions.
export const themes = [
  ['I would like to explore how your team tests campaign ideas and uses feedback to decide what to try next.',
    'Je souhaite découvrir comment votre équipe teste ses idées de campagne et utilise les retours pour orienter ses choix.'],
  ['I am interested in how a brand keeps a consistent voice across channels while adapting to different audiences.',
    'Je souhaite comprendre comment une marque préserve son identité sur différents canaux tout en s’adaptant à ses publics.'],
  ['I would like to study how visitors discover products and where small changes could make the shopping experience simpler.',
    'Je souhaite étudier la découverte des produits et les améliorations qui pourraient simplifier le parcours d’achat.'],
];

export function templateLetter(job: JobPosting, profile: CandidateProfile, language: CoverLetterLanguage,
  plan?: { theme: number; skills: number[] } | null): CoverLetterDraft {
  const { matched } = evidence(job, profile);
  const fr = language === 'fr';
  const fallback = /commerce/i.test(job.title) ? 2 : /brand|marque/i.test(job.title) ? 1 : 0;
  const valid = plan && Number.isInteger(plan.theme) && themes[plan.theme] && Array.isArray(plan.skills);
  const focus = themes[valid ? plan.theme : fallback][fr ? 1 : 0];
  const translations: Record<string, string> = {
    'Digital Marketing': 'marketing digital', 'Brand Marketing': 'marketing de marque',
    'Brand Management': 'gestion de marque', 'Brand Strategy': 'stratégie de marque',
    'Social Media': 'réseaux sociaux', 'Content Marketing': 'marketing de contenu',
    'Influencer Marketing': 'marketing d’influence', 'Acquisition Strategy': 'stratégie d’acquisition',
    'A/B Testing': 'tests A/B', 'Copywriting': 'rédaction publicitaire',
  };
  const keywords = matched.filter((_, i) => !valid || plan.skills.includes(i)).slice(0, 2)
    .map(skill => fr ? translations[skill] || skill : skill).join(fr ? ' et ' : ' and ');
  const role = /commerce/i.test(job.title) ? 'e-commerce' : /brand|marque/i.test(job.title) ? (fr ? 'marketing de marque' : 'brand marketing') :
    /digital|numérique/i.test(job.title) ? (fr ? 'marketing digital' : 'digital marketing') : 'marketing';
  const company = job.company.replace(/[\r\n]/g, ' ');
  const signature = profile.fullName && profile.cvText.toLowerCase().includes(profile.fullName.toLowerCase()) ? profile.fullName : (fr ? '[Votre nom]' : '[Your name]');
  const paragraphs = fr ? [
    'Madame, Monsieur,',
    `Je vous propose ma candidature pour le stage en ${role} chez ${company}. Je recherche de préférence un stage de six mois à partir de mars 2027 en Île-de-France.`,
    focus,
    keywords && `Mon CV mentionne ${keywords}. Je souhaite préciser ces éléments lors d’un échange sur les missions du stage.`,
    'Pourriez-vous me présenter les priorités de votre équipe pour les premières semaines du stage ? Je vous remercie de l’attention portée à ma candidature.',
    'Cordialement,\n' + signature,
  ] : [
    'Dear Hiring Team,',
    `I am applying for the ${role} internship at ${company}. My preference is a six-month internship starting in March 2027 in the Paris region.`,
    focus,
    keywords && `My CV mentions ${keywords}. I would welcome the opportunity to discuss how these relate to the work of your team.`,
    'I would be interested to hear which projects you would like the intern to tackle in the first few weeks. Thank you for considering my application.',
    'Kind regards,\n' + signature,
  ];
  return {
    language, subject: fr ? `Candidature au stage en ${role} – ${company}` : `Application for the ${role} internship at ${company}`,
    body: paragraphs.filter(Boolean).join('\n\n'), engine: valid ? 'gemini' : 'template',
    generatedAt: new Date().toISOString(), cvVersion: profile.cvVersion,
  };
}
