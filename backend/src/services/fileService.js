import path from 'node:path';
import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TabStopPosition,
  TabStopType,
  TextRun,
} from 'docx';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { HttpError } from '../middleware/errorHandler.js';

export const MAX_TEXT_CHARS = 200_000;

// A4 dimensions in twips (210mm x 297mm): 11906 x 16838
// Margins: 14mm top/bottom (794 twips), 16mm left/right (907 twips) -> content width = 10092 twips
const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const MARGIN_TB_TWIPS = 794;
const MARGIN_LR_TWIPS = 907;
const CONTENT_WIDTH_TWIPS = A4_WIDTH_TWIPS - MARGIN_LR_TWIPS * 2;

export async function readResumeFile(filename, buffer) {
  const suffix = path.extname(filename || '').toLowerCase();
  try {
    if (suffix === '.docx') {
      const result = await mammoth.extractRawText({ buffer });
      return String(result.value || '').trim().slice(0, MAX_TEXT_CHARS);
    }
    if (suffix === '.pdf') {
      const doc = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        useWorkerFetch: false,
        isEvalSupported: false,
        verbosity: 0,
      }).promise;
      const pages = [];
      const limit = Math.min(doc.numPages, 30);
      for (let pageNo = 1; pageNo <= limit; pageNo += 1) {
        const page = await doc.getPage(pageNo);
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
      return pages.join('\n').trim().slice(0, MAX_TEXT_CHARS);
    }
    if (suffix === '.txt') {
      return buffer.toString('utf8').trim().slice(0, MAX_TEXT_CHARS);
    }
  } catch (error) {
    throw new HttpError(422, `Could not read ${suffix || 'this'} file: ${error.message}`);
  }
  throw new HttpError(415, 'Supported formats are DOCX, PDF, and TXT.');
}

export async function createDocx(record = {}) {
  const profile = record.profileSnapshot || {};
  const personal = profile.personal || {};
  const tailored = record.tailored || {};
  const options = record.options || {};

  const addHeading = (label) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 75 },
      keepNext: true,
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D2DDD6', space: 3 },
      },
      children: [
        new TextRun({
          text: String(label || '').toUpperCase(),
          bold: true,
          font: 'Calibri',
          size: 20,
          color: '2F523E',
        }),
      ],
    });

  const addBody = (text) =>
    new Paragraph({
      spacing: { after: 80, line: 276 },
      children: [
        new TextRun({
          text: text || '',
          font: 'Calibri',
          size: 20,
          color: '374151',
        }),
      ],
    });

  const contact = ['email', 'phone', 'location', 'linkedin', 'github', 'portfolio']
    .map((key) => personal[key])
    .filter(Boolean);

  const children = [
    new Paragraph({
      spacing: { after: 30 },
      children: [
        new TextRun({
          text: personal.name || 'Your Name',
          bold: true,
          font: 'Calibri',
          size: 44,
          color: '1B2420',
        }),
      ],
    }),
    ...(personal.role
      ? [
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: personal.role,
                bold: true,
                font: 'Calibri',
                size: 22,
                color: '2F523E',
              }),
            ],
          }),
        ]
      : []),
    new Paragraph({
      spacing: { after: 160 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: '2F523E', space: 6 },
      },
      children: [
        new TextRun({
          text: contact.join('   |   '),
          font: 'Calibri',
          size: 18,
          color: '5B6470',
        }),
      ],
    }),
  ];

  if (options.includeSummary !== false && tailored.summary) {
    children.push(addHeading('Professional Summary'));
    children.push(addBody(tailored.summary));
  }

  const skills = tailored.skills || profile.skills || [];
  if (skills.length) {
    children.push(addHeading('Core Skills'));
    children.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [
          new TextRun({
            text: skills.map((s) => String(s)).filter((s) => s.trim()).join('   •   '),
            font: 'Calibri',
            size: 20,
            color: '1F2937',
          }),
        ],
      }),
    );
  }

  const experience = tailored.experience || profile.experience || [];
  if (experience.length) {
    children.push(addHeading('Experience'));
    for (const item of experience) {
      children.push(
        new Paragraph({
          spacing: { before: 90, after: 20 },
          keepNext: true,
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || CONTENT_WIDTH_TWIPS }],
          children: [
            new TextRun({ text: item.role || '', bold: true, font: 'Calibri', size: 21, color: '1B2420' }),
            ...(item.dates
              ? [new TextRun({ text: `\t${item.dates}`, font: 'Calibri', size: 18, color: '5B6470' })]
              : []),
          ],
        }),
      );
      const organization = [item.company, item.location].filter(Boolean).join(' · ');
      if (organization) {
        children.push(
          new Paragraph({
            spacing: { after: 45 },
            keepNext: Boolean(item.bullets?.length),
            children: [
              new TextRun({ text: organization, italics: true, font: 'Calibri', size: 19, color: '4B5563' }),
            ],
          }),
        );
      }
      for (const bullet of item.bullets || []) {
        if (!String(bullet).trim()) continue;
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 45, line: 270 },
            children: [
              new TextRun({
                text: String(bullet),
                font: 'Calibri',
                size: 20,
                color: '374151',
              }),
            ],
          }),
        );
      }
    }
  }

  const projects = (tailored.projects || profile.projects || []).filter(
    (item) => item.name || item.description,
  );
  if (projects.length) {
    children.push(addHeading('Selected Projects'));
    for (const item of projects) {
      const stack = item.stack || item.technologies || '';
      children.push(
        new Paragraph({
          spacing: { before: 60, after: 20 },
          keepNext: Boolean(item.description),
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || CONTENT_WIDTH_TWIPS }],
          children: [
            new TextRun({ text: item.name || '', bold: true, font: 'Calibri', size: 20, color: '1B2420' }),
            ...(stack ? [new TextRun({ text: `\t${stack}`, italics: true, font: 'Calibri', size: 18, color: '5B6470' })] : []),
          ],
        }),
      );
      if (item.description) {
        children.push(addBody(item.description));
      }
    }
  }

  const education = profile.education || [];
  if (education.length) {
    children.push(addHeading('Education'));
    for (const item of education) {
      const edDates = item.dates || item.year || '';
      children.push(
        new Paragraph({
          spacing: { before: 50, after: 20 },
          keepNext: Boolean(item.school),
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || CONTENT_WIDTH_TWIPS }],
          children: [
            new TextRun({ text: item.degree || '', bold: true, font: 'Calibri', size: 20, color: '1B2420' }),
            ...(edDates
              ? [new TextRun({ text: `\t${edDates}`, font: 'Calibri', size: 18, color: '5B6470' })]
              : []),
          ],
        }),
      );
      if (item.school) {
        children.push(
          new Paragraph({
            spacing: { after: 60 },
            children: [new TextRun({ text: item.school, font: 'Calibri', size: 19, color: '4B5563' })],
          }),
        );
      }
    }
  }

  const certifications = (profile.certifications || []).map((c) => String(c)).filter((c) => c.trim());
  if (certifications.length) {
    children.push(addHeading('Certifications'));
    children.push(addBody(certifications.join('   •   ')));
  }

  const doc = new Document({
    creator: 'AlignCV',
    title: `${personal.name || 'Resume'} — ${record.title || 'Tailored Resume'}`,
    description: 'ATS-friendly A4 resume generated by AlignCV.',
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 20, color: '374151' },
          paragraph: { spacing: { after: 60, line: 270 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS },
            margin: {
              top: MARGIN_TB_TWIPS,
              bottom: MARGIN_TB_TWIPS,
              left: MARGIN_LR_TWIPS,
              right: MARGIN_LR_TWIPS,
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

function pdfEscape(str = '') {
  return String(str || '')
    .replace(/[^\x20-\x7e]/g, (ch) => {
      if (ch === '•' || ch === '·') return '-';
      if (ch === '—' || ch === '–') return '-';
      if (ch === '’' || ch === '‘') return "'";
      if (ch === '“' || ch === '”') return '"';
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapPdfLine(text = '', maxChars = 90) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line ? `${line} ${w}` : w).length > maxChars && line) {
      lines.push(line);
      line = w;
    } else {
      line = line ? `${line} ${w}` : w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function createPdf(record = {}) {
  const profile = record.profileSnapshot || {};
  const personal = profile.personal || {};
  const tailored = record.tailored || {};
  const options = record.options || {};

  // Build logical drawing ops for A4 (595 x 842 pt) with executive accent & section rules
  const pagesOps = [[]];
  let y = 796;
  const left = 46;
  const right = 549;

  const ensureSpace = (needed = 16) => {
    if (y - needed < 46) {
      pagesOps.push([]);
      y = 796;
    }
  };

  const drawRule = (yPos, rgb = '0.824 0.867 0.839', width = 0.7) => {
    const ops = pagesOps[pagesOps.length - 1];
    ops.push(`q ${rgb} RG ${width} w ${left} ${yPos.toFixed(1)} m ${right} ${yPos.toFixed(1)} l S Q`);
  };

  const drawLine = (text, { font = 'F1', size = 10, gap = 14, indent = 0, rgb = '0.216 0.255 0.318' } = {}) => {
    ensureSpace(gap);
    const ops = pagesOps[pagesOps.length - 1];
    ops.push(`BT ${rgb} rg /${font} ${size} Tf ${left + indent} ${y.toFixed(1)} Td (${pdfEscape(text)}) Tj ET`);
    y -= gap;
  };

  const drawRightText = (text, yPos, { font = 'F1', size = 9, rgb = '0.357 0.392 0.439' } = {}) => {
    const estWidth = String(text || '').length * size * 0.48;
    const xPos = Math.max(left + 260, right - estWidth);
    const ops = pagesOps[pagesOps.length - 1];
    ops.push(`BT ${rgb} rg /${font} ${size} Tf ${xPos.toFixed(1)} ${yPos.toFixed(1)} Td (${pdfEscape(text)}) Tj ET`);
  };

  const drawHeading = (title) => {
    y -= 6;
    ensureSpace(26);
    drawLine(String(title || '').toUpperCase(), {
      font: 'F2',
      size: 10.2,
      gap: 5,
      rgb: '0.184 0.322 0.243',
    });
    drawRule(y - 1, '0.824 0.867 0.839', 0.65);
    y -= 11;
  };

  drawLine(personal.name || 'Candidate', { font: 'F2', size: 20, gap: 20, rgb: '0.106 0.141 0.125' });
  if (personal.role) drawLine(personal.role, { font: 'F2', size: 11, gap: 15, rgb: '0.184 0.322 0.243' });
  const contact = ['email', 'phone', 'location', 'linkedin', 'github', 'portfolio']
    .map((k) => personal[k])
    .filter(Boolean)
    .join('  |  ');
  if (contact) {
    for (const cLine of wrapPdfLine(contact, 92)) {
      drawLine(cLine, { font: 'F1', size: 8.8, gap: 12, rgb: '0.357 0.392 0.439' });
    }
  }
  drawRule(y + 4, '0.184 0.322 0.243', 1.25);
  y -= 8;

  if (options.includeSummary !== false && tailored.summary) {
    drawHeading('Professional Summary');
    for (const l of wrapPdfLine(tailored.summary, 90)) {
      drawLine(l, { font: 'F1', size: 10, gap: 13.5 });
    }
  }

  const skills = tailored.skills || profile.skills || [];
  if (skills.length) {
    drawHeading('Core Skills');
    for (const l of wrapPdfLine(skills.join('  -  '), 90)) {
      drawLine(l, { font: 'F1', size: 10, gap: 13.5, rgb: '0.122 0.161 0.216' });
    }
  }

  const experience = tailored.experience || profile.experience || [];
  if (experience.length) {
    drawHeading('Experience');
    for (const item of experience) {
      ensureSpace(26);
      const roleY = y;
      drawLine(item.role || '', { font: 'F2', size: 10.5, gap: 13.5, rgb: '0.106 0.141 0.125' });
      if (item.dates) drawRightText(item.dates, roleY, { font: 'F1', size: 9, rgb: '0.357 0.392 0.439' });
      const org = [item.company, item.location].filter(Boolean).join(' · ');
      if (org) drawLine(org, { font: 'F1', size: 9.5, gap: 13, rgb: '0.294 0.333 0.388' });
      for (const bullet of item.bullets || []) {
        if (!String(bullet).trim()) continue;
        const wrapped = wrapPdfLine(`- ${bullet}`, 86);
        wrapped.forEach((wl, idx) => drawLine(wl, { font: 'F1', size: 9.8, gap: 13, indent: idx === 0 ? 8 : 16 }));
      }
      y -= 4;
    }
  }

  const projects = (tailored.projects || profile.projects || []).filter((p) => p.name || p.description);
  if (projects.length) {
    drawHeading('Selected Projects');
    for (const p of projects) {
      const pStack = p.stack || p.technologies || '';
      if (p.name) {
        const pY = y;
        drawLine(p.name, { font: 'F2', size: 10, gap: 13, rgb: '0.106 0.141 0.125' });
        if (pStack) drawRightText(pStack, pY, { font: 'F1', size: 8.8, rgb: '0.357 0.392 0.439' });
      }
      if (p.description) {
        for (const l of wrapPdfLine(p.description, 88)) {
          drawLine(l, { font: 'F1', size: 9.8, gap: 13, indent: 6 });
        }
      }
      y -= 2;
    }
  }

  const education = profile.education || [];
  if (education.length) {
    drawHeading('Education');
    for (const ed of education) {
      const edY = y;
      const edDates = ed.dates || ed.year || '';
      drawLine(ed.degree || ed.school || '', { font: 'F2', size: 10, gap: 13, rgb: '0.106 0.141 0.125' });
      if (edDates) drawRightText(edDates, edY, { font: 'F1', size: 9, rgb: '0.357 0.392 0.439' });
      if (ed.degree && ed.school) drawLine(ed.school, { font: 'F1', size: 9.5, gap: 13, rgb: '0.294 0.333 0.388' });
    }
  }

  const certs = (profile.certifications || []).map(String).filter((s) => s.trim());
  if (certs.length) {
    drawHeading('Certifications');
    for (const l of wrapPdfLine(certs.join('  -  '), 90)) {
      drawLine(l, { font: 'F1', size: 10, gap: 13 });
    }
  }

  // Assemble valid PDF 1.4 objects
  const pageCount = pagesOps.length;
  // Obj 1 = Catalog, Obj 2 = Pages, Obj 3 = Font F1 (Helvetica), Obj 4 = Font F2 (Helvetica-Bold)
  // Then for each page i: Page obj (5 + 2*i), Content stream obj (6 + 2*i)
  const pageObjIds = pagesOps.map((_, i) => 5 + i * 2);
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    `2 0 obj << /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >> endobj\n`,
    '3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n',
  ];

  pagesOps.forEach((ops, i) => {
    const pageId = 5 + i * 2;
    const contentId = pageId + 1;
    const stream = ops.join('\n');
    objects.push(
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >> endobj\n`,
    );
    objects.push(`${contentId} 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`);
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}
