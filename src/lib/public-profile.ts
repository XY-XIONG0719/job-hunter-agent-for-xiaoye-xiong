import { extractMetadataFromText } from './skills';
import { roles, region } from './target';
import { localMatch, templateLetter } from './local-matching';
import type { CandidateProfile, JobPosting } from './types';

export const author = 'Xiaoye XIONG';
export const retrieved = '13 December 2026';

// Approved public summary. Never import the owner's local profile or database.
export const publicText = `Xiaoye XIONG — Digital Marketing & Content Strategy

Over 10 years of experience in integrated communications and digital marketing across media and advertising agencies.

• Independent digital content strategist — developed integrated campaigns, social media content and video projects for international brands.
• Condé Nast / Vogue China — managed digital projects, content strategy, WeChat CRM and e-commerce content, including collaborations with KOLs.
• Avon China, Saatchi & Saatchi and TBWA — marketing copywriting, brand campaigns and local adaptation of creative materials.

Education:
MSc in Digital Marketing and E-commerce, INSEEC Business School (Currently enrolled).
BA in Advertising, Huazhong Agricultural University
Skills: Digital Marketing, E-commerce, CRM, Social Media, KOL collaboration, Excel, PowerPoint, working knowledge of Photoshop and video production.
Languages: Chinese (native), English (fluent).`;

export function publicSession(listings: JobPosting[], upload?: { text: string; name: string }) {
  const cvText = upload?.text ?? publicText;
  const profile: CandidateProfile = {
    fullName: upload ? 'Your CV' : author, headline: upload ? 'Visitor profile' : 'Digital Marketing & Content Strategy',
    location: region, targetRoles: roles, email: '', phone: '', defaultLanguage: 'en',
    cvText, cvFileName: upload?.name, detectedSkills: extractMetadataFromText(cvText).detectedSkills,
    cvVersion: upload ? crypto.randomUUID() : 'public', updatedAt: new Date().toISOString(),
  };
  const jobs = listings.map(job => ({
    ...job, match: localMatch(job, profile),
    coverLetters: { en: templateLetter(job, profile, 'en'), fr: templateLetter(job, profile, 'fr') },
  }));
  return { profile, jobs };
}
