import { safeFilename } from './helpers.js';

export async function downloadDocx(profile, draft, tailored) {
  const { BorderStyle, Document, HeadingLevel, Packer, Paragraph, TabStopPosition, TabStopType, TextRun } =
    await import('docx');
  const personal = profile?.personal || {};
  const contentWidth = 11906 - 907 * 2;
  const heading = (text) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 75 },
      keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D2DDD6', space: 3 } },
      children: [
        new TextRun({ text: String(text || '').toUpperCase(), bold: true, font: 'Calibri', size: 20, color: '2F523E' }),
      ],
    });
  const body = (text, options = {}) =>
    new Paragraph({
      children: [new TextRun({ text: text || '', font: 'Calibri', size: 20, color: '374151', ...options })],
      spacing: { after: 80, line: 276 },
    });

  const children = [
    new Paragraph({
      children: [new TextRun({ text: personal.name || 'Your Name', bold: true, font: 'Calibri', size: 44, color: '1B2420' })],
      spacing: { after: 30 },
    }),
    ...(personal.role
      ? [
          new Paragraph({
            children: [new TextRun({ text: personal.role, bold: true, font: 'Calibri', size: 22, color: '2F523E' })],
            spacing: { after: 60 },
          }),
        ]
      : []),
    new Paragraph({
      children: [
        new TextRun({
          text: [personal.email, personal.phone, personal.location, personal.linkedin, personal.github, personal.portfolio]
            .filter(Boolean)
            .join('   |   '),
          font: 'Calibri',
          size: 18,
          color: '5B6470',
        }),
      ],
      spacing: { after: 160 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: '2F523E', space: 6 } },
    }),
  ];

  if (draft.options?.includeSummary !== false && tailored?.summary) {
    children.push(heading('Professional Summary'));
    children.push(body(tailored.summary));
  }
  const skills = tailored?.skills || profile?.skills || [];
  if (skills.length) {
    children.push(heading('Core Skills'));
    children.push(body(skills.join('   •   '), { color: '1F2937' }));
  }
  const experience = tailored?.experience || profile?.experience || [];
  if (experience.length) {
    children.push(heading('Experience'));
    experience.forEach((item) => {
      children.push(
        new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || contentWidth }],
          children: [
            new TextRun({ text: item.role || '', bold: true, font: 'Calibri', size: 21, color: '1B2420' }),
            ...(item.dates ? [new TextRun({ text: `\t${item.dates}`, font: 'Calibri', size: 18, color: '5B6470' })] : []),
          ],
          spacing: { before: 90, after: 20 },
          keepNext: true,
        }),
      );
      const org = [item.company, item.location].filter(Boolean).join(' · ');
      if (org) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: org, italics: true, font: 'Calibri', size: 19, color: '4B5563' })],
            spacing: { after: 45 },
            keepNext: true,
          }),
        );
      }
      (item.bullets || [])
        .filter((bullet) => bullet.trim())
        .forEach((bullet) =>
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 45, line: 270 },
              children: [new TextRun({ text: bullet, font: 'Calibri', size: 20, color: '374151' })],
            }),
          ),
        );
    });
  }
  const projects = (tailored?.projects || profile?.projects || []).filter((item) => item.name || item.description);
  if (projects.length) {
    children.push(heading('Selected Projects'));
    projects.forEach((item) => {
      const stack = item.stack || item.technologies || '';
      children.push(
        new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || contentWidth }],
          children: [
            new TextRun({ text: item.name || '', bold: true, font: 'Calibri', size: 20, color: '1B2420' }),
            ...(stack ? [new TextRun({ text: `\t${stack}`, italics: true, font: 'Calibri', size: 18, color: '5B6470' })] : []),
          ],
          spacing: { before: 60, after: 20 },
          keepNext: true,
        }),
      );
      if (item.description) children.push(body(item.description));
    });
  }
  if (profile?.education?.length) {
    children.push(heading('Education'));
    profile.education.forEach((item) => {
      const edDates = item.dates || item.year || '';
      children.push(
        new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX || contentWidth }],
          children: [
            new TextRun({ text: item.degree || '', bold: true, font: 'Calibri', size: 20, color: '1B2420' }),
            ...(edDates ? [new TextRun({ text: `\t${edDates}`, font: 'Calibri', size: 18, color: '5B6470' })] : []),
          ],
          spacing: { before: 50, after: 20 },
          keepNext: true,
        }),
      );
      if (item.school) children.push(body(item.school, { size: 19, color: '4B5563' }));
    });
  }
  if (profile?.certifications?.filter(Boolean).length) {
    children.push(heading('Certifications'));
    children.push(body(profile.certifications.filter(Boolean).join('   •   ')));
  }

  const doc = new Document({
    creator: 'AlignCV',
    title: `${personal.name || 'Resume'} — ${draft.title || 'Tailored resume'}`,
    description: 'ATS-friendly A4 resume generated by AlignCV.',
    styles: {
      default: { document: { run: { font: 'Calibri', size: 20, color: '374151' }, paragraph: { spacing: { after: 60, line: 270 } } } },
    },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 794, right: 907, bottom: 794, left: 907 } } },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${safeFilename(personal.name)}_${safeFilename(draft.title || 'tailored_resume')}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1200);
}
