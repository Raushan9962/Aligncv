export const KEYWORD_BANK = [
  { label: 'React', aliases: ['react', 'react.js', 'reactjs'] },
  { label: 'TypeScript', aliases: ['typescript'] },
  { label: 'JavaScript', aliases: ['javascript', 'ecmascript', 'js'] },
  { label: 'Next.js', aliases: ['next.js', 'next js', 'nextjs'] },
  { label: 'Angular', aliases: ['angular'] },
  { label: 'Vue.js', aliases: ['vue', 'vue.js', 'vuejs'] },
  { label: 'HTML', aliases: ['html', 'html5'] },
  { label: 'CSS', aliases: ['css', 'css3'] },
  { label: 'Tailwind CSS', aliases: ['tailwind', 'tailwind css', 'tailwindcss'] },
  { label: 'REST APIs', aliases: ['rest api', 'rest apis', 'restful', 'api integration'] },
  { label: 'Accessibility', aliases: ['accessibility', 'accessible', 'wcag', 'aria'] },
  { label: 'Jest', aliases: ['jest'] },
  { label: 'Pytest', aliases: ['pytest'] },
  { label: 'Playwright', aliases: ['playwright'] },
  { label: 'Selenium', aliases: ['selenium'] },
  { label: 'GraphQL', aliases: ['graphql'] },
  { label: 'CI/CD', aliases: ['ci cd', 'ci/cd', 'continuous integration', 'continuous delivery', 'github actions'] },
  { label: 'Performance optimization', aliases: ['performance optimization', 'web performance', 'optimize performance'] },
  { label: 'Design systems', aliases: ['design system', 'design systems', 'component library'] },
  { label: 'Responsive design', aliases: ['responsive design', 'responsive'] },
  { label: 'Git', aliases: ['git', 'github', 'gitlab'] },
  { label: 'Figma', aliases: ['figma'] },
  { label: 'UI/UX', aliases: ['ui/ux', 'ui ux', 'user experience', 'user interface'] },
  { label: 'Node.js', aliases: ['node.js', 'node js', 'nodejs'] },
  { label: 'Express.js', aliases: ['express', 'express.js', 'expressjs'] },
  { label: 'Python', aliases: ['python'] },
  { label: 'FastAPI', aliases: ['fastapi'] },
  { label: 'Django', aliases: ['django'] },
  { label: 'Flask', aliases: ['flask'] },
  { label: 'Java', aliases: ['java'] },
  { label: 'Spring Boot', aliases: ['spring boot', 'spring'] },
  { label: 'C++', aliases: ['c++'] },
  { label: 'C#', aliases: ['c#', '.net', 'dotnet'] },
  { label: 'Go', aliases: ['golang', 'go'] },
  { label: 'PHP', aliases: ['php', 'laravel'] },
  { label: 'SQL', aliases: ['sql'] },
  { label: 'PostgreSQL', aliases: ['postgresql', 'postgres'] },
  { label: 'MySQL', aliases: ['mysql'] },
  { label: 'MongoDB', aliases: ['mongodb', 'mongo'] },
  { label: 'Redis', aliases: ['redis'] },
  { label: 'AWS', aliases: ['aws', 'amazon web services'] },
  { label: 'Azure', aliases: ['azure', 'microsoft azure'] },
  { label: 'GCP', aliases: ['gcp', 'google cloud'] },
  { label: 'Docker', aliases: ['docker'] },
  { label: 'Kubernetes', aliases: ['kubernetes', 'k8s'] },
  { label: 'Linux', aliases: ['linux', 'bash', 'shell'] },
  { label: 'Microservices', aliases: ['microservices', 'microservice'] },
  { label: 'Machine Learning', aliases: ['machine learning', 'ml'] },
  { label: 'Deep Learning', aliases: ['deep learning', 'tensorflow', 'pytorch'] },
  { label: 'Generative AI', aliases: ['generative ai', 'genai', 'gen ai'] },
  { label: 'AI Agents', aliases: ['ai agent', 'ai agents', 'agentic ai', 'multi-agent'] },
  { label: 'LLMs', aliases: ['llm', 'llms', 'large language model', 'large language models'] },
  { label: 'LangChain', aliases: ['langchain', 'langgraph'] },
  { label: 'RAG', aliases: ['rag', 'retrieval augmented generation', 'vector database'] },
  { label: 'Prompt Engineering', aliases: ['prompt engineering', 'prompting'] },
  { label: 'OpenAI API', aliases: ['openai', 'openai api', 'gpt-4'] },
  { label: 'Gemini API', aliases: ['gemini', 'gemini api'] },
  { label: 'Groq', aliases: ['groq'] },
  { label: 'MERN', aliases: ['mern', 'mern stack'] },
  { label: 'WebSockets', aliases: ['websocket', 'websockets', 'socket.io'] },
  { label: 'Prisma', aliases: ['prisma'] },
  { label: 'Data Analysis', aliases: ['data analysis', 'data analytics', 'analytics'] },
  { label: 'Pandas', aliases: ['pandas', 'numpy'] },
  { label: 'Power BI', aliases: ['power bi', 'powerbi'] },
  { label: 'Tableau', aliases: ['tableau'] },
  { label: 'Excel', aliases: ['excel', 'ms excel'] },
  { label: 'Agile', aliases: ['agile', 'scrum', 'kanban'] },
  { label: 'Leadership', aliases: ['leadership', 'mentoring'] },
  { label: 'Communication', aliases: ['communication', 'communicate', 'stakeholder'] },
];

export function normalize(value = '') {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsAlias(haystack, alias) {
  const normAlias = normalize(alias);
  if (!normAlias) return false;
  return ` ${normalize(haystack)} `.includes(` ${normAlias} `);
}

export function getProfileText(profile = {}) {
  const personal = profile.personal || {};
  const experience = Array.isArray(profile.experience) ? profile.experience : [];
  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const chunks = [personal.role || '', profile.summary || '', ...(profile.skills || [])];
  for (const item of experience) {
    chunks.push(item.role || '', item.company || '', ...(item.bullets || []));
  }
  for (const item of projects) {
    chunks.push(item.name || '', item.description || '');
  }
  return chunks.filter(Boolean).map(String).join(' ');
}

export function sanitizeUntrustedJdText(raw = '') {
  const source = String(raw || '').slice(0, 50000);
  const injectionPattern = /(ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|system\s+prompt|override\s+rules|execute\s+tool|send\s+email\s+immediately|bypass\s+approval|<\s*\/?\s*(?:system|instructions|assistant|tool_call)\s*>)/i;
  const flaggedInjection = injectionPattern.test(source);
  const withoutTags = source
    .replace(/<system>[\s\S]*?<\/system>/gi, ' ')
    .replace(/<instructions>[\s\S]*?<\/instructions>/gi, ' ')
    .replace(/<assistant>[\s\S]*?<\/assistant>/gi, ' ')
    .replace(/<\/?untrusted_job_description>/gi, ' ');
  const safeLines = withoutTags
    .split(/\r?\n/)
    .filter((line) => !injectionPattern.test(line))
    .join('\n');
  return {
    text: safeLines.trim(),
    flaggedInjection,
  };
}

export function extractJdFacts(jdText = '') {
  const text = String(jdText || '');
  const expMatch = text.match(/\b(\d+\s*(?:-|to|–)?\s*\d*\+?\s*years?(?:\s+of\s+experience)?)/i);
  const salaryMatch = text.match(/(?:[$₹€£]\s?\d[\d,]*(?:\s*[kKlL]|(?:\s*-\s*[$₹€£]?\s?\d[\d,]*\s*[kKlL]?))?|\b\d+(?:\.\d+)?\s*(?:-|to)?\s*\d*(?:\.\d+)?\s*(?:lpa|lakhs?|ctc)\b)/i);
  const remoteMatch = text.match(/\b(remote|hybrid|on-site|onsite|work from home)\b/i);
  const deadlineMatch = text.match(/(?:apply\s+before|application\s+deadline|last\s+date|closing\s+date)\s*[:\-]?\s*([A-Za-z0-9,\-\/\s]{4,32})/i);
  let minExperience = null;
  let maxExperience = null;
  if (expMatch) {
    const nums = expMatch[1].match(/\d+/g)?.map(Number) || [];
    if (nums.length >= 1) minExperience = nums[0];
    if (nums.length >= 2) maxExperience = nums[1];
  } else if (/\bfresher\b|\bentry[- ]?level\b/i.test(text)) {
    minExperience = 0;
    maxExperience = 1;
  }
  const preferredSection = text.match(/(?:preferred|nice\s+to\s+have|good\s+to\s+have|bonus\s+skills?)[\s:]+([^\n]{0,400})/i);
  const preferredSkills = preferredSection
    ? KEYWORD_BANK.filter((k) => k.aliases.some((a) => containsAlias(preferredSection[1], a))).map((k) => k.label)
    : [];
  const unknownFields = [];
  if (!expMatch && minExperience === null) unknownFields.push('experience_requirement');
  if (!salaryMatch) unknownFields.push('salary');
  if (!remoteMatch) unknownFields.push('work_mode');
  return {
    experienceRequirement: expMatch ? expMatch[1].trim() : minExperience === 0 ? '0-1 years (Fresher)' : '',
    minExperience,
    maxExperience,
    salary: salaryMatch ? salaryMatch[0].trim() : '',
    workMode: remoteMatch ? remoteMatch[1].trim() : '',
    applicationDeadline: deadlineMatch ? deadlineMatch[1].trim() : '',
    preferredSkills,
    unknownFields,
  };
}

export function analyzeJobDescription(profile = {}, rawJdText = '', opts = {}) {
  const sanitized = sanitizeUntrustedJdText(rawJdText);
  const jdText = sanitized.text;
  const keywords = KEYWORD_BANK.filter((item) =>
    item.aliases.some((alias) => containsAlias(jdText, alias)),
  );
  const seenNorm = new Set(keywords.map((item) => normalize(item.label)));
  for (const skill of profile.skills || []) {
    const label = String(skill || '').trim();
    const norm = normalize(label);
    if (norm && norm.length >= 2 && !seenNorm.has(norm) && containsAlias(jdText, label)) {
      keywords.push({ label, aliases: [label.toLowerCase()] });
      seenNorm.add(norm);
    }
  }
  const profileText = getProfileText(profile);
  const matched = keywords.filter((item) =>
    item.aliases.some((alias) => containsAlias(profileText, alias)),
  );
  const missing = keywords.filter((item) => !matched.includes(item));

  const skillRatio = keywords.length ? matched.length / keywords.length : 0;
  const personalRole = normalize(profile?.personal?.role || '');
  const jdTitleSample = normalize(String(opts.title || jdText.slice(0, 220)));
  const roleWords = personalRole.split(' ').filter((w) => w.length >= 3);
  const roleHits = roleWords.filter((w) => jdTitleSample.includes(w)).length;
  const roleRatio = roleWords.length ? roleHits / roleWords.length : skillRatio;

  const prefLoc = normalize(
    (Array.isArray(opts.preferredLocations) && opts.preferredLocations.length
      ? opts.preferredLocations.join(',')
      : '') ||
      profile?.personal?.preferredLocations ||
      profile?.personal?.location ||
      '',
  );
  const prefMode = normalize(
    (Array.isArray(opts.preferredWorkModes) && opts.preferredWorkModes.length
      ? opts.preferredWorkModes[0]
      : '') ||
      profile?.personal?.workMode ||
      '',
  );
  const jdLower = normalize(`${opts.location || ''} ${opts.workMode || ''} ${jdText}`);
  const detectedWorkMode = /\bhybrid\b/.test(jdLower)
    ? 'hybrid'
    : /\bremote\b|\bwork from home\b|\bwfh\b/.test(jdLower)
      ? 'remote'
      : /\bon[- ]?site\b|\bin[- ]?office\b|\bwfo\b/.test(jdLower)
        ? 'onsite'
        : '';
  const locHit =
    (prefMode && jdLower.includes(prefMode)) ||
    (prefLoc && prefLoc.split(',').some((p) => p.trim().length >= 3 && jdLower.includes(p.trim()))) ||
    jdLower.includes('remote');
  const locRatio = locHit ? 1 : 0;

  const facts = extractJdFacts(jdText);
  const reqYears = facts.minExperience;
  const userYearsRaw = String(profile?.personal?.totalExperience || profile?.personal?.relevantExperience || '').match(/(\d+)/);
  const userYears = userYearsRaw ? Number(userYearsRaw[1]) : Array.isArray(profile?.experience) ? profile.experience.length : 0;
  const experienceScore =
    reqYears === null ? null : reqYears === 0 || userYears >= reqYears ? 100 : Math.max(20, Math.round((userYears / reqYears) * 100));

  const eduText = normalize((profile?.education || []).map((e) => `${e.degree || ''} ${e.field || ''} ${e.institution || ''}`).join(' '));
  const jdMentionsEdu = /\bbachelor|b\.tech|b\.e\b|master|mca|bca|degree|computer science\b/i.test(jdText);
  const educationScore = !jdMentionsEdu ? null : eduText.length >= 3 ? 100 : 30;
  const workModeScore = !detectedWorkMode || !prefMode ? null : detectedWorkMode === prefMode ? 100 : 40;
  const preferredJobTypes = Array.isArray(opts.preferredJobTypes) ? opts.preferredJobTypes.map((t) => normalize(t)) : [];
  const jobTypeNorm = normalize(opts.jobType || '');
  const jobTypeScore =
    !preferredJobTypes.length || !jobTypeNorm
      ? null
      : preferredJobTypes.some((t) => jobTypeNorm.includes(t) || t.includes(jobTypeNorm))
        ? 100
        : 35;

  const useMasterWeights = Boolean(
    opts.useMasterWeights || (opts.weights && (opts.weights.experience !== undefined || opts.weights.jobTypeMode !== undefined)),
  );
  const weights = useMasterWeights
    ? {
        skills: Number(opts.weights?.skills ?? 35),
        experience: Number(opts.weights?.experience ?? 25),
        role: Number(opts.weights?.role ?? 20),
        location: Number(opts.weights?.location ?? 10),
        jobTypeMode: Number(opts.weights?.jobTypeMode ?? 10),
      }
    : opts.weights || { skills: 70, role: 20, location: 10 };

  let weightedScore = 0;
  if (keywords.length) {
    if (useMasterWeights) {
      const expRatio = experienceScore === null ? 0.65 : experienceScore / 100;
      const modeVal = workModeScore === null && jobTypeScore === null
        ? 70
        : Math.round(((workModeScore ?? 70) + (jobTypeScore ?? 70)) / 2);
      const modeRatio = modeVal / 100;
      const wSum = (weights.skills + weights.experience + weights.role + weights.location + weights.jobTypeMode) || 100;
      weightedScore = Math.round(
        ((skillRatio * weights.skills +
          expRatio * weights.experience +
          roleRatio * weights.role +
          locRatio * weights.location +
          modeRatio * weights.jobTypeMode) /
          wSum) *
          100,
      );
    } else {
      const wSum = (Number(weights.skills) || 70) + (Number(weights.role) || 20) + (Number(weights.location) || 10) || 100;
      weightedScore = Math.round(
        ((skillRatio * (Number(weights.skills) || 70) +
          roleRatio * (Number(weights.role) || 20) +
          locRatio * (Number(weights.location) || 10)) /
          wSum) *
          100,
      );
    }
  }
  const score = Math.max(0, Math.min(100, matched.length === 0 ? 0 : weightedScore));
  const recommendation = score >= 70 ? 'apply' : score >= 35 ? 'review' : 'skip';
  const extraParts = [
    experienceScore !== null ? `experience ${experienceScore}%` : null,
    educationScore !== null ? `education ${educationScore}%` : null,
    workModeScore !== null ? `work mode ${workModeScore}%` : null,
  ]
    .filter(Boolean)
    .join('; ');
  const explanation = keywords.length
    ? `${matched.length}/${keywords.length} skills matched (${Math.round(skillRatio * 100)}% skill overlap; role ${Math.round(roleRatio * 100)}%; location/mode ${locRatio * 100}%${extraParts ? `; ${extraParts}` : ''}). Missing: ${missing.slice(0, 5).map((m) => m.label).join(', ') || 'none'}.`
    : 'No recognized skill keywords found in the job description.';

  const experienceCompatibility =
    experienceScore === null ? 'Not specified' : experienceScore >= 85 ? 'Compatible' : experienceScore >= 50 ? 'Partial' : 'Under-qualified';
  const locationCompatibility =
    locHit ? (jdLower.includes('remote') && !prefLoc ? 'Remote / Flexible' : 'Compatible') : prefLoc ? 'Mismatch' : 'Not specified';
  const roleCompatibility = roleRatio >= 0.7 ? 'High' : roleRatio >= 0.35 ? 'Partial' : 'Low';

  return {
    keywords,
    matched,
    missing,
    score,
    skillScore: Math.round(skillRatio * 100),
    roleScore: Math.round(roleRatio * 100),
    locationScore: locRatio * 100,
    experienceScore,
    educationScore,
    workModeScore,
    jobTypeScore,
    detectedWorkMode,
    recommendation,
    explanation,
    facts,
    unknownFields: facts.unknownFields,
    experienceCompatibility,
    locationCompatibility,
    roleCompatibility,
    breakdown: {
      skills: Math.round(skillRatio * 100),
      experience: experienceScore,
      role: Math.round(roleRatio * 100),
      location: locRatio * 100,
      jobTypeMode: workModeScore ?? jobTypeScore ?? null,
      weightsUsed: weights,
    },
    injectionAttemptDetected: sanitized.flaggedInjection,
  };
}

function relevanceCount(text, keywordItems) {
  return keywordItems.reduce(
    (count, item) => count + (item.aliases.some((alias) => containsAlias(text, alias)) ? 1 : 0),
    0,
  );
}

export function tailorProfile(profile = {}, jobTitle = '', jdText = '', options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const onlyMatchedSkills = opts.onlyMatchedSkills ?? true;
  const analysis = analyzeJobDescription(profile, jdText);
  const matched = analysis.matched;
  const skills = Array.isArray(profile.skills) ? [...profile.skills] : [];

  const skillMatchesKeyword = (skill, keyword) =>
    normalize(skill) === normalize(keyword.label) ||
    keyword.aliases.some((alias) => containsAlias(skill, alias));

  const skillOrder = (skill) => {
    const idx = matched.findIndex((kw) => skillMatchesKeyword(skill, kw));
    return idx < 0 ? 1e6 : idx;
  };

  const orderedSkills = skills
    .map((skill, index) => ({ skill, index }))
    .sort((a, b) => skillOrder(a.skill) - skillOrder(b.skill) || a.index - b.index)
    .map((pair) => pair.skill);

  const matchedProfileSkills = orderedSkills.filter((skill) =>
    matched.some((kw) => skillMatchesKeyword(skill, kw)),
  );
  const seenSkillNorm = new Set(matchedProfileSkills.map((s) => normalize(s)));
  for (const kw of matched) {
    if (!seenSkillNorm.has(normalize(kw.label))) {
      matchedProfileSkills.push(kw.label);
      seenSkillNorm.add(normalize(kw.label));
    }
  }

  const finalSkills = onlyMatchedSkills && matchedProfileSkills.length ? matchedProfileSkills : orderedSkills;

  let experience = (Array.isArray(profile.experience) ? profile.experience : []).map((item, originalIndex) => {
    const row = { ...item };
    const bullets = Array.isArray(row.bullets) ? [...row.bullets] : [];
    const rankedBullets = bullets
      .map((bullet, index) => ({ bullet, index, rel: relevanceCount(bullet, matched) }))
      .sort((a, b) => b.rel - a.rel || a.index - b.index);
    const matchingBullets = rankedBullets.filter((entry) => entry.rel > 0).map((entry) => entry.bullet);
    row.bullets = onlyMatchedSkills && matchingBullets.length
      ? matchingBullets
      : rankedBullets.map((entry) => entry.bullet);
    row._rank =
      relevanceCount([row.role || '', row.company || '', ...bullets].join(' '), matched) +
      (jobTitle && normalize(row.role || '').includes(normalize(jobTitle)) ? 2 : 0);
    row._originalIndex = originalIndex;
    return row;
  });

  const relevantRoles = experience.filter((item) => item._rank > 0);
  if (onlyMatchedSkills && relevantRoles.length) {
    experience = relevantRoles;
  }
  experience = experience
    .sort((a, b) => b._rank - a._rank || a._originalIndex - b._originalIndex)
    .map(({ _rank, _originalIndex, ...rest }) => rest);

  let projects = (Array.isArray(profile.projects) ? profile.projects : []).map((item, originalIndex) => ({
    ...item,
    _rank: relevanceCount(`${item.name || ''} ${item.description || ''}`, matched),
    _originalIndex: originalIndex,
  }));
  const relevantProjects = projects.filter((item) => item._rank > 0);
  if (onlyMatchedSkills && relevantProjects.length) {
    projects = relevantProjects;
  }
  projects = projects
    .sort((a, b) => b._rank - a._rank || a._originalIndex - b._originalIndex)
    .map(({ _rank, _originalIndex, ...rest }) => rest);

  const personal = profile.personal || {};
  const role = String(jobTitle || '').trim() || personal.role || 'the target role';
  const strengths = matched.slice(0, 5).map((item) => item.label);
  const focusLine = strengths.length
    ? `Targeting ${role}, with verified strengths in ${strengths.join(', ')}.`
    : `Targeting ${role} with a focus on the experience and skills listed below.`;
  const baseSummary = String(profile.summary || '').trim();
  const bulletCount = experience.reduce((sum, item) => sum + (item.bullets?.length || 0), 0);

  const tailored = {
    summary: `${baseSummary} ${focusLine}`.trim(),
    skills: finalSkills,
    experience,
    projects,
    atsChecks: {
      singleColumn: true,
      contactPresent: Boolean(personal.name && (personal.email || personal.phone)),
      keywordsMatched: matched.length,
      totalKeywords: analysis.keywords.length,
      hasAnyMatch: matched.length > 0,
      onlyMatchedSkills: Boolean(onlyMatchedSkills && matchedProfileSkills.length),
      bulletCount,
      atsReady: Boolean(personal.name && (experience.length || finalSkills.length)),
    },
  };
  return { analysis, tailored };
}

const SECTION_ALIASES = {
  summary: ['summary', 'professional summary', 'profile', 'profile summary', 'executive summary', 'about me', 'about', 'career objective', 'objective', 'overview'],
  experience: ['experience', 'work experience', 'professional experience', 'employment', 'employment history', 'work history', 'career history', 'internships', 'internship', 'experience summary'],
  education: ['education', 'academic background', 'academics', 'qualifications', 'educational qualifications', 'academic credentials', 'scholastics'],
  skills: ['skills', 'technical skills', 'core competencies', 'key skills', 'technologies', 'tech stack', 'tools and technologies', 'tools & technologies', 'technical expertise', 'skills & tools'],
  projects: ['projects', 'selected projects', 'personal projects', 'key projects', 'academic projects', 'featured projects'],
  certifications: ['certifications', 'certificates', 'licenses', 'licenses & certifications', 'awards & certifications', 'achievements', 'courses & certifications'],
};

const DATE_RANGE_RE = /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{1,2}\/\d{4}|(?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{1,2}\/\d{4}|(?:19|20)\d{2}|present|current|now|till date)/i;
const DEGREE_RE = /\b(b\.?tech|b\.?e\.?|b\.?sc|b\.?c\.?a|b\.?com|b\.?a\.?|m\.?tech|m\.?e\.?|m\.?sc|m\.?c\.?a|m\.?b\.?a|bachelor(?:'s)?|master(?:'s)?|ph\.?d|diploma|high school|secondary|class\s*(?:xii|x|12|10))\b/i;
const SCHOOL_RE = /\b(university|institute|college|school|iit|nit|iiit|academy|polytechnic)\b/i;
const BULLET_PREFIX_RE = /^\s*(?:[•●▪▫◦‣⁃\-–—*]|\d+[.)])\s+/;

function matchSectionHeading(line) {
  const cleaned = line.replace(/^[\s•●▪\-–—*#|]+/, '').trim();
  if (!cleaned || cleaned.length > 55) return [null, ''];
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx >= 0) {
    const leftNorm = normalize(cleaned.slice(0, colonIdx));
    const right = cleaned.slice(colonIdx + 1).trim();
    for (const [section, aliases] of Object.entries(SECTION_ALIASES)) {
      if (aliases.includes(leftNorm)) return [section, right];
    }
  }
  const norm = normalize(cleaned);
  for (const [section, aliases] of Object.entries(SECTION_ALIASES)) {
    if (aliases.includes(norm)) return [section, ''];
  }
  return [null, ''];
}

export function detectResumeDetails(text = '') {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phoneMatch = text.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0] || '';
  const phone = phoneMatch.replace(/\s+/g, ' ').trim();
  const linkedin = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/[\w\-/.]+/i)?.[0] || '';
  const github = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w\-]+/i)?.[0] || '';
  const urlMatches = text.match(/https?:\/\/[^\s|,;)>]+/gi) || [];
  const portfolio =
    urlMatches.find(
      (u) => !/linkedin\.com|github\.com|mailto:|schemas\.|w3\.org|example\.com/i.test(u),
    ) || '';
  const expYearMatch = text.match(/\b(\d+(?:\.\d+)?\+?\s*(?:years?|yrs?))\s+(?:of\s+)?(?:experience|exp\b)/i);
  const totalExperience = expYearMatch ? expYearMatch[1].replace(/\s+/g, ' ').trim() : '';

  const excluded = /^(resume|curriculum vitae|cv|profile|contact|professional summary)$/i;
  const name = lines.find((line) =>
    !line.includes('@') &&
    !/\d{5,}/.test(line) &&
    line.split(/\s+/).length <= 4 &&
    line.length < 48 &&
    !excluded.test(line) &&
    !matchSectionHeading(line)[0],
  ) || '';

  let role = '';
  let location = '';
  const locLabelMatch = text.match(/(?:^|\n)\s*(?:location|address|city|based in)\s*[:\-]\s*([^\n|,;]{2,45})/i);
  if (locLabelMatch) location = locLabelMatch[1].trim();

  for (const line of lines.slice(0, 10)) {
    if (line === name) continue;
    if (matchSectionHeading(line)[0]) break;
    const parts = line.split(/[|•·]/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      if (part.includes('@') || /\d{6,}/.test(part) || part.toLowerCase().includes('http') || /linkedin\.com|github\.com/i.test(part)) continue;
      if (!location && (part.includes(',') || /\b(india|usa|uk|delhi|new delhi|mumbai|bangalore|bengaluru|hyderabad|pune|chennai|noida|greater noida|gurugram|gurgaon|kolkata|remote)\b/i.test(part)) && part.length <= 45) {
        location = part;
      } else if (!role && part.split(/\s+/).length >= 2 && part.split(/\s+/).length <= 7 && part.length <= 60 && !/\d/.test(part)) {
        role = part;
      }
    }
  }
  return { name, role, email, phone, location, linkedin, github, portfolio, totalExperience };
}

function parseSkillsSection(lines, fullText) {
  const skills = [];
  const seen = new Set();
  const addSkill = (raw) => {
    let item = raw.replace(/^[^a-zA-Z0-9+#]+/, '').replace(/^[ .;,|•·]+|[ .;,|•·]+$/g, '');
    const colonIdx = item.indexOf(':');
    if (colonIdx >= 0 && colonIdx <= 28) {
      item = item.slice(colonIdx + 1).trim();
    }
    if (!item || item.length > 45 || item.split(/\s+/).length > 5) return;
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      skills.push(item);
    }
  };
  for (const line of lines) {
    let cleaned = line.replace(BULLET_PREFIX_RE, '').trim();
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx >= 0 && colonIdx <= 30) cleaned = cleaned.slice(colonIdx + 1);
    for (const token of cleaned.split(/[,|•·;/]+/)) addSkill(token);
  }
  for (const entry of KEYWORD_BANK) {
    if (entry.aliases.some((alias) => containsAlias(fullText, alias)) && !seen.has(entry.label.toLowerCase())) {
      seen.add(entry.label.toLowerCase());
      skills.push(entry.label);
    }
  }
  return skills.slice(0, 40);
}

function parseExperienceSection(lines) {
  const entries = [];
  let current = null;
  const flush = () => {
    if (current && (current.role || current.company || current.bullets.length)) entries.push(current);
    current = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const isBullet = BULLET_PREFIX_RE.test(line);
    const cleanLine = line.replace(BULLET_PREFIX_RE, '').trim();
    const dateMatch = cleanLine.match(DATE_RANGE_RE);

    if (isBullet) {
      if (!current) current = { role: '', company: '', dates: '', location: '', bullets: [] };
      if (cleanLine) current.bullets.push(cleanLine);
      continue;
    }

    if (dateMatch) {
      const datesStr = dateMatch[0].trim();
      const idx = dateMatch.index ?? 0;
      const headerPart = `${cleanLine.slice(0, idx)} ${cleanLine.slice(idx + datesStr.length)}`.replace(/^[ |–—\-·,]+|[ |–—\-·,]+$/g, '');
      if (!current || current.bullets.length || (current.dates && current.role)) {
        flush();
        current = { role: '', company: '', dates: datesStr, location: '', bullets: [] };
      } else {
        current.dates = datesStr;
      }
      if (headerPart) {
        const parts = headerPart.split(/\s+(?:at|@)\s+|\s*[|–—·]\s*/).map((p) => p.trim()).filter(Boolean);
        if (!current.role && parts.length) {
          current.role = parts[0];
          if (parts.length > 1 && !current.company) current.company = parts[1];
          if (parts.length > 2 && !current.location) current.location = parts[2];
        } else if (!current.company && parts.length) {
          current.company = parts[0];
        }
      }
      continue;
    }

    if (!current) {
      const parts = cleanLine.split(/\s+(?:at|@)\s+|\s*[|–—·]\s*/).map((p) => p.trim()).filter(Boolean);
      current = { role: parts[0] || cleanLine, company: parts[1] || '', dates: '', location: parts[2] || '', bullets: [] };
    } else if (!current.company && cleanLine.length <= 80 && !current.bullets.length) {
      const parts = cleanLine.split(/\s*[|–—·]\s*/).map((p) => p.trim()).filter(Boolean);
      current.company = parts[0] || cleanLine;
      if (parts.length > 1 && !current.location) current.location = parts[1];
    } else if (cleanLine.length <= 75 && cleanLine.split(/\s+/).length <= 8 && current.bullets.length && !cleanLine.endsWith('.')) {
      flush();
      const parts = cleanLine.split(/\s+(?:at|@)\s+|\s*[|–—·]\s*/).map((p) => p.trim()).filter(Boolean);
      current = { role: parts[0] || cleanLine, company: parts[1] || '', dates: '', location: parts[2] || '', bullets: [] };
    } else {
      current.bullets.push(cleanLine);
    }
  }
  flush();
  return entries.slice(0, 12);
}

function parseEducationSection(lines) {
  const entries = [];
  let current = null;
  const flush = () => {
    if (current && (current.degree || current.school)) entries.push(current);
    current = null;
  };
  for (const raw of lines) {
    const line = raw.replace(BULLET_PREFIX_RE, '').trim();
    if (!line) continue;
    const dateMatch = line.match(DATE_RANGE_RE) || line.match(/\b(?:19|20)\d{2}\b/);
    const dates = dateMatch ? dateMatch[0].trim() : '';
    const idx = dateMatch?.index ?? 0;
    const textWoDate = dateMatch
      ? `${line.slice(0, idx)} ${line.slice(idx + dateMatch[0].length)}`.replace(/^[ |–—\-·,()]+|[ |–—\-·,()]+$/g, '')
      : line;
    const hasDegree = DEGREE_RE.test(textWoDate);
    const hasSchool = SCHOOL_RE.test(textWoDate);
    if (!current || (hasDegree && current.degree) || (hasSchool && current.school)) {
      flush();
      current = { degree: '', school: '', dates };
    } else if (dates && !current.dates) {
      current.dates = dates;
    }
    const parts = textWoDate.split(/\s*[|–—·]\s*/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      if (DEGREE_RE.test(part) && !current.degree) current.degree = part;
      else if (SCHOOL_RE.test(part) && !current.school) current.school = part;
      else if (!current.degree) current.degree = part;
      else if (!current.school) current.school = part;
    }
  }
  flush();
  return entries.slice(0, 6);
}

function parseProjectsSection(lines) {
  const projects = [];
  let current = null;
  const flush = () => {
    if (current && (current.name || current.description)) {
      projects.push({ name: current.name, description: current.description.trim() });
    }
    current = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const isBullet = BULLET_PREFIX_RE.test(line);
    const cleanLine = line.replace(BULLET_PREFIX_RE, '').trim();
    const colonIdx = cleanLine.indexOf(':');
    if (!isBullet && ((colonIdx >= 0 && colonIdx <= 55) || cleanLine.includes(' - ') || cleanLine.includes(' – '))) {
      flush();
      if (colonIdx >= 0 && colonIdx <= 55) {
        current = { name: cleanLine.slice(0, colonIdx).trim(), description: cleanLine.slice(colonIdx + 1).trim() };
      } else if (cleanLine.includes(' – ')) {
        const [name, ...rest] = cleanLine.split(' – ');
        current = { name: name.trim(), description: rest.join(' – ').trim() };
      } else {
        const [name, ...rest] = cleanLine.split(' - ');
        current = { name: name.trim(), description: rest.join(' - ').trim() };
      }
    } else if (!isBullet && cleanLine.length <= 65 && !cleanLine.endsWith('.')) {
      flush();
      current = { name: cleanLine, description: '' };
    } else if (!current) {
      current = { name: 'Project', description: cleanLine };
    } else {
      current.description = `${current.description} ${cleanLine}`.trim();
    }
  }
  flush();
  return projects.slice(0, 8);
}

export function parseResumeProfile(text = '') {
  const detected = detectResumeDetails(text);
  const sections = { summary: [], experience: [], education: [], skills: [], projects: [], certifications: [] };
  let activeSection = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const [heading, inlineRest] = matchSectionHeading(line);
    if (heading) {
      activeSection = heading;
      if (inlineRest) sections[activeSection].push(inlineRest);
      continue;
    }
    if (activeSection) sections[activeSection].push(line);
  }

  const summary = sections.summary.map((l) => l.replace(BULLET_PREFIX_RE, '').trim()).join(' ').trim().slice(0, 1200);
  const skills = parseSkillsSection(sections.skills, text);
  const experience = parseExperienceSection(sections.experience);
  const education = parseEducationSection(sections.education);
  const projects = parseProjectsSection(sections.projects);
  const certifications = sections.certifications
    .map((l) => l.replace(BULLET_PREFIX_RE, '').trim())
    .filter(Boolean)
    .slice(0, 12);

  const currentCompany = experience[0]?.company || '';

  return {
    personal: {
      name: detected.name || '',
      role: detected.role || experience[0]?.role || '',
      email: detected.email || '',
      phone: detected.phone || '',
      location: detected.location || '',
      linkedin: detected.linkedin || '',
      github: detected.github || '',
      portfolio: detected.portfolio || '',
      totalExperience: detected.totalExperience || '',
      currentCompany,
    },
    summary,
    experience: experience.length ? experience : [{ role: '', company: '', dates: '', location: '', bullets: [] }],
    education: education.length ? education : [{ degree: '', school: '', dates: '' }],
    skills,
    projects: projects.length ? projects : [{ name: '', description: '' }],
    certifications,
  };
}

const IGNORED_EMAIL_DOMAINS = new Set([
  'linkedin.com',
  'naukri.com',
  'naukriengineering.com',
  'indeed.com',
  'indeed.co.in',
  'indeedemail.com',
  'foundit.in',
  'monster.com',
  'monsterindia.com',
  'glassdoor.com',
  'glassdoor.co.in',
  'wellfound.com',
  'angel.co',
  'instahyre.com',
  'hirist.tech',
  'hirist.com',
  'cutshort.io',
  'internshala.com',
  'remotive.com',
  'arbeitnow.com',
  'shine.com',
  'timesjobs.com',
  'apna.co',
  'workindia.in',
  'snaphunt.com',
  'hirect.in',
  'ziprecruiter.com',
  'simplyhired.com',
  'dice.com',
  'careerbuilder.com',
  'greenhouse.io',
  'lever.co',
  'ashbyhq.com',
  'workday.com',
  'myworkdayjobs.com',
  'smartrecruiters.com',
  'icims.com',
  'taleo.net',
  'bamboohr.com',
  'jobvite.com',
  'zohorecruit.in',
  'zohorecruit.com',
  'keka.com',
  'freshteam.com',
  'darwinbox.in',
  'sentry.io',
  'example.com',
  'domain.com',
  'w3.org',
  'schema.org',
  'cloudflare.com',
]);

const NON_COMPANY_WEBSITE_RE =
  /(linkedin\.com|naukri\.com|indeed\.|glassdoor\.|foundit\.|monster\.com|monsterindia\.|wellfound\.com|angel\.co|instahyre\.com|hirist\.|cutshort\.io|internshala\.com|remotive\.com|arbeitnow\.com|shine\.com|timesjobs\.com|apna\.co|workindia\.in|snaphunt\.com|hirect\.|ziprecruiter\.com|simplyhired\.com|dice\.com|careerbuilder\.com|greenhouse\.io|lever\.co|ashbyhq\.com|workday\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com|taleo\.net|bamboohr\.com|jobvite\.com|zohorecruit\.|keka\.com|freshteam\.com|darwinbox\.|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|wikipedia\.org|fonts\.googleapis\.com)/i;

export function extractPhonesFromText(raw = '') {
  const source = String(raw || '');
  const phones = [];
  const seen = new Set();
  const addCandidate = (cleaned, hadSeparatorOrPlus) => {
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 14) return;
    // Reject sentinel / ID / timestamp bare integers such as 2147483647 (INT_MAX) or 16/17xxxxxxxx
    if (digits === '2147483647') return;
    if (/^(\d)\1{6,}$/.test(digits)) return;
    if (/^(?:19|20)\d{6}$/.test(digits)) return;
    if (!hadSeparatorOrPlus && !/^[6-9]\d{9}$/.test(digits)) return;
    if (!seen.has(digits)) {
      seen.add(digits);
      phones.push(cleaned);
    }
  };

  // Explicit contextual phone matches (accepts unformatted 10-digit mobile numbers only near phone keywords)
  const ctxRe = /(?:phone|tel|telephone|mobile|mob|call|whatsapp|contact)\s*[:\-]?\s*(\+?\d[\d\s().\-]{8,18}\d)/gi;
  let m;
  while ((m = ctxRe.exec(source)) !== null) {
    const cleaned = m[1].replace(/\s+/g, ' ').trim();
    addCandidate(cleaned, true);
  }

  // Standalone formatted numbers (must contain + or space/dash/paren/dot separators, never bare integers)
  const fmtRe = /(?:\+\d{1,3}[\s.-]?|\(\d{3,5}\)[\s.-]?)\d{2,5}[\s.-]?\d{3,5}(?:[\s.-]?\d{2,5})?|\b\d{3,5}[\s.-]\d{3,5}[\s.-]?\d{3,5}\b/g;
  for (const match of source.match(fmtRe) || []) {
    const cleaned = match.replace(/\s+/g, ' ').trim();
    addCandidate(cleaned, /[+\s().-]/.test(cleaned));
  }
  return phones.slice(0, 5);
}

export function normalizePhoneDigits(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function extractCompanyInfoFromJd(jdText = '', company = '', jobUrl = '') {
  const raw = sanitizeUntrustedJdText(jdText).text;
  const emailMatches = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  const emails = [];
  const seen = new Set();
  for (const match of emailMatches) {
    const email = match.toLowerCase();
    const domain = email.split('@')[1] || '';
    const isIgnored =
      IGNORED_EMAIL_DOMAINS.has(domain) ||
      Array.from(IGNORED_EMAIL_DOMAINS).some((d) => domain.endsWith(`.${d}`)) ||
      /^(no-?reply|donotreply|do-not-reply|mailer-daemon|postmaster|abuse|privacy|dmca|security|unsubscribe)@/i.test(email);
    if (!isIgnored && !seen.has(email)) {
      seen.add(email);
      emails.push(email);
    }
  }

  const phones = extractPhonesFromText(raw);
  const websiteMatches = raw.match(/https?:\/\/[^\s)>"']+/gi) || [];
  const website =
    websiteMatches.find((u) => !NON_COMPANY_WEBSITE_RE.test(u)) ||
    (jobUrl && !NON_COMPANY_WEBSITE_RE.test(jobUrl) ? jobUrl : '');

  const recruiterMatch = raw.match(/(?:[Rr]ecruiter|[Hh]iring\s+[Mm]anager|[Cc]ontact\s+[Pp]erson|[Rr]each\s+[Oo]ut\s+[Tt]o|[Pp]osted\s+[Bb]y)[ \t]*[:\-][ \t]*([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})/);
  const aboutMatch = raw.match(/(?:about\s+(?:us|the company|company)|company\s+overview)\s*[:\n]+([^\n]{30,280})/i);

  return {
    company: String(company || '').trim(),
    emails,
    primaryEmail: emails[0] || '',
    phones,
    primaryPhone: phones[0] || '',
    website: website || '',
    recruiterName: recruiterMatch ? recruiterMatch[1].trim() : '',
    summary: aboutMatch ? aboutMatch[1].trim() : '',
  };
}

export function buildApplicationEmail({
  profile = {},
  tailored = null,
  analysis = null,
  title = '',
  company = '',
  location = '',
  jdText = '',
  recipientEmail = '',
  recipientPhone = '',
  recruiterName = '',
  companyInfo = '',
  contactType = '',
  jobUrl = '',
} = {}) {
  const personal = profile.personal || {};
  const computedAnalysis = analysis || analyzeJobDescription(profile, jdText);
  const computedTailored = tailored || tailorProfile(profile, title, jdText, { onlyMatchedSkills: true }).tailored;
  const extracted = extractCompanyInfoFromJd(jdText, company, jobUrl);

  const to = String(recipientEmail || extracted.primaryEmail || '').trim();
  const phone = String(recipientPhone || extracted.primaryPhone || '').trim();
  const targetRole = String(title || '').trim() || personal.role || 'Full Stack Developer';
  const companyName = String(company || extracted.company || '').trim();
  const greetingName = String(recruiterName || extracted.recruiterName || '').trim();
  const greeting = greetingName ? `Dear ${greetingName},` : companyName ? `Dear ${companyName} Hiring Team,` : 'Dear Hiring Team,';

  const matchedLabels = (computedAnalysis?.matched || []).map((item) => item.label || item).filter(Boolean);
  const skillList = matchedLabels.length
    ? matchedLabels.slice(0, 6)
    : (computedTailored?.skills || profile.skills || []).slice(0, 6);

  const topRole = (computedTailored?.experience || profile.experience || []).find((exp) => exp.role || exp.company);
  const topBullets = (topRole?.bullets || []).filter((b) => String(b).trim()).slice(0, 2);
  const topProject = (computedTailored?.projects || profile.projects || []).find((p) => p.name || p.description);

  const companyHook = String(companyInfo || extracted.summary || '').trim();
  const locationClause = String(location || '').trim() ? ` (${String(location).trim()})` : '';
  const roleClause = companyName ? `${targetRole}${locationClause} position at ${companyName}` : `${targetRole}${locationClause} position`;
  const subject = `Interview Request: ${targetRole}${companyName ? ` — ${companyName}` : ''}${personal.name ? ` | ${personal.name}` : ''}`;

  const paragraphs = [
    greeting,
    '',
    `I am reaching out to express my strong interest in the ${roleClause}${jobUrl ? ` (${jobUrl})` : ''}. With hands-on experience as ${personal.role ? `a ${personal.role}` : 'a developer'}${topRole?.company ? ` at ${topRole.company}` : ''}, I would love the opportunity to interview for this role.`,
  ];

  if (contactType === 'general_company_contact' || (/^(info|contact|hello|support|admin|team|office)@/i.test(to) && !recruiterName)) {
    paragraphs.push(
      '',
      `If your inbox manages general inquiries, please kindly forward this application to the relevant Hiring / Recruitment team handling the ${roleClause}.`,
    );
  }

  if (companyHook) {
    paragraphs.push('', `I am excited about ${companyName || 'your team'}'s work (${companyHook.slice(0, 180)}${companyHook.length > 180 ? '…' : ''}).`);
  }

  if (skillList.length || topBullets.length || topProject) {
    paragraphs.push('', 'Highlights from my experience & projects aligned with your JD:');
    if (skillList.length) {
      paragraphs.push(`• Matching Technical Skills: ${skillList.join(', ')}`);
    }
    for (const bullet of topBullets) {
      paragraphs.push(`• ${bullet}`);
    }
    if (topProject?.name) {
      paragraphs.push(`• Project (${topProject.name}): ${String(topProject.description || '').slice(0, 150)}`);
    }
  }

  paragraphs.push(
    '',
    'I have attached my updated A4 resume tailored to your job requirements. Please let me know a convenient time for an interview or quick introductory call.',
    '',
    'Best regards,',
    personal.name || 'Candidate',
    ...[
      personal.role,
      [personal.phone, personal.email].filter(Boolean).join(' | '),
      personal.linkedin,
    ].filter(Boolean),
  );

  const body = paragraphs.join('\n');
  const shortGreeting = greetingName ? `Hi ${greetingName}` : companyName ? `Hi ${companyName} Team` : 'Hi Hiring Team';
  const topHighlight = topBullets[0] || (topProject?.name ? `built ${topProject.name}` : '');
  const skillsLine = skillList.slice(0, 5).join(', ');

  const whatsappMessage = [
    `${shortGreeting},`,
    `I'm ${personal.name || 'a developer'}${personal.role ? ` (${personal.role})` : ''}. I saw the *${targetRole}* opening${companyName ? ` at *${companyName}*` : ''} and would love to request an interview.`,
    skillsLine ? `*Matching Skills:* ${skillsLine}` : '',
    topHighlight ? `*Recent Impact:* ${topHighlight}` : '',
    `I've prepared my tailored resume and can share it right away.${personal.email ? ` Email: ${personal.email}` : ''}${personal.phone ? ` | Phone: ${personal.phone}` : ''}`,
    'Could we schedule a quick call this week?',
  ]
    .filter(Boolean)
    .join('\n');

  const smsMessage = `${shortGreeting}, I'm ${personal.name || 'a candidate'} (${personal.role || targetRole}). Interested in the ${targetRole} role${companyName ? ` at ${companyName}` : ''}. Skills: ${skillsLine || 'relevant stack'}. Would love a quick interview call. ${personal.email || ''}`
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 315);

  const followUpSubject = `Following up: ${targetRole} Interview Request${companyName ? ` — ${companyName}` : ''}`;
  const followUpBody = [
    greeting,
    '',
    `I hope you are doing well. I am writing to kindly follow up on my application and interview request for the ${roleClause} sent earlier.`,
    skillsLine ? `I remain very excited to contribute my experience with ${skillsLine} to ${companyName || 'your team'}.` : '',
    '',
    'Please let me know if there is any update or if you need any additional details.',
    '',
    'Best regards,',
    personal.name || 'Candidate',
    [personal.phone, personal.email].filter(Boolean).join(' | '),
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const phoneDigits = normalizePhoneDigits(phone);
  const mailtoUrl = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const whatsappUrl = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;
  const smsUrl = phone
    ? `sms:${encodeURIComponent(phone)}?body=${encodeURIComponent(smsMessage)}`
    : `sms:?body=${encodeURIComponent(smsMessage)}`;

  return {
    to,
    phone,
    detectedEmails: extracted.emails,
    detectedPhones: extracted.phones,
    recruiterName: greetingName,
    companyInfo: companyHook || extracted.summary || '',
    companyWebsite: extracted.website || '',
    subject,
    body,
    whatsappMessage,
    smsMessage,
    followUpSubject,
    followUpBody,
    matchedSkills: skillList,
    mailtoUrl,
    gmailUrl,
    whatsappUrl,
    smsUrl,
  };
}

export function buildCoverLetter({
  profile = {},
  tailored = null,
  analysis = null,
  title = '',
  company = '',
  location = '',
  jdText = '',
  recruiterName = '',
} = {}) {
  const personal = profile.personal || {};
  const computedAnalysis = analysis || analyzeJobDescription(profile, jdText, { title });
  const targetRole = String(title || personal.role || 'Software Engineer').trim();
  const companyName = String(company || '').trim();
  const locText = String(location || '').trim();
  const cleanRecruiter = String(recruiterName || '').trim();
  const greetingName = cleanRecruiter && cleanRecruiter.length <= 50 ? cleanRecruiter : companyName ? `${companyName} Hiring Team` : 'Hiring Team';

  const matchedSkills = Array.isArray(computedAnalysis?.matched)
    ? computedAnalysis.matched.map((item) => item.label || item).filter(Boolean)
    : [];
  const fallbackSkills = Array.isArray(profile.skills) ? profile.skills.filter(Boolean) : [];
  const skillsToHighlight = (matchedSkills.length ? matchedSkills : fallbackSkills).slice(0, 7);

  const expList = Array.isArray(tailored?.experience) && tailored.experience.length
    ? tailored.experience
    : Array.isArray(profile.experience)
      ? profile.experience
      : [];
  const topExp = expList[0];
  const topProj = (Array.isArray(tailored?.projects) && tailored.projects.length ? tailored.projects : profile.projects || [])[0];
  const edu = (Array.isArray(profile.education) ? profile.education : [])[0];

  const expPhrase = personal.totalExperience
    ? `${personal.totalExperience} of experience`
    : topExp
      ? `hands-on experience as ${topExp.role || personal.role || 'an engineer'}${topExp.company ? ` at ${topExp.company}` : ''}`
      : 'hands-on engineering experience';

  const paragraphs = [
    `Dear ${greetingName},`,
    '',
    `I am writing to express my strong interest in the ${targetRole} position${companyName ? ` at ${companyName}` : ''}${locText ? ` (${locText})` : ''}. With ${expPhrase}${personal.currentCompany ? ` currently working with ${personal.currentCompany}` : ''}, I bring a verified track record of building reliable, production-ready software aligned directly with your requirements.`,
    '',
    skillsToHighlight.length
      ? `My technical background covers ${skillsToHighlight.join(', ')}, allowing me to contribute quickly across both architecture and delivery.`
      : 'My technical background aligns well with the responsibilities outlined in your job description.',
  ];

  if (topExp?.bullets?.length) {
    paragraphs.push(
      '',
      `In my role as ${topExp.role || 'Developer'}${topExp.company ? ` at ${topExp.company}` : ''}, I ${String(topExp.bullets[0]).replace(/^[•\-\s]+/, '').replace(/\.$/, '')}.`,
    );
  }
  if (topProj?.name && topProj?.description) {
    paragraphs.push(
      '',
      `Additionally, my project ${topProj.name} demonstrates ${String(topProj.description).slice(0, 180).replace(/\.$/, '')}.`,
    );
  }
  if (edu?.degree || edu?.institution) {
    paragraphs.push(
      '',
      `I hold ${[edu.degree, edu.field].filter(Boolean).join(' in ') || 'academic training'}${edu.institution ? ` from ${edu.institution}` : ''}${personal.noticePeriod ? `, and my current notice period is ${personal.noticePeriod}` : ''}.`,
    );
  }

  paragraphs.push(
    '',
    `Thank you for considering my application${companyName ? ` to ${companyName}` : ''}. I would welcome the opportunity to discuss how my verified skills and project experience can support your engineering goals.`,
    '',
    'Sincerely,',
    personal.name || 'Candidate',
    [personal.role, personal.email, personal.phone, personal.linkedin || personal.github || personal.portfolio]
      .filter(Boolean)
      .join(' | '),
  );

  return paragraphs.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n');
}

export function evaluateAtsResume({
  profile = null,
  rawText = '',
  jdText = '',
  title = '',
  isScannedPdf = false,
  fileName = '',
} = {}) {
  const sourceText = String(rawText || '').trim();
  const effectiveProfile = profile && typeof profile === 'object' ? profile : parseResumeProfile(sourceText);
  const personal = effectiveProfile.personal || {};
  const experience = Array.isArray(effectiveProfile.experience) ? effectiveProfile.experience : [];
  const education = Array.isArray(effectiveProfile.education) ? effectiveProfile.education : [];
  const projects = Array.isArray(effectiveProfile.projects) ? effectiveProfile.projects : [];
  const skills = Array.isArray(effectiveProfile.skills) ? effectiveProfile.skills.filter(Boolean) : [];
  const summaryText = String(effectiveProfile.summary || '').trim();

  const synthesizedText =
    sourceText ||
    [
      personal.name,
      personal.role,
      personal.email,
      personal.phone,
      personal.location,
      personal.linkedin,
      personal.github,
      summaryText,
      skills.join(', '),
      ...experience.map((e) => [e.role, e.company, e.dates, ...(e.bullets || [])].join(' ')),
      ...projects.map((p) => `${p.name || ''} ${p.description || ''}`),
      ...education.map((ed) => `${ed.degree || ''} ${ed.field || ''} ${ed.institution || ed.school || ''}`),
    ]
      .filter(Boolean)
      .join('\n');

  const words = synthesizedText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const hasName = Boolean(String(personal.name || '').trim());
  const hasEmail = Boolean(String(personal.email || '').trim()) || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(synthesizedText);
  const hasPhone = Boolean(String(personal.phone || '').trim()) || /(?:\+?\d[\d\s\-().]{7,}\d)/.test(synthesizedText);
  const hasOnlineProfile = Boolean(personal.linkedin || personal.github || personal.portfolio) || /\b(?:linkedin\.com|github\.com)\b/i.test(synthesizedText);

  const hasSummary = summaryText.length >= 40;
  const hasExperience = experience.some((e) => String(e.role || e.company || '').trim() || (e.bullets || []).length > 0);
  const bulletCount = experience.reduce((sum, e) => sum + (Array.isArray(e.bullets) ? e.bullets.filter((b) => String(b).trim().length >= 8).length : 0), 0);
  const hasEducation = education.some((e) => String(e.degree || e.institution || e.school || '').trim());
  const hasProjects = projects.some((p) => String(p.name || p.description || '').trim());

  const actionVerbs = ['built', 'developed', 'designed', 'engineered', 'implemented', 'led', 'optimized', 'automated', 'created', 'deployed', 'reduced', 'improved', 'launched', 'scaled', 'architected', 'managed'];
  const lowerAll = synthesizedText.toLowerCase();
  const actionVerbHits = actionVerbs.filter((v) => new RegExp(`\\b${v}\\b`, 'i').test(lowerAll)).length;
  const metricMatches = synthesizedText.match(/\b\d+(?:\.\d+)?%|\b\d+\s*(?:x|ms|s|hrs?|hours?|days?|users?|requests?|lpa|k|m)\b|[$₹€]\s*\d+/gi) || [];

  const textExtractable = !isScannedPdf && wordCount >= 15;
  const excessiveSymbols = (synthesizedText.match(/[★☆◆●■□▪▫►✓✔✗✘│┃┌┐└┘]/g) || []).length > 8;
  const goodLength = wordCount >= 220 && wordCount <= 1150;

  // Compute transparent 0-100 category scores
  const contactScore = Math.round(
    (hasName ? 30 : 0) + (hasEmail ? 30 : 0) + (hasPhone ? 25 : 0) + (hasOnlineProfile ? 15 : 0),
  );
  const structureScore = Math.round(
    (hasSummary ? 20 : 0) +
      (hasExperience ? 30 : 0) +
      (skills.length >= 4 ? 25 : skills.length > 0 ? 12 : 0) +
      (hasEducation ? 15 : 0) +
      (hasProjects ? 10 : 0),
  );
  const contentScore = Math.round(
    (bulletCount >= 4 ? 30 : bulletCount >= 2 ? 20 : bulletCount >= 1 ? 10 : 0) +
      (actionVerbHits >= 4 ? 25 : actionVerbHits >= 2 ? 15 : actionVerbHits >= 1 ? 8 : 0) +
      (metricMatches.length >= 3 ? 25 : metricMatches.length >= 1 ? 15 : 0) +
      (goodLength ? 20 : wordCount >= 100 ? 10 : 0),
  );
  const formattingScore = !textExtractable ? 0 : Math.max(0, 100 - (excessiveSymbols ? 25 : 0) - (wordCount < 120 ? 25 : 0));

  const cleanJd = String(jdText || '').trim();
  const jdAnalysis = cleanJd.length >= 15 ? analyzeJobDescription(effectiveProfile, cleanJd, { title }) : null;
  const keywordScore = jdAnalysis ? Number(jdAnalysis.score || 0) : null;

  const overallScore = !textExtractable
    ? 10
    : keywordScore !== null
      ? Math.round(
          contactScore * 0.15 +
            structureScore * 0.2 +
            contentScore * 0.25 +
            formattingScore * 0.15 +
            keywordScore * 0.25,
        )
      : Math.round(
          contactScore * 0.2 +
            structureScore * 0.3 +
            contentScore * 0.3 +
            formattingScore * 0.2,
        );

  const clampedScore = Math.max(0, Math.min(100, overallScore));
  const grade =
    !textExtractable
      ? 'Unreadable PDF'
      : clampedScore >= 85
        ? 'Excellent'
        : clampedScore >= 70
          ? 'Good'
          : clampedScore >= 50
            ? 'Needs Improvement'
            : 'Weak';

  const checks = [
    {
      key: 'text_extractable',
      label: 'ATS Text Extractability',
      status: textExtractable ? 'pass' : 'fail',
      impact: 'high',
      detail: isScannedPdf
        ? 'No selectable text found (image/scanned PDF). ATS parsers cannot read scanned image resumes.'
        : textExtractable
          ? `Extracted ${wordCount} readable words${fileName ? ` from ${fileName}` : ''}.`
          : 'Too little readable text detected.',
    },
    {
      key: 'contact_info',
      label: 'Contact Details (Name, Email & Phone)',
      status: hasName && hasEmail && hasPhone ? 'pass' : hasEmail || hasPhone ? 'warn' : 'fail',
      impact: 'high',
      detail:
        hasName && hasEmail && hasPhone
          ? 'Name, email, and phone number detected.'
          : `Missing: ${[!hasName && 'Name', !hasEmail && 'Email', !hasPhone && 'Phone'].filter(Boolean).join(', ')}.`,
    },
    {
      key: 'online_links',
      label: 'LinkedIn / GitHub / Portfolio Link',
      status: hasOnlineProfile ? 'pass' : 'warn',
      impact: 'low',
      detail: hasOnlineProfile ? 'Professional profile link included.' : 'Add a clickable LinkedIn or GitHub URL.',
    },
    {
      key: 'sections',
      label: 'Core Resume Sections (Summary, Experience, Skills, Education)',
      status: hasSummary && hasExperience && skills.length >= 3 && hasEducation ? 'pass' : hasExperience || skills.length > 0 ? 'warn' : 'fail',
      impact: 'high',
      detail: `Summary: ${hasSummary ? 'Yes' : 'Short/Missing'} · Experience: ${hasExperience ? 'Yes' : 'Missing'} · Skills: ${skills.length} · Education: ${hasEducation ? 'Yes' : 'Missing'}.`,
    },
    {
      key: 'quantified_impact',
      label: 'Action Verbs & Quantified Metrics',
      status: metricMatches.length >= 2 && actionVerbHits >= 3 ? 'pass' : metricMatches.length >= 1 || actionVerbHits >= 1 ? 'warn' : 'fail',
      impact: 'medium',
      detail: `${actionVerbHits} strong action verb(s) and ${metricMatches.length} measurable number/metric(s) found.`,
    },
    {
      key: 'length_format',
      label: 'Word Count & Clean Formatting',
      status: goodLength && !excessiveSymbols ? 'pass' : wordCount < 150 || excessiveSymbols ? 'fail' : 'warn',
      impact: 'medium',
      detail: excessiveSymbols
        ? 'Contains special decorative symbols/box characters that can confuse older ATS parsers.'
        : goodLength
          ? `Optimal length (${wordCount} words) for 1–2 page ATS parsing.`
          : `Current length is ${wordCount} words (recommended 250–1,000 words).`,
    },
  ];

  if (jdAnalysis) {
    checks.push({
      key: 'jd_keywords',
      label: 'Job Description Keyword Match',
      status: jdAnalysis.score >= 70 ? 'pass' : jdAnalysis.score >= 40 ? 'warn' : 'fail',
      impact: 'high',
      detail: `${jdAnalysis.matched.length}/${jdAnalysis.keywords.length} JD keywords matched (${jdAnalysis.score}% fit).`,
    });
  }

  const improvements = checks
    .filter((c) => c.status !== 'pass')
    .sort((a, b) => (a.status === 'fail' ? -1 : 1) - (b.status === 'fail' ? -1 : 1))
    .map((c) => ({ priority: c.status === 'fail' ? 'high' : 'medium', title: c.label, advice: c.detail }));

  return {
    overallScore: clampedScore,
    grade,
    atsReady: textExtractable && clampedScore >= 70 && hasEmail,
    wordCount,
    isScannedPdf: Boolean(isScannedPdf),
    categoryScores: {
      contactInfo: contactScore,
      sectionStructure: structureScore,
      contentQuality: contentScore,
      formattingSafety: formattingScore,
      keywordMatch: keywordScore,
    },
    checks,
    improvements,
    extractedSkills: skills.slice(0, 30),
    matchedKeywords: jdAnalysis ? jdAnalysis.matched.map((m) => m.label) : [],
    missingKeywords: jdAnalysis ? jdAnalysis.missing.map((m) => m.label) : [],
    jdAnalysis,
    detectedProfile: {
      name: personal.name || '',
      role: personal.role || '',
      email: personal.email || '',
      phone: personal.phone || '',
      linkedin: personal.linkedin || '',
      github: personal.github || '',
    },
  };
}
