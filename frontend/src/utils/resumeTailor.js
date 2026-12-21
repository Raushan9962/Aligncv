import { KEYWORD_BANK } from '../constants/keywordBank.js';
import { cleanText, clone, containsAlias, normalize } from './helpers.js';

export function analyzeJobDescription(text, profile) {
  const jobKeywords = KEYWORD_BANK.filter((item) =>
    item.aliases.some((alias) => containsAlias(text, alias)),
  );
  const seen = new Set(jobKeywords.map((item) => normalize(item.label)));
  (profile?.skills || []).forEach((skill) => {
    const label = cleanText(skill);
    const norm = normalize(label);
    if (norm && norm.length >= 2 && !seen.has(norm) && containsAlias(text, label)) {
      jobKeywords.push({ label, aliases: [label.toLowerCase()] });
      seen.add(norm);
    }
  });
  const sourceText = [
    profile?.personal?.role,
    profile?.summary,
    ...(profile?.skills || []),
    ...(profile?.experience || []).flatMap((item) => [item.role, item.company, ...(item.bullets || [])]),
    ...(profile?.projects || []).flatMap((item) => [item.name, item.description]),
  ].join(' ');
  const matched = jobKeywords.filter((item) => item.aliases.some((alias) => containsAlias(sourceText, alias)));
  const missing = jobKeywords.filter((item) => !matched.includes(item));
  return {
    keywords: jobKeywords,
    matched,
    missing,
    score: jobKeywords.length ? Math.round((matched.length / jobKeywords.length) * 100) : 0,
  };
}

export function relevanceCount(text, keywordItems) {
  const source = normalize(text);
  return keywordItems.reduce(
    (count, item) => count + (item.aliases.some((alias) => (` ${source} `).includes(` ${normalize(alias)} `)) ? 1 : 0),
    0,
  );
}

export function buildTailoredContent(profile, draft) {
  const analysis = draft.analysis || analyzeJobDescription(draft.jdText, profile);
  const onlyMatched = draft.options?.onlyMatchedSkills ?? true;
  const matched = analysis.matched || [];
  const matchesSkill = (skill, kw) =>
    normalize(skill) === normalize(kw.label) || kw.aliases.some((alias) => containsAlias(skill, alias));

  const orderedSkills = [...(profile.skills || [])].sort((a, b) => {
    const aIndex = matched.findIndex((item) => matchesSkill(a, item));
    const bIndex = matched.findIndex((item) => matchesSkill(b, item));
    const ai = aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex;
    const bi = bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex;
    return ai - bi;
  });

  const matchedSkills = orderedSkills.filter((skill) => matched.some((kw) => matchesSkill(skill, kw)));
  const seenSkill = new Set(matchedSkills.map((s) => normalize(s)));
  matched.forEach((kw) => {
    if (!seenSkill.has(normalize(kw.label))) {
      matchedSkills.push(kw.label);
      seenSkill.add(normalize(kw.label));
    }
  });

  const finalSkills = onlyMatched && matchedSkills.length ? matchedSkills : orderedSkills;
  let experience = [...(profile.experience || [])].map((item, index) => {
    const sortedBullets = [...(item.bullets || [])].sort(
      (a, b) => relevanceCount(b, matched) - relevanceCount(a, matched),
    );
    const matchingBullets = sortedBullets.filter((b) => relevanceCount(b, matched) > 0);
    return {
      ...clone(item),
      _index: index,
      _rank: relevanceCount(`${item.role} ${item.company} ${(item.bullets || []).join(' ')}`, matched),
      bullets: onlyMatched && matchingBullets.length ? matchingBullets : sortedBullets,
    };
  });
  const relevantRoles = experience.filter((item) => item._rank > 0);
  if (onlyMatched && relevantRoles.length) experience = relevantRoles;
  experience = experience
    .sort((a, b) => b._rank - a._rank || a._index - b._index)
    .map(({ _index, _rank, ...item }) => item);

  let projects = [...(profile.projects || [])].map((item, index) => ({
    ...clone(item),
    _index: index,
    _rank: relevanceCount(`${item.name} ${item.description}`, matched),
  }));
  const relevantProjects = projects.filter((item) => item._rank > 0);
  if (onlyMatched && relevantProjects.length) projects = relevantProjects;
  projects = projects
    .sort((a, b) => b._rank - a._rank || a._index - b._index)
    .map(({ _index, _rank, ...item }) => item);

  const baseSummary = cleanText(profile.summary);
  const role = cleanText(draft.title) || cleanText(profile.personal?.role) || 'the target role';
  const relevant = matched.slice(0, 5).map((item) => item.label);
  const focusedLine = relevant.length
    ? `Targeting ${role}, with verified strengths in ${relevant.join(', ')}.`
    : `Targeting ${role} with a focus on the experience and skills listed below.`;
  const summary = baseSummary ? `${baseSummary} ${focusedLine}` : focusedLine;
  return { summary, skills: finalSkills, experience, projects };
}

export function profileCompleteness(profile) {
  const checks = [
    !!profile.personal?.name,
    !!profile.personal?.role,
    !!profile.personal?.email,
    !!profile.personal?.location,
    !!profile.summary,
    profile.experience?.length > 0,
    profile.education?.length > 0,
    profile.skills?.length >= 4,
    profile.projects?.length > 0,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export function inferJobTitle(jdText, currentTitle, fallbackRole = '') {
  if (cleanText(currentTitle)) return cleanText(currentTitle);
  const firstLine = cleanText((jdText || '').split(/\r?\n/).find((line) => cleanText(line).length >= 3) || '');
  const cleaned = firstLine.split(/\s[—–|-]\s/)[0]?.trim();
  if (cleaned && cleaned.length <= 70) return cleaned;
  return cleanText(fallbackRole) || 'Tailored resume';
}

export function extractJdContactEmail(jdText = '') {
  const matches = String(jdText || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  const ignored = ['linkedin.com', 'naukri.com', 'indeed.com', 'indeedemail.com', 'foundit.in', 'example.com'];
  return (
    matches.find((email) => {
      const lower = email.toLowerCase();
      const domain = lower.split('@')[1] || '';
      return !/^(no-?reply|donotreply|support)@/i.test(lower) && !ignored.some((d) => domain === d || domain.endsWith(`.${d}`));
    }) || ''
  );
}

export function buildLocalEmailDraft({ profile = {}, tailored = {}, analysis = null, title = '', company = '', jdText = '', recipientEmail = '', jobUrl = '' }) {
  const personal = profile.personal || {};
  const to = cleanText(recipientEmail) || extractJdContactEmail(jdText);
  const role = cleanText(title) || cleanText(personal.role) || 'this role';
  const companyName = cleanText(company);
  const matchedLabels = (analysis?.matched || []).map((item) => item.label || item).filter(Boolean);
  const skills = matchedLabels.length ? matchedLabels.slice(0, 6) : (tailored?.skills || profile.skills || []).slice(0, 6);
  const topRole = (tailored?.experience || profile.experience || []).find((exp) => exp.role || exp.company);
  const topBullets = (topRole?.bullets || []).filter((b) => cleanText(b)).slice(0, 2);

  const subject = `Application for ${role}${companyName ? ` — ${companyName}` : ''}${personal.name ? ` | ${personal.name}` : ''}`;
  const lines = [
    companyName ? `Dear ${companyName} Hiring Team,` : 'Dear Hiring Team,',
    '',
    `I am writing to apply for the ${role}${companyName ? ` position at ${companyName}` : ' position'}${jobUrl ? ` (${jobUrl})` : ''}.`,
    '',
    'Key highlights from my resume matching your requirements:',
    ...(skills.length ? [`• Core matching skills: ${skills.join(', ')}`] : []),
    ...topBullets.map((b) => `• ${b}`),
    '',
    'I have attached my tailored A4 resume for your review and would welcome the chance to discuss how I can contribute.',
    '',
    'Best regards,',
    personal.name || 'Candidate',
    ...[personal.role, [personal.phone, personal.email].filter(Boolean).join(' | '), personal.linkedin].filter(Boolean),
  ];

  return { to, subject, body: lines.join('\n') };
}
