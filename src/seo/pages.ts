export interface PageSeoEntry {
  title: string;
  description: string;
  imagePath?: string;
}

export interface ResolvedPageSeo {
  title: string;
  description: string;
  image: string;
  url: string;
  path: string;
}

export const DEFAULT_SITE_URL = 'https://folicue.com';

export const DEFAULT_SEO: Required<PageSeoEntry> = {
  title: 'Folicue – AI-powered plant care',
  description: 'Spot problems early. Grow healthier plants.',
  imagePath: '/og-image.png',
};

export const PAGES: Record<string, PageSeoEntry> = {
  '/': {
    title: 'Folicue – AI-powered plant care',
    description: 'Spot problems early. Grow healthier plants.',
  },
  '/identify': {
    title: 'Folicue – Plant Scanner',
    description: 'Snap a photo to identify any houseplant, herb, or garden plant in seconds with Folicue AI.',
  },
  '/diagnose': {
    title: 'Folicue – Disease Check',
    description: 'Upload a leaf photo to spot pests, rot, or nutrient issues early and get a clear recovery plan.',
  },
  '/garden': {
    title: 'Folicue – My Plants',
    description: 'View all your saved houseplants, track leaf health over time, and organize your garden.',
  },
  '/calendar': {
    title: 'Folicue – Care Planner',
    description: 'Plan watering, misting, pruning, and feeding tasks with 1-click Google Calendar sync.',
  },
  '/reminders': {
    title: 'Folicue – Care Reminders',
    description: 'Set custom watering and misting reminders tailored to your plants and local timezone.',
  },
  '/chat': {
    title: 'Folicue – Ask Sage',
    description: 'Chat with Sage, your friendly Folicue plant care helper, with context from your saved plants.',
  },
  '/guide': {
    title: 'Folicue – Plant Care Guide',
    description: 'Browse light, water, soil, and humidity guides for popular indoor and outdoor plants.',
  },
  '/community': {
    title: 'Folicue – Community',
    description: 'Ask plant care questions, share recovery wins, and browse tips from fellow plant owners.',
  },
  '/shop': {
    title: 'Folicue – Plant Care Shop',
    description: 'Explore curated organic fertilizers, moisture meters, pruners, and breathable pots.',
  },
  '/profile': {
    title: 'Folicue – Profile & Settings',
    description: 'Manage your Folicue account, care preferences, notifications, and billing receipts.',
  },
  '/pricing': {
    title: 'Folicue – Pricing',
    description: 'Start free with Seed, upgrade to Grower for ₹199/month, or run your plant shop with Nursery.',
  },
  '/privacy': {
    title: 'Folicue – Privacy Policy',
    description: 'Learn how Folicue collects, stores, processes, and deletes your plant care and account data.',
  },
  '/terms': {
    title: 'Folicue – Terms & Conditions',
    description: 'Read Folicue’s terms of service, community guidelines, content ownership, and AI guidance disclaimers.',
  },
  '/refund-policy': {
    title: 'Folicue – Refund & Cancellation Policy',
    description: 'Understand 1-click subscription cancellation, refund eligibility, and Razorpay payout timelines.',
  },
  '/cookie-policy': {
    title: 'Folicue – Cookie & Storage Policy',
    description: 'See exactly what browser storage Folicue uses for sign-in sessions and optional analytics.',
  },
  '/community-guidelines': {
    title: 'Folicue – Community Guidelines',
    description: 'Read Folicue Community Sanctuary rules, reporting, moderation, and content removal policies.',
  },
  '/about': {
    title: 'Folicue – Contact Us & Licenses',
    description: 'Contact Folicue support or grievance redressal and review open-source font and icon licenses.',
  },
  '/404': {
    title: 'Folicue – Page Not Found',
    description: 'The page you were looking for could not be found. Return to your Folicue garden.',
  },
};

export function normalizeSiteUrl(siteUrl?: string): string {
  const raw = (siteUrl || '').trim();
  if (!raw) return DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, '');
}

export function resolvePageSeo(pathname: string, siteUrl?: string): ResolvedPageSeo {
  const cleanPath = pathname && pathname.startsWith('/') ? pathname : '/';
  const normalizedPath = cleanPath.length > 1 ? cleanPath.replace(/\/+$/, '') : cleanPath;
  const baseUrl = normalizeSiteUrl(siteUrl);
  const entry = PAGES[normalizedPath] || DEFAULT_SEO;
  const imagePath = entry.imagePath || DEFAULT_SEO.imagePath;

  return {
    title: entry.title,
    description: entry.description,
    image: imagePath.startsWith('http') ? imagePath : `${baseUrl}${imagePath}`,
    url: `${baseUrl}${normalizedPath}`,
    path: normalizedPath,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function injectSeoIntoHtml(html: string, pathname: string, siteUrl?: string): string {
  const seo = resolvePageSeo(pathname, siteUrl);
  const safeTitleText = escapeHtmlText(seo.title);
  const safeTitleAttr = escapeHtmlAttr(seo.title);
  const safeDescAttr = escapeHtmlAttr(seo.description);
  const safeImageAttr = escapeHtmlAttr(seo.image);
  const safeUrlAttr = escapeHtmlAttr(seo.url);

  return html
    .replace(/<title>.*?<\/title>/i, `<title>${safeTitleText}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${safeDescAttr}$2`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/i, `$1${safeUrlAttr}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${safeTitleAttr}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${safeDescAttr}$2`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${safeUrlAttr}$2`)
    .replace(/(<meta\s+property="og:image"\s+content=")[^"]*(")/i, `$1${safeImageAttr}$2`)
    .replace(/(<meta\s+property="og:image:alt"\s+content=")[^"]*(")/i, `$1${safeTitleAttr}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${safeTitleAttr}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${safeDescAttr}$2`)
    .replace(/(<meta\s+name="twitter:image"\s+content=")[^"]*(")/i, `$1${safeImageAttr}$2`);
}
