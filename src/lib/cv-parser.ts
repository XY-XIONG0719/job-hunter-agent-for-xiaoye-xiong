import mammoth from 'mammoth';

export interface ParsedCVResult {
  fileName: string;
  fileType: 'pdf' | 'docx' | 'doc' | 'txt';
  text: string;
  wordCount: number;
  charCount: number;
  detectedEmail?: string;
  detectedPhone?: string;
  detectedSkills: string[];
}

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

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractReadableTextFromLegacyDoc(buffer: Buffer): string {
  // Legacy binary .doc files store ASCII/UTF-16LE runs; extract readable sequences cleanly
  const utf8Runs = buffer
    .toString('latin1')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .replace(/\s{3,}/g, '\n');

  const lines = utf8Runs
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length >= 4 && /[a-zA-ZÀ-ÿ]{3,}/.test(line));

  return cleanExtractedText(lines.join('\n'));
}

export async function parseCVBuffer(
  buffer: Buffer,
  fileName: string
): Promise<ParsedCVResult> {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  let fileType: ParsedCVResult['fileType'] = 'txt';
  let extractedText = '';

  if (ext === 'pdf') {
    fileType = 'pdf';
    // Import internal lib directly to avoid pdf-parse's debug test-file read on startup
    const pdfParseModule = (await import('pdf-parse/lib/pdf-parse.js')) as unknown as {
      default?: (dataBuffer: Buffer) => Promise<{ text: string }>;
    } & ((dataBuffer: Buffer) => Promise<{ text: string }>);
    const pdfParse = pdfParseModule.default || pdfParseModule;
    const pdfData = await pdfParse(buffer);
    extractedText = cleanExtractedText(pdfData.text || '');
  } else if (ext === 'docx') {
    fileType = 'docx';
    const result = await mammoth.extractRawText({ buffer });
    extractedText = cleanExtractedText(result.value || '');
  } else if (ext === 'doc') {
    fileType = 'doc';
    try {
      // Attempt mammoth first in case it's a renamed .docx
      const result = await mammoth.extractRawText({ buffer });
      extractedText = cleanExtractedText(result.value || '');
    } catch {
      extractedText = extractReadableTextFromLegacyDoc(buffer);
    }
    if (!extractedText) {
      extractedText = extractReadableTextFromLegacyDoc(buffer);
    }
  } else if (ext === 'txt' || ext === 'md') {
    fileType = 'txt';
    extractedText = cleanExtractedText(buffer.toString('utf-8'));
  } else {
    throw new Error(
      `Unsupported file format ".${ext}". Please upload a PDF (.pdf), Word (.docx / .doc), or Text (.txt) CV.`
    );
  }

  if (!extractedText || extractedText.length < 15) {
    throw new Error(
      'Could not extract readable text from this file. If it is a scanned image PDF, please export a text-based PDF or .docx file.'
    );
  }

  const words = extractedText.split(/\s+/).filter(Boolean);
  const meta = extractMetadataFromText(extractedText);

  return {
    fileName,
    fileType,
    text: extractedText,
    wordCount: words.length,
    charCount: extractedText.length,
    detectedEmail: meta.detectedEmail,
    detectedPhone: meta.detectedPhone,
    detectedSkills: meta.detectedSkills,
  };
}
