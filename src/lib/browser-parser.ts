// Browser only. No upload endpoint, persistent storage, third-party worker or CDN.
const MAX_TEXT = 50000;

function checkWordArchive(data: ArrayBuffer) {
  const view = new DataView(data);
  let size = 0;
  let entries = 0;
  let document = false;
  for (let i = 0; i + 46 <= data.byteLength; i++) {
    if (view.getUint32(i, true) !== 0x02014b50) continue;
    size += view.getUint32(i + 24, true);
    const length = view.getUint16(i + 28, true);
    const name = new TextDecoder().decode(data.slice(i + 46, i + 46 + length));
    if (name === 'word/document.xml') document = true;
    if (++entries > 500 || size > 20 * 1024 * 1024) throw Error('This Word document is too large to unpack.');
    i += 45 + length + view.getUint16(i + 30, true) + view.getUint16(i + 32, true);
  }
  if (!document) throw Error('Please choose a valid DOCX document.');
}

async function pdfText(data: ArrayBuffer) {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdf.getDocument({ data, useWorkerFetch: false, useWasm: false, disableFontFace: true });
  let text = '';
  try {
    const doc = await task.promise;
    if (doc.numPages > 10) throw Error('Please select a PDF of 10 pages or fewer.');
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('') + '\n';
      if (text.length > MAX_TEXT) break;
    }
  } finally {
    await task.destroy();
  }
  return text;
}

export async function parseVisitorFile(file: File) {
  if (!file.size || file.size > 4 * 1024 * 1024) throw Error('Choose a non-empty file up to 4 MB.');
  const data = await file.arrayBuffer();
  const signature = new TextDecoder().decode(data.slice(0, 5));
  let text: string;
  if (/\.pdf$/i.test(file.name) && signature === '%PDF-') {
    text = await pdfText(data);
  } else if (/\.docx$/i.test(file.name) && signature.startsWith('PK\x03\x04')) {
    checkWordArchive(data);
    const mammoth = await import('mammoth/mammoth.browser.min.js');
    text = (await mammoth.extractRawText({ arrayBuffer: data })).value;
  } else {
    throw Error('Select a PDF or DOCX with a matching file extension.');
  }
  text = text.trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n');
  if (text.length < 15) throw Error('No readable text. Use a text-based PDF or DOCX.');
  if (text.length > MAX_TEXT) throw Error('Please use a CV under 50,000 characters.');
  return { text, name: file.name };
}
