import {
  CandidateProfile,
  CoverLetterDraft,
  CoverLetterLanguage,
  CVSuggestionItem,
  JobPosting,
  MatchAnalysis,
} from './types';

const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
];

async function callGeminiJSON<T>(prompt: string): Promise<T | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  for (const model of GEMINI_MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.35,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(18000),
        }
      );

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const rawText: string | undefined =
        data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      return JSON.parse(cleaned) as T;
    } catch {
      continue;
    }
  }

  return null;
}

function clampScore(val: number): number {
  if (Number.isNaN(val)) return 7.0;
  return Number(Math.min(10, Math.max(1, val)).toFixed(1));
}

export function buildHeuristicAnalysis(
  job: JobPosting,
  profile: CandidateProfile
): MatchAnalysis {
  const cvLower = profile.cvText.toLowerCase();
  const jobBlob = `${job.title} ${job.description} ${job.requirements.join(' ')} ${job.tags.join(' ')}`.toLowerCase();

  const keywords = [
    'digital marketing',
    'marketing manager',
    'brand',
    'e-commerce',
    'ecommerce',
    'shopify',
    'prestashop',
    'seo',
    'sea',
    'google ads',
    'meta ads',
    'tiktok',
    'ga4',
    'analytics',
    'crm',
    'hubspot',
    'klaviyo',
    'acquisition',
    'growth',
    'social media',
    'campaign',
    'content',
    'paris',
    'english',
    'french',
  ];

  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of keywords) {
    if (jobBlob.includes(kw)) {
      if (cvLower.includes(kw)) {
        matched.push(kw.toUpperCase());
      } else {
        missing.push(kw.toUpperCase());
      }
    }
  }

  const targetMatch = profile.targetRoles.some((r) =>
    job.title.toLowerCase().includes(r.toLowerCase().split(' ')[0])
  );

  const skillsScore = clampScore(6.2 + Math.min(3.4, matched.length * 0.45));
  const roleFitScore = clampScore(targetMatch ? 8.8 : 7.1);
  const expScore = clampScore(
    job.title.toLowerCase().includes('senior') || job.title.toLowerCase().includes('head')
      ? 6.6
      : 8.4
  );
  const locationLangScore = clampScore(
    job.location.toLowerCase().includes('paris') ? 9.5 : 7.8
  );

  const overallScore = clampScore(
    skillsScore * 0.35 + roleFitScore * 0.3 + expScore * 0.2 + locationLangScore * 0.15
  );

  const suggestions: CVSuggestionItem[] = [
    {
      id: `sug-${job.id}-1`,
      section: 'Headline & Summary',
      original: profile.headline,
      suggested: `${job.title} Candidate | ${profile.location} — ${profile.detectedSkills.slice(0, 3).join(', ')}`,
      reason: `Mirrors the exact "${job.title}" title for ATS and recruiter scan in the first 3 seconds.`,
      approved: true,
    },
    {
      id: `sug-${job.id}-2`,
      section: 'Experience Bullet',
      original: 'Highlight measurable campaign ROI and conversion optimization achievements from your CV.',
      suggested: `Led performance & brand campaigns aligned with ${job.company}'s omnichannel goals (${job.tags.slice(0, 3).join(', ')}), quantifying CAC reduction and conversion lift.`,
      reason: 'Highlights quantifiable impact tailored directly to the job scope.',
      approved: false,
    },
  ];

  if (missing.length > 0) {
    suggestions.push({
      id: `sug-${job.id}-3`,
      section: 'Core Skills Matrix',
      original: profile.detectedSkills.slice(0, 6).join(', '),
      suggested: `${profile.detectedSkills.slice(0, 6).join(', ')}, ${missing.slice(0, 3).join(', ')}`,
      reason: `Integrates priority role keywords (${missing.slice(0, 3).join(', ')}) found in ${job.company}'s posting.`,
      approved: false,
    });
  }

  return {
    overallScore,
    breakdown: {
      skills: skillsScore,
      experience: expScore,
      roleFit: roleFitScore,
      locationLang: locationLangScore,
    },
    strengths: [
      `Strong alignment with ${job.title} responsibilities based on ${profile.fullName}'s target roles.`,
      matched.length > 0
        ? `Verified CV overlap in: ${matched.slice(0, 5).join(', ')}.`
        : 'Solid foundation across Paid Media, Brand Positioning, and E-commerce conversion.',
      `Located in ${profile.location} with multi-market marketing & e-commerce readiness.`,
    ],
    gaps:
      missing.length > 0
        ? [
            `Consider explicitly emphasizing ${missing.slice(0, 3).join(', ')} in your CV summary.`,
            job.title.toLowerCase().includes('manager')
              ? 'Highlight team/agency coordination and budget ownership metrics clearly.'
              : 'Quantify campaign scale (monthly ad spend or traffic volume) where possible.',
          ]
        : ['Minor seniority framing adjustment recommended to underscore ownership.'],
    missingKeywords: missing.slice(0, 6),
    strategicAngle: `Position ${profile.fullName} as a data-driven ${profile.location} marketer blending acquisition rigor with E-commerce conversion and brand storytelling.`,
    cvSuggestions: suggestions,
    analyzedAt: new Date().toISOString(),
    engine: 'heuristic',
  };
}

export async function gradeJobCompatibility(
  job: JobPosting,
  profile: CandidateProfile
): Promise<MatchAnalysis> {
  const prompt = `You are an expert French & European Executive Tech/Marketing Recruiter evaluating a candidate's CV against a job posting.

CANDIDATE PROFILE:
Name: ${profile.fullName}
Location: ${profile.location}
Target Roles: ${profile.targetRoles.join(', ')}

CANDIDATE CV:
${profile.cvText.slice(0, 4500)}

JOB POSTING:
Site: ${job.site}
Title: ${job.title}
Company: ${job.company}
Location: ${job.location}
Contract: ${job.contractType}
Description: ${job.description}
Requirements: ${job.requirements.join('; ')}

TASK:
Grade compatibility from 1.0 to 10.0 and return strictly valid JSON with this exact schema:
{
  "overallScore": number (1.0 to 10.0, 1 decimal),
  "breakdown": {
    "skills": number (1.0 to 10.0),
    "experience": number (1.0 to 10.0),
    "roleFit": number (1.0 to 10.0),
    "locationLang": number (1.0 to 10.0)
  },
  "strengths": [string, string, string],
  "gaps": [string, string],
  "missingKeywords": [string, ...],
  "strategicAngle": string,
  "cvSuggestions": [
    {
      "section": string,
      "original": string,
      "suggested": string,
      "reason": string
    }
  ]
}`;

  interface GeminiMatchPayload {
    overallScore: number;
    breakdown: {
      skills: number;
      experience: number;
      roleFit: number;
      locationLang: number;
    };
    strengths: string[];
    gaps: string[];
    missingKeywords: string[];
    strategicAngle: string;
    cvSuggestions: Array<{
      section: string;
      original: string;
      suggested: string;
      reason: string;
    }>;
  }

  const aiResult = await callGeminiJSON<GeminiMatchPayload>(prompt);
  if (aiResult && typeof aiResult.overallScore === 'number') {
    return {
      overallScore: clampScore(aiResult.overallScore),
      breakdown: {
        skills: clampScore(aiResult.breakdown?.skills ?? aiResult.overallScore),
        experience: clampScore(aiResult.breakdown?.experience ?? aiResult.overallScore),
        roleFit: clampScore(aiResult.breakdown?.roleFit ?? aiResult.overallScore),
        locationLang: clampScore(aiResult.breakdown?.locationLang ?? 9.0),
      },
      strengths: Array.isArray(aiResult.strengths) ? aiResult.strengths.slice(0, 4) : [],
      gaps: Array.isArray(aiResult.gaps) ? aiResult.gaps.slice(0, 3) : [],
      missingKeywords: Array.isArray(aiResult.missingKeywords)
        ? aiResult.missingKeywords.slice(0, 8)
        : [],
      strategicAngle:
        aiResult.strategicAngle ||
        'Emphasize acquisition ROI, brand storytelling, and Paris market readiness.',
      cvSuggestions: Array.isArray(aiResult.cvSuggestions)
        ? aiResult.cvSuggestions.slice(0, 4).map((s, idx) => ({
            id: `sug-${job.id}-${idx + 1}`,
            section: s.section || 'Experience',
            original: s.original || 'Current CV phrasing',
            suggested: s.suggested || 'Recommended phrasing',
            reason: s.reason || 'Improves keyword and impact alignment.',
            approved: idx === 0,
          }))
        : [],
      analyzedAt: new Date().toISOString(),
      engine: 'gemini',
    };
  }

  return buildHeuristicAnalysis(job, profile);
}

export async function generateCoverLetter(
  job: JobPosting,
  profile: CandidateProfile,
  language: CoverLetterLanguage = 'en'
): Promise<CoverLetterDraft> {
  const langLabel = language === 'fr' ? 'French (Français professionnel)' : 'English';

  const prompt = `Write a concise, persuasive, personalized cover letter and email subject line in ${langLabel} for ${profile.fullName} applying to ${job.title} at ${job.company} in ${job.location}.

CANDIDATE CV:
${profile.cvText.slice(0, 3500)}

JOB DETAILS:
Title: ${job.title}
Company: ${job.company}
Requirements: ${job.requirements.join('; ')}
Description: ${job.description}

Return strictly valid JSON:
{
  "subject": string (compelling email subject line mentioning role and candidate name),
  "body": string (250-320 words, structured with greeting, strong hook referencing ${job.company}, concrete metrics from CV like -22% CAC and +14% conversion, and confident sign-off from ${profile.fullName})
}`;

  const aiResult = await callGeminiJSON<{ subject: string; body: string }>(prompt);
  if (aiResult && aiResult.subject && aiResult.body) {
    return {
      language,
      subject: aiResult.subject,
      body: aiResult.body,
      generatedAt: new Date().toISOString(),
      engine: 'gemini',
    };
  }

  if (language === 'fr') {
    return {
      language: 'fr',
      subject: `Candidature : ${job.title} — ${profile.fullName}`,
      body: `Madame, Monsieur,

Basé(e) à ${profile.location}, je souhaite vous proposer ma candidature au poste de ${job.title} chez ${job.company}, découvert sur ${job.site}.

Votre annonce a retenu toute mon attention par ses enjeux en ${job.tags.slice(0, 3).join(', ') || 'marketing digital et e-commerce'}. Fort(e) de compétences confirmées en ${profile.detectedSkills.slice(0, 5).join(', ')}, j'accompagne le développement de la notoriété de marque et l'optimisation des performances d'acquisition et de conversion.

Je serais ravi(e) d'échanger avec vous lors d'un entretien afin de vous présenter comment mon profil peut contribuer aux objectifs de ${job.company}.

Cordialement,
${profile.fullName}
${profile.email ? `${profile.email} | ` : ''}${profile.location}`,
      generatedAt: new Date().toISOString(),
      engine: 'template',
    };
  }

  return {
    language: 'en',
    subject: `Application for ${job.title} at ${job.company} — ${profile.fullName}`,
    body: `Dear Hiring Team at ${job.company},

I am writing to express my strong interest in the ${job.title} position in ${job.location}, discovered via ${job.site}. Based in ${profile.location}, I specialize in ${profile.targetRoles.join(', ')} with a focus on measurable brand and e-commerce growth.

${job.company}'s focus on ${job.tags.slice(0, 3).join(', ') || 'digital marketing and brand excellence'} aligns closely with my background in ${profile.detectedSkills.slice(0, 5).join(', ')}. Having reviewed your requirements, I am excited about the opportunity to bring data-driven campaign execution, conversion optimization, and cross-functional collaboration to your team.

Thank you for your consideration. I would welcome the opportunity to discuss how I can contribute to ${job.company}'s upcoming marketing and e-commerce initiatives.

Best regards,
${profile.fullName}
${profile.email ? `${profile.email} | ` : ''}${profile.location}`,
    generatedAt: new Date().toISOString(),
    engine: 'template',
  };
}
