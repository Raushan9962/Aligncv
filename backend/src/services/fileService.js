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

  const contact = ['email', 'phone', 'location', 'linkedin']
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
      children.push(
        new Paragraph({
          spacing: { before: 60, after: 20 },
          keepNext: Boolean(item.description),
          children: [new TextRun({ text: item.name || '', bold: true, font: 'Calibri', size: 20, color: '1B2420' })],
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
      children.push(
        new Paragraph({
          spacing: { before: 50, after: 20 },
          keepNext: Boolean(item.school),
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || CONTENT_WIDTH_TWIPS }],
          children: [
            new TextRun({ text: item.degree || '', bold: true, font: 'Calibri', size: 20, color: '1B2420' }),
            ...(item.dates
              ? [new TextRun({ text: `\t${item.dates}`, font: 'Calibri', size: 18, color: '5B6470' })]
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
