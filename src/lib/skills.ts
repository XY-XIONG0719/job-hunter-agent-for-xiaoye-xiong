const MARKETING_SKILLS_DICTIONARY = [
  'Digital Marketing',
  'Brand Marketing',
  'Brand Management',
  'Brand Strategy',
  'E-commerce',
  'Shopify',
  'PrestaShop',
  'WooCommerce',
  'Amazon',
  'Google Ads',
  'Meta Ads',
  'Facebook Ads',
  'TikTok Ads',
  'LinkedIn Ads',
  'SEO',
  'SEA',
  'SEM',
  'Google Analytics',
  'GA4',
  'Looker Studio',
  'HubSpot',
  'Klaviyo',
  'Salesforce',
  'CRM',
  'Acquisition Strategy',
  'Growth Marketing',
  'Content Marketing',
  'Social Media',
  'Influencer Marketing',
  'KOL',
  'A/B Testing',
  'CRO',
  'Copywriting',
  'Excel',
  'PowerPoint',
  'Photoshop',
  'Python',
  'SQL',
  'Figma',
  'Canva',
  'Notion',
];

export function extractMetadataFromText(text: string): {
  detectedEmail?: string;
  detectedPhone?: string;
  detectedSkills: string[];
} {
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(\+?\d[\d\s().-]{7,}\d)/);

  // Exclude explicit gaps and learning goals from evidence.
  const lower = text.toLowerCase().split(/[\n;.!?]/).filter(line =>
    !/\b(no|not|never|without|missing|lack|learning|learn|wish|aucune?|sans|pas|jamais|apprendre|manque)\b/i.test(line)
  ).join('\n');
  const detectedSkills = MARKETING_SKILLS_DICTIONARY.filter((skill) =>
    new RegExp('\\b' + skill.toLowerCase() + '\\b').test(lower)
  );

  return {
    detectedEmail: emailMatch?.[0],
    detectedPhone: phoneMatch?.[0]?.trim(),
    detectedSkills: Array.from(new Set(detectedSkills)),
  };
}
