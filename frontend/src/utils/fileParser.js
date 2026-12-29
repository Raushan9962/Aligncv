export function detectResumeDetails(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phone = text.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.replace(/\s+/g, ' ').trim() || '';
  const linkedin = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/[\w\-/.]+/i)?.[0] || '';
  const github = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w\-]+/i)?.[0] || '';
  const urlMatches = text.match(/https?:\/\/[^\s|,;)>]+/gi) || [];
  const portfolio = urlMatches.find((u) => !/linkedin\.com|github\.com|mailto:|schemas\.|w3\.org/i.test(u)) || '';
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
  return { name, email, phone, linkedin, github, portfolio };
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
      const lines = [];
      let lastY = null;
      let currentLine = [];
      for (const item of content.items) {
        const str = item.str || '';
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
          if (currentLine.length) lines.push(currentLine.join(' ').trim());
          currentLine = [];
        }
        if (str.trim()) currentLine.push(str);
        if (y !== null) lastY = y;
      }
      if (currentLine.length) lines.push(currentLine.join(' ').trim());
      pages.push(lines.join('\n'));
    }
    return pages.join('\n').trim();
  }
  if (lower.endsWith('.txt')) return new TextDecoder().decode(buffer).trim();
  throw new Error('Please choose a DOCX, PDF, or TXT file.');
}
