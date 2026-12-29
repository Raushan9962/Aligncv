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
    if (host.includes('foundit.')) return 'Foundit';
    if (host.includes('glassdoor.')) return 'Glassdoor';
    if (host.includes('wellfound.com')) return 'Wellfound';
    if (host.includes('instahyre.com')) return 'Instahyre';
    if (host.includes('hirist.')) return 'Hirist';
    if (host.includes('cutshort.io')) return 'Cutshort';
    if (host.includes('internshala.com')) return 'Internshala';
    if (host.includes('greenhouse.io')) return 'Greenhouse';
    if (host.includes('lever.co')) return 'Lever';
    if (host.includes('ashbyhq.com')) return 'Ashby';
    return 'Career page';
  };

  const IGNORED_EMAIL_DOMAINS = [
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
    'greenhouse.io',
    'lever.co',
    'ashbyhq.com',
    'workday.com',
    'myworkdayjobs.com',
    'smartrecruiters.com',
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
    const unwrapRedirect = (rawHref) => {
      try {
        const u = new URL(rawHref);
        if (u.hostname.includes('linkedin.com') && u.pathname.includes('/redir/')) {
          return u.searchParams.get('url') || rawHref;
        }
      } catch {
        /* ignore */
      }
      return rawHref;
    };
    const links = Array.from(document.querySelectorAll('a[href^="http"]'));
    for (const anchor of links) {
      const href = unwrapRedirect(anchor.getAttribute('href') || '');
      const label = clean(anchor.textContent || anchor.getAttribute('aria-label') || '').toLowerCase();
      const cls = String(anchor.className || '').toLowerCase();
      const isPortal = /(linkedin\.com|naukri\.com|indeed\.|glassdoor\.|foundit\.|wellfound\.com|instahyre\.com|hirist\.|cutshort\.io|internshala\.com|remotive\.com|arbeitnow\.com|shine\.com|timesjobs\.com|apna\.co|greenhouse\.io|lever\.co|ashbyhq\.com|workday\.com|myworkdayjobs\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|apple\.com\/app|play\.google\.com)/i.test(href);
      if (isPortal) continue;
      if (
        label.includes('website') ||
        label.includes('company site') ||
        label.includes('visit') ||
        label.includes('apply') ||
        cls.includes('apply') ||
        Boolean(anchor.closest('.jobs-company__box, .job-details-jobs-unified-top-card__container--two-pane, .job-details'))
      ) {
        companyWebsite = href;
        break;
      }
    }

    const phones = [];
    const seenPhones = new Set();
    const addPhone = (raw, explicit = false) => {
      const cleaned = String(raw || '').replace(/[^\d+\s().-]/g, '').trim();
      const digits = cleaned.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 13) return;
      if (digits === '2147483647') return;
      if (/^(?:19|20)\d{2}/.test(digits) && digits.length === 10) return;
      if (/^(\d)\1{6,}$/.test(digits)) return;
      const hasSeparatorOrPlus = /[+\s().-]/.test(cleaned);
      if (!explicit && !hasSeparatorOrPlus && !/^[6-9]\d{9}$/.test(digits)) return;
      const tail10 = digits.slice(-10);
      if (!seenPhones.has(tail10)) {
        seenPhones.add(tail10);
        phones.push(cleaned.slice(0, 20));
      }
    };

    document.querySelectorAll('a[href^="tel:"]').forEach((link) => {
      addPhone((link.getAttribute('href') || '').replace(/^tel:/i, '').split('?')[0], true);
    });

    const ctxPhoneRegex = /(?:phone|tel|telephone|mobile|mob|call|whatsapp|contact)\s*[:\-]?\s*(\+?\d[\d\s().\-]{8,18}\d)/gi;
    for (const src of [String(jdText || ''), bodySample]) {
      let m;
      while ((m = ctxPhoneRegex.exec(src)) !== null) {
        addPhone(m[1], true);
      }
    }

    const fmtPhoneRegex = /(?:\+\d{1,3}[\s.-]?|\(\d{3,5}\)[\s.-]?)\d{2,5}[\s.-]?\d{3,5}(?:[\s.-]?\d{2,5})?|\b\d{3,5}[\s.-]\d{3,5}[\s.-]?\d{3,5}\b/g;
    (String(jdText || '').match(fmtPhoneRegex) || []).forEach((p) => addPhone(p, false));
    (bodySample.match(fmtPhoneRegex) || []).forEach((p) => addPhone(p, false));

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
      '.job-details-jobs-unified-top-card__job-title a',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title h1',
      '.jobs-unified-top-card__job-title',
      '.artdeco-entity-lockup__title',
      '.t-24.t-bold',
      'h1.t-24',
      '.top-card-layout__title',
      '.scaffold-layout__detail h1',
      '.jobs-search__job-details--container h1',
      '.jobs-search__job-details--container h2',
      'main h1',
    ]);
    const company = textFromSelectors([
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name a',
      '.jobs-unified-top-card__company-name',
      '.job-details-jobs-unified-top-card__primary-description-container a',
      '.artdeco-entity-lockup__subtitle',
      '.topcard__org-name-link',
    ]);
    const jdText = textFromSelectors(
      [
        '#job-details',
        '.jobs-description__container',
        '.jobs-description__content .jobs-box__html-content',
        '.jobs-description-content__text',
        '.jobs-description__content',
        '.job-details-about-the-job-module__description',
        '[data-testid="expandable-text-box"]',
        '.jobs-box__html-content',
        '.show-more-less-html__markup',
        '.jobs-description',
        '.jobs-search__job-details--container article',
        '.scaffold-layout__detail article',
        '.jobs-search__job-details--container',
        '.scaffold-layout__detail',
      ],
      60,
    );
    const recruiterName = textFromSelectors([
      '.hirer-card__hirer-information strong',
      '.hirer-card__hirer-information .jobs-poster__name',
      '.jobs-poster__name',
      '.hirer-card__hirer-information a',
    ]);
    const recruiterDesignation = textFromSelectors([
      '.hirer-card__hirer-information .text-body-small',
      '.hirer-card__hirer-information .hirer-card__connection-degree',
      '.jobs-poster__headline',
    ]);
    const location = textFromSelectors([
      '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
      '.job-details-jobs-unified-top-card__bullet',
      '.jobs-unified-top-card__bullet',
      '.topcard__flavor--bullet',
    ]);
    const companyInfo = textFromSelectors(
      [
        '.jobs-company__company-description',
        '.jobs-company__box',
      ],
      25,
    );
    return { title, company, location, jdText, recruiterName, recruiterDesignation, companyInfo };
  };

  const extractNaukri = () => {
    const isDetailUrl = /job-listings|\/jd\//i.test(window.location.pathname || '');
    const title = textFromSelectors([
      'h1[class*="jd-header-title"]',
      '.styles_jd-header-title__rZwM1',
      '.jd-header-title',
      '[class*="jd-header"] h1',
      ...(isDetailUrl ? ['main h1', 'h1'] : []),
    ]);
    const company = textFromSelectors([
      'div[class*="jd-header-comp-name"] a',
      '.styles_jd-header-comp-name__MvqAI a',
      '.jd-header-comp-name a',
      'div[class*="jd-header-comp-name"]',
      '[class*="comp-name"] a',
    ]);
    const jdText = textFromSelectors(
      [
        'section[class*="job-desc-container"]',
        'div[class*="JDC__dang-inner-html"]',
        'div[class*="dang-inner-html"]',
        '[class*="styles_JDC"]',
        '[class*="styles_job-desc"]',
        '.job-desc',
        'section.job-desc',
        '[class*="job-desc"]',
        ...(isDetailUrl ? ['main'] : []),
      ],
      60,
    );
    const recruiterName = textFromSelectors([
      '[class*="recruiter-name"]',
      '[class*="hr-name"]',
    ]);
    const location = textFromSelectors([
      '[class*="jhc__location"]',
      '[class*="jd-header-loc"]',
      '.loc',
    ]);
    const companyInfo = textFromSelectors(
      [
        'section[class*="about-company"]',
        '[class*="about-company"]',
        '[class*="comp-info"]',
      ],
      25,
    );
    return { title, company, location, jdText, recruiterName, recruiterDesignation: '', companyInfo };
  };

  const extractIndeed = () => {
    const title = textFromSelectors([
      'h1[data-testid="jobsearch-JobInfoHeader-title"]',
      'h2[data-testid="jobsearch-JobInfoHeader-title"]',
      'h1.jobsearch-JobInfoHeader-title',
      '.jobsearch-JobInfoHeader-title span',
      '[data-testid="simpler-jobTitle"]',
      'h1',
    ]);
    const company = textFromSelectors([
      '[data-testid="inlineHeader-companyName"] a',
      '[data-testid="inlineHeader-companyName"]',
      '[data-company-name="true"]',
      '.jobsearch-InlineCompanyRating a',
    ]);
    const isDetailUrl = /viewjob|jk=/i.test(window.location.href || '');
    const jdText = textFromSelectors(
      [
        '#jobDescriptionText',
        '.jobsearch-jobDescriptionText',
        '[id*="jobDescription"]',
        '.jobsearch-ViewJobLayout-jobDisplay',
        ...(isDetailUrl ? ['main'] : []),
      ],
      60,
    );
    const location = textFromSelectors([
      '[data-testid="inlineHeader-companyLocation"]',
      '[data-testid="job-location"]',
      '.jobsearch-JobInfoHeader-subtitle',
    ]);
    const companyInfo = textFromSelectors(
      [
        '[data-testid="companyInfo-description"]',
        '.jobsearch-CompanyInfoContainer',
      ],
      25,
    );
    return { title: title.replace(/\s*-\s*job post$/i, '').trim(), company, location, jdText, recruiterName: '', recruiterDesignation: '', companyInfo };
  };

  const JOB_PAGE_SIGNAL_RE = /\b(hiring|responsibilities|requirements|qualifications|experience|skills|apply now|full stack|developer|engineer|analyst|manager|designer|recruiter|job description|what you'll do)\b/i;

  const extractGeneric = () => {
    const selected = clean(window.getSelection?.().toString() || '');
    const title = textFromSelectors(['h1', '[class*="job-title"]', '[data-automation-id="jobPostingHeader"]'], 2);
    const company = textFromSelectors(['meta[property="og:site_name"]', '[class*="company"]', 'header strong'], 2);
    const jdText = selected.length >= 60
      ? selected
      : textFromSelectors(
          [
            '#job-details',
            '[class*="job-description"]',
            '[id*="job-description"]',
            '[data-automation-id="jobPostingDescription"]',
            'article',
            'main',
            '[class*="description"]',
            '[id*="description"]',
            'body',
          ],
          60,
        );
    const hasJobSignals = selected.length >= 60 || (jdText.length >= 60 && JOB_PAGE_SIGNAL_RE.test(`${title} ${jdText.slice(0, 2500)}`));
    return { title, company, jdText: hasJobSignals ? jdText.slice(0, 18000) : '', recruiterName: '', companyInfo: '' };
  };

  const extractPortalFallback = (platform) => {
    const title = textFromSelectors([
      '.app-title',
      '.posting-headline h2',
      '[data-test="job-title"]',
      '[class*="job-title"]',
      '[class*="role-title"]',
      'h1',
    ]);
    const company = textFromSelectors([
      '.company-name',
      '.posting-categories .location',
      '[data-test="employer-name"]',
      '[class*="company-name"]',
      'meta[property="og:site_name"]',
      'header strong',
    ]);
    const jdText = textFromSelectors(
      [
        '#content',
        '.posting-page',
        '[data-test="jobDescription"]',
        '[class*="job-description"]',
        '[class*="jobDescription"]',
        '[class*="description"]',
        'main',
        'article',
      ],
      60,
    );
    const companyInfo = textFromSelectors(['[class*="about-company"]', '[class*="company-info"]'], 25);
    return {
      title: title || (platform ? '' : ''),
      company,
      jdText: jdText.slice(0, 20000),
      recruiterName: '',
      companyInfo,
    };
  };

  window.__aligncvExtractJob = () => {
    const url = window.location.href;
    const platform = detectPlatform(url);
    let data;
    if (platform === 'LinkedIn') data = extractLinkedIn();
    else if (platform === 'Naukri') data = extractNaukri();
    else if (platform === 'Indeed') data = extractIndeed();
    else if (platform !== 'Career page') data = extractPortalFallback(platform);
    else data = extractGeneric();

    if (!data.jdText) {
      const selected = clean(window.getSelection?.().toString() || '');
      if (selected.length >= 40) data.jdText = selected;
    }

    const contacts = extractContactDetails(data.jdText);
    const recruiterFromJd =
      data.recruiterName ||
      (data.jdText.match(/(?:[Rr]ecruiter|[Hh]iring\s+[Mm]anager|[Cc]ontact\s+[Pp]erson|[Pp]osted\s+[Bb]y|[Rr]each\s+[Oo]ut\s+[Tt]o)[ \t]*[:\-][ \t]*([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})/)?.[1] || '');

    const applicationMethod = contacts.recipientEmail
      ? 'direct_email'
      : contacts.companyWebsite
        ? 'company_ats'
        : 'portal_apply';

    return {
      platform,
      url,
      title: clean(data.title).slice(0, 200),
      company: clean(data.company).slice(0, 150),
      location: clean(data.location || '').slice(0, 120),
      jdText: clean(data.jdText).slice(0, 25000),
      recipientEmail: contacts.recipientEmail,
      companyEmails: contacts.companyEmails,
      recipientPhone: contacts.recipientPhone,
      companyPhones: contacts.companyPhones,
      companyWebsite: contacts.companyWebsite,
      recruiterName: clean(recruiterFromJd).slice(0, 120),
      recruiterDesignation: clean(data.recruiterDesignation || '').slice(0, 120),
      applicationMethod,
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
      '.cust-job-tuple',
      '.job_seen_beacon',
    ];
    let badged = 0;
    const cards = document.querySelectorAll(cardSelectors.join(', '));
    cards.forEach((card) => {
      if (
        card.getAttribute('data-aligncv-badged') === '1' ||
        card.closest('[data-aligncv-badged="1"]') ||
        card.querySelector('.aligncv-match-badge')
      ) {
        return;
      }
      const text = clean(card.innerText || '').toLowerCase();
      if (text.length < 25) return;
      const hits = normalizedSkills.filter((skill) => {
        const lower = skill.toLowerCase();
        if (lower.length <= 2) return new RegExp(`(^|[^a-z0-9])${lower.replace(/[+#.]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(text);
        return text.includes(lower);
      });
      if (!hits.length) return;
      card.setAttribute('data-aligncv-badged', '1');
      const badge = document.createElement('div');
      badge.className = 'aligncv-match-badge';
      badge.textContent = `AlignCV · ${hits.slice(0, 3).join(', ')} match`;
      badge.style.cssText =
        'display:inline-flex;align-items:center;gap:4px;margin:4px 0 6px;padding:3px 9px;border-radius:999px;background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0;font-size:11px;font-weight:700;line-height:1.3;';
      card.insertBefore(badge, card.firstChild);
      badged += 1;
    });
    return document.querySelectorAll('.aligncv-match-badge').length;
  };

  window.__aligncvExtractFromHtml = (htmlString, pageUrl) => {
    const raw = String(htmlString || '');
    if (!raw || /captcha|verify you are human|cloudflare|access denied|sign in to/i.test(raw.slice(0, 6000))) {
      return null;
    }
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const qText = (sels, min = 1) => {
      for (const s of sels) {
        for (const el of doc.querySelectorAll(s)) {
          const val = clean(el.textContent || '');
          if (val.length >= min) return val;
        }
      }
      return '';
    };
    const title = qText([
      'h1[class*="jd-header-title"]',
      '.styles_jd-header-title__rZwM1',
      '.jd-header-title',
      'h1[data-testid="jobsearch-JobInfoHeader-title"]',
      '.app-title',
      'h1',
    ]);
    const company = qText([
      'div[class*="jd-header-comp-name"] a',
      '.styles_jd-header-comp-name__MvqAI a',
      '[data-testid="inlineHeader-companyName"]',
      '.company-name',
      'meta[property="og:site_name"]',
    ]);
    const jdText = qText(
      [
        'section[class*="job-desc-container"]',
        'div[class*="JDC__dang-inner-html"]',
        '[class*="styles_JDC"]',
        '[class*="styles_job-desc"]',
        '.job-desc',
        '#jobDescriptionText',
        '#job-details',
        '#content',
        'article',
        'main',
      ],
      60,
    );
    const mailtos = Array.from(doc.querySelectorAll('a[href^="mailto:"]'))
      .map((a) => (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0].toLowerCase())
      .filter(isUsefulEmail);
    const tels = Array.from(doc.querySelectorAll('a[href^="tel:"]')).map((a) =>
      (a.getAttribute('href') || '').replace(/^tel:/i, '').split('?')[0].trim(),
    );
    return {
      platform: detectPlatform(pageUrl),
      url: pageUrl,
      title: title.slice(0, 200),
      company: company.slice(0, 150),
      jdText: jdText.slice(0, 25000),
      recipientEmail: mailtos[0] || '',
      recipientPhone: tels[0] || '',
      companyWebsite: '',
    };
  };

  window.__aligncvListVisibleCards = async (maxCards = 30, shouldScroll = false) => {
    if (shouldScroll) {
      const scroller =
        document.querySelector('.jobs-search-results-list, .scaffold-layout__list, main') || document.scrollingElement;
      if (scroller) {
        const startTop = scroller.scrollTop;
        for (let step = 0; step < 3; step += 1) {
          scroller.scrollTop += 700;
          await new Promise((r) => setTimeout(r, 250));
        }
        scroller.scrollTop = startTop;
      }
    }
    const selectors = [
      'li.jobs-search-results__list-item',
      '.scaffold-layout__list-item',
      '.job-card-container',
      '.srp-jobtuple-wrapper',
      'article.jobTuple',
      '.cust-job-tuple',
      '.job_seen_beacon',
      '.tapItem',
    ];
    const nodes = Array.from(document.querySelectorAll(selectors.join(', ')));
    const results = [];
    const seenNodes = new Set();
    let idx = 0;

    for (const node of nodes) {
      if (results.length >= maxCards) break;
      const hasAncestorInList = Array.from(seenNodes).some((parent) => parent.contains(node) || node.contains(parent));
      if (hasAncestorInList) continue;
      const text = clean(node.innerText || '');
      if (text.length < 20) continue;

      seenNodes.add(node);
      idx += 1;
      node.setAttribute('data-aligncv-card-idx', String(idx));
      const link = node.querySelector('a[href*="/jobs/view"], a[href*="job-listings"], a[href*="viewjob"], a.title, a');
      const titleEl = node.querySelector('h1, h2, h3, .job-card-list__title, .artdeco-entity-lockup__title, a.title');
      const compEl = node.querySelector('.artdeco-entity-lockup__subtitle, .comp-name, [class*="companyName"]');
      const href = link?.getAttribute('href') || '';
      const absUrl = href
        ? href.startsWith('http')
          ? href
          : `${window.location.origin}${href.startsWith('/') ? '' : '/'}${href}`
        : window.location.href;

      results.push({
        idx,
        title: clean(titleEl?.innerText || text.split('\n')[0] || '').slice(0, 140),
        company: clean(compEl?.innerText || '').slice(0, 100),
        url: absUrl,
        snippet: text.slice(0, 1800),
      });
    }
    return results;
  };
})();
