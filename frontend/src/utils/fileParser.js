export function detectResumeDetails(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phone = text.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.replace(/\s+/g, ' ').trim() || '';
  const linkedin = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[\w\-/.]+/i)?.[0] || '';
  const excluded = /^(resume|curriculum vitae|cv|profile|contact|professional summary)$/i;
  const name =
    lines.find(
      (line) =>
        !line.includes('@') &&
        !/\d{5,}/.test(line) &&
        line.split(/\s+/).length <= 4 &&
        !excluded.test(line) &&
        line.length < 48,
    ) || '';
  return { name, email, phone, linkedin };
}

export async function extractFileText(file) {
  const buffer = await file.arrayBuffer();
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return result.value?.trim() || '';
  }
  if (lower.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
    const pages = [];
    const pagesToRead = Math.min(pdf.numPages, 30);
    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str || '').join(' '));
    }
    return pages.join('\n').trim();
  }
  if (lower.endsWith('.txt')) return new TextDecoder().decode(buffer).trim();
  throw new Error('Please choose a DOCX, PDF, or TXT file.');
}
