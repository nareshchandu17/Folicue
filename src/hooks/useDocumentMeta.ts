import { useEffect } from 'react';
import type { NavigationTab } from '../components/Sidebar';
import { DEFAULT_SEO, PAGES } from '../seo/pages';

const TAB_TO_PATH: Record<NavigationTab, string> = {
  home: '/',
  identify: '/identify',
  diagnose: '/diagnose',
  garden: '/garden',
  calendar: '/calendar',
  reminders: '/reminders',
  chat: '/chat',
  guide: '/guide',
  community: '/community',
  shop: '/shop',
  profile: '/profile',
  pricing: '/pricing',
  privacy: '/privacy',
  terms: '/terms',
  'refund-policy': '/refund-policy',
  'cookie-policy': '/cookie-policy',
  'community-guidelines': '/community-guidelines',
  about: '/about',
};

const PUBLIC_TABS = new Set<NavigationTab>([
  'pricing',
  'privacy',
  'terms',
  'refund-policy',
  'cookie-policy',
  'community-guidelines',
  'about',
]);

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function useDocumentMeta(options: {
  activeTab: NavigationTab;
  isAuthenticated: boolean;
  isNotFound: boolean;
  activePlantName?: string | null;
}): void {
  const { activeTab, isAuthenticated, isNotFound, activePlantName } = options;

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    let path: string;
    if (isNotFound) {
      path = '/404';
    } else if (!isAuthenticated && !PUBLIC_TABS.has(activeTab)) {
      path = '/';
    } else {
      path = TAB_TO_PATH[activeTab] || '/';
    }

    const baseEntry = PAGES[path] || DEFAULT_SEO;
    let title = baseEntry.title;
    let description = baseEntry.description;

    if (!isNotFound && isAuthenticated && activeTab === 'home' && activePlantName) {
      title = `Folicue – ${activePlantName}`;
      description = `View health score, watering tips, and local weather guidance for ${activePlantName} on Folicue.`;
    }

    const origin = window.location.origin;
    const canonicalUrl = `${origin}${path}`;
    const imageUrl = `${origin}${baseEntry.imagePath || DEFAULT_SEO.imagePath}`;

    document.title = title;
    upsertMetaTag('name', 'description', description);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', imageUrl);
    upsertMetaTag('property', 'og:image:alt', title);
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
    upsertMetaTag('name', 'twitter:image', imageUrl);
    upsertCanonicalLink(canonicalUrl);
  }, [activeTab, isAuthenticated, isNotFound, activePlantName]);
}
