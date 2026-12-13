declare module 'pdf-parse/lib/pdf-parse.js' {
  import type pdfParse from 'pdf-parse';
  export default pdfParse;
}

declare module 'mammoth/mammoth.browser.min.js' {
  export function extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }>;
}
