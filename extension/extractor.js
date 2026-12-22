(() => {
  if (window.__aligncvExtractJob) return;

  const clean = (value) => (value || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

  const textFromSelectors = (selectors, minLength = 1) => {
    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const raw = el.innerText || el.textContent || '';
        const value = clean(raw);
        if (value.length >= minLength) return value;
      }
    }
    return '';
  };

  const detectPlatform = (urlString) => {
    const host = (urlString || '').toLowerCase();
    if (host.includes('linkedin.com')) return 'LinkedIn';
    if (host.includes('naukri.com')) return 'Naukri';
    if (host.includes('indeed.')) return 'Indeed';
    return 'Career page';
  };

  const IGNORED_EMAIL_DOMAINS = [
    'linkedin.com',
    'naukri.com',
    'indeed.com',
    'indeedemail.com',
    'foundit.in',
    'monster.com',
    'glassdoor.com',
    'sentry.io',
    'example.com',
    'w3.org',
    'schema.org',
  ];

  const isUsefulEmail = (email) => {
    const lower = String(email || '').toLowerCase().trim();
    const parts = lower.split('@');
    if (parts.length !== 2) return false;
    const [local, domain] = parts;
    if (!local || !domain || /\.(png|jpg|jpeg|svg|gif|webp|css|js)$/i.test(domain)) return false;
    if (/^(no-?reply|donotreply|mailer-daemon|postmaster|abuse|privacy|sentry)@/i.test(lower)) return false;
    return !IGNORED_EMAIL_DOMAINS.some((ignored) => domain === ignored || domain.endsWith(`.${ignored}`));
  };

  const extractContactDetails = (jdText = '') => {
    const found = [];
    const seen = new Set();
    const addEmail = (raw) => {
      const normalized = String(raw || '').trim().toLowerCase();
      if (isUsefulEmail(normalized) && !seen.has(normalized)) {
        seen.add(normalized);
        found.push(normalized);
      }
    };

    document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
      const href = link.getAttribute('href') || '';
      addEmail(href.replace(/^mailto:/i, '').split('?')[0]);
    });

    const jdMatches = String(jdText || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    jdMatches.forEach(addEmail);

    const bodySample = clean(document.body?.innerText || '').slice(0, 30000);
    const pageMatches = bodySample.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    pageMatches.forEach(addEmail);

    let companyWebsite = '';
    const links = Array.from(document.querySelectorAll('a[href^="http"]'));
    for (const anchor of links) {
      const href = anchor.getAttribute('href') || '';
      const label = clean(anchor.textContent || '').toLowerCase();
      if (
        (label.includes('website') || label.includes('company site') || label.includes('visit') || anchor.rel?.includes('noopener')) &&
        !/(linkedin\.com|naukri\.com|indeed\.|glassdoor\.|foundit\.|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com)/i.test(href)
      ) {
        companyWebsite = href;
        break;
      }
    }

    const phones = [];
    const seenPhones = new Set();
    const addPhone = (raw) => {
      const cleaned = String(raw || '').replace(/[^\d+\s()-]/g, '').trim();
      const digits = cleaned.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 13) return;
      if (/^(?:19|20)\d{2}/.test(digits) && digits.length === 10) return;
      if (/^0{5,}|^1{6,}|^9{8,}/.test(digits)) return;
      const tail10 = digits.slice(-10);
      if (!seenPhones.has(tail10)) {
        seenPhones.add(tail10);
        phones.push(cleaned.slice(0, 20));
      }
    };

    document.querySelectorAll('a[href^="tel:"]').forEach((link) => {
      addPhone((link.getAttribute('href') || '').replace(/^tel:/i, '').split('?')[0]);
    });

    const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/g;
    (String(jdText || '').match(phoneRegex) || []).forEach(addPhone);
    (bodySample.match(phoneRegex) || []).forEach(addPhone);

    return {
      companyEmails: found.slice(0, 5),
      recipientEmail: found[0] || '',
      companyPhones: phones.slice(0, 5),
      recipientPhone: phones[0] || '',
      companyWebsite,
    };
  };

  const extractLinkedIn = () => {
    const title = textFromSelectors([
      '.job-details-jobs-unified-top-card__job-title h1',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title',
      'h1.t-24',
      '.top-card-layout__title',
      'main h1',
    ]);
    const company = textFromSelectors([
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name a',
      '.jobs-unified-top-card__company-name',
      '.topcard__org-name-link',
    ]);
    const jdText = textFromSelectors(
      [
        '#job-details',
        '.jobs-description__content .jobs-box__html-content',
        '.jobs-description-content__text',
        '.jobs-description__content',
        '.show-more-less-html__markup',
      ],
      60,
    );
    const recruiterName = textFromSelectors([
      '.hirer-card__hirer-information strong',
      '.hirer-card__hirer-information .jobs-poster__name',
      '.jobs-poster__name',
    ]);
    const companyInfo = textFromSelectors(
      [
        '.jobs-company__company-description',
        '.jobs-company__box',
      ],
      25,
    );
    return { title, company, jdText, recruiterName, companyInfo };
  };

  const extractNaukri = () => {
    const title = textFromSelectors([
      'h1[class*="jd-header-title"]',
      '.styles_jd-header-title__rZwM1',
      '.jd-header-title',
      'h1',
    ]);
    const company = textFromSelectors([
      'div[class*="jd-header-comp-name"] a',
      '.styles_jd-header-comp-name__MvqAI a',
      '.jd-header-comp-name a',
      'div[class*="jd-header-comp-name"]',
    ]);
    const jdText = textFromSelectors(
      [
        'section[class*="job-desc-container"]',
        'div[class*="JDC__dang-inner-html"]',
        'div[class*="dang-inner-html"]',
        '.job-desc',
        'section.job-desc',
        '[class*="job-desc"]',
      ],
      60,
    );
    const recruiterName = textFromSelectors([
      '[class*="recruiter-name"]',
      '[class*="hr-name"]',
    ]);
    const companyInfo = textFromSelectors(
      [
        'section[class*="about-company"]',
        '[class*="about-company"]',
        '[class*="comp-info"]',
      ],
      25,
    );
    return { title, company, jdText, recruiterName, companyInfo };
  };

  const extractIndeed = () => {
    const title = textFromSelectors([
      'h1[data-testid="jobsearch-JobInfoHeader-title"]',
      'h2[data-testid="jobsearch-JobInfoHeader-title"]',
      'h1.jobsearch-JobInfoHeader-title',
      '.jobsearch-JobInfoHeader-title span',
      'h1',
    ]);
    const company = textFromSelectors([
      '[data-testid="inlineHeader-companyName"] a',
      '[data-testid="inlineHeader-companyName"]',
      '[data-company-name="true"]',
      '.jobsearch-InlineCompanyRating a',
    ]);
    const jdText = textFromSelectors(
      [
        '#jobDescriptionText',
        '.jobsearch-jobDescriptionText',
        '[id*="jobDescription"]',
      ],
      60,
    );
    const companyInfo = textFromSelectors(
      [
        '[data-testid="companyInfo-description"]',
        '.jobsearch-CompanyInfoContainer',
      ],
      25,
    );
    return { title: title.replace(/\s*-\s*job post$/i, '').trim(), company, jdText, recruiterName: '', companyInfo };
  };

  const extractGeneric = () => {
    const selected = clean(window.getSelection?.().toString() || '');
    const title = textFromSelectors(['h1', 'title'], 2);
    const company = textFromSelectors(['meta[property="og:site_name"]', '[class*="company"]', 'header strong'], 2);
    const jdText = selected.length >= 60
      ? selected
      : textFromSelectors(['main', 'article', '[class*="description"]', '[id*="description"]', 'body'], 80);
    return { title, company, jdText: jdText.slice(0, 18000), recruiterName: '', companyInfo: '' };
  };

  window.__aligncvExtractJob = () => {
    const url = window.location.href;
    const platform = detectPlatform(url);
    let data;
    if (platform === 'LinkedIn') data = extractLinkedIn();
    else if (platform === 'Naukri') data = extractNaukri();
    else if (platform === 'Indeed') data = extractIndeed();
    else data = extractGeneric();

    if (!data.jdText) {
      const selected = clean(window.getSelection?.().toString() || '');
      if (selected.length >= 40) data.jdText = selected;
    }

    const contacts = extractContactDetails(data.jdText);
    const recruiterFromJd =
      data.recruiterName ||
      (data.jdText.match(/(?:[Rr]ecruiter|[Hh]iring\s+[Mm]anager|[Cc]ontact\s+[Pp]erson|[Pp]osted\s+[Bb]y|[Rr]each\s+[Oo]ut\s+[Tt]o)[ \t]*[:\-][ \t]*([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})/)?.[1] || '');

    return {
      platform,
      url,
      title: clean(data.title).slice(0, 200),
      company: clean(data.company).slice(0, 150),
      jdText: clean(data.jdText).slice(0, 25000),
      recipientEmail: contacts.recipientEmail,
      companyEmails: contacts.companyEmails,
      recipientPhone: contacts.recipientPhone,
      companyPhones: contacts.companyPhones,
      companyWebsite: contacts.companyWebsite,
      recruiterName: clean(recruiterFromJd).slice(0, 120),
      companyInfo: clean(data.companyInfo).slice(0, 600),
      isJobDetected: Boolean(clean(data.jdText).length >= 60),
    };
  };

  window.__aligncvBadgeSearchCards = (profileSkills = []) => {
    const normalizedSkills = (Array.isArray(profileSkills) ? profileSkills : [])
      .map((s) => String(s || '').trim())
      .filter((s) => s.length >= 2)
      .slice(0, 25);
    if (!normalizedSkills.length) return 0;

    const cardSelectors = [
      'li.jobs-search-results__list-item',
      '.job-card-container',
      'article.jobTuple',
      '.srp-jobtuple-wrapper',
      '[class*="cust-job-tuple"]',
      '.job_seen_beacon',
    ];
    let badged = 0;
    const cards = document.querySelectorAll(cardSelectors.join(', '));
    cards.forEach((card) => {
      if (card.querySelector('.aligncv-match-badge')) return;
      const text = clean(card.innerText || '').toLowerCase();
      if (text.length < 25) return;
      const hits = normalizedSkills.filter((skill) => {
        const lower = skill.toLowerCase();
        if (lower.length <= 2) return new RegExp(`(^|[^a-z0-9])${lower.replace(/[+#.]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(text);
        return text.includes(lower);
      });
      if (!hits.length) return;
      const badge = document.createElement('div');
      badge.className = 'aligncv-match-badge';
      badge.textContent = `AlignCV · ${hits.slice(0, 3).join(', ')} match`;
      badge.style.cssText =
        'display:inline-flex;align-items:center;gap:4px;margin:4px 0 6px;padding:3px 9px;border-radius:999px;background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0;font-size:11px;font-weight:700;line-height:1.3;';
      card.insertBefore(badge, card.firstChild);
      badged += 1;
    });
    return badged;
  };
})();
