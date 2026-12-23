import { DEMO_PROFILE, STORAGE_KEY } from '../constants/demoProfile.js';

export const clone = (value) => JSON.parse(JSON.stringify(value));
export const cleanText = (value = '') => String(value ?? '').trim();

export const createBlankProfile = (user = null) => ({
  personal: {
    name: user?.name || '',
    role: '',
    email: user?.email || '',
    phone: '',
    location: '',
    linkedin: '',
    github: '',
    portfolio: '',
    totalExperience: '',
    relevantExperience: '',
    currentCompany: '',
    currentSalary: '',
    expectedSalary: '',
    noticePeriod: '',
    preferredLocations: '',
    preferredRoles: '',
    workMode: 'Remote',
  },
  summary: '',
  experience: [{ role: '', company: '', dates: '', location: '', bullets: [] }],
  education: [{ degree: '', school: '', dates: '' }],
  skills: [],
  projects: [{ name: '', description: '' }],
  certifications: [],
});

export const newDraft = () => ({
  title: '',
  company: '',
  jdText: '',
  jdTab: 'paste',
  jdUrl: '',
  applicationStatus: 'Not applied',
  appliedAt: null,
  templateName: '',
  resumeText: '',
  detected: null,
  profileDraft: null,
  analysis: null,
  tailored: null,
  profileSnapshot: null,
  options: { length: '1 page', tone: 'Professional', includeSummary: true, onlyMatchedSkills: true },
  savedId: null,
});

export function readSavedState() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return {
      profile: value?.profile || clone(DEMO_PROFILE),
      history: Array.isArray(value?.history) ? value.history : [],
      profileIsDemo: value?.profileIsDemo ?? true,
    };
  } catch {
    return { profile: clone(DEMO_PROFILE), history: [], profileIsDemo: true };
  }
}

export function normalize(value = '') {
  return String(value).toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function containsAlias(haystack, alias) {
  const padded = ` ${normalize(haystack)} `;
  return padded.includes(` ${normalize(alias)} `);
}

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'A';
}

export function safeFilename(value = 'resume') {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'resume';
}

export function getPortalLabel(value = '') {
  try {
    const host = new URL(value.startsWith('http') ? value : `https://${value}`).hostname.toLowerCase();
    if (host.includes('linkedin.com')) return 'LinkedIn';
    if (host.includes('naukri.com')) return 'Naukri';
    if (host.includes('indeed.')) return 'Indeed';
    if (host.includes('foundit.')) return 'Foundit';
    return 'employer site';
  } catch {
    return 'job portal';
  }
}

export function normalizeHttpUrl(value = '') {
  const raw = cleanText(value);
  if (!raw) return '';
  const url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https links are supported.');
  }
  return url.href;
}

export function formatDate(value) {
  if (!value) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
  } catch {
    return 'Recently';
  }
}
