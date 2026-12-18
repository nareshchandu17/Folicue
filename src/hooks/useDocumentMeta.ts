import { useEffect } from 'react';
import type { NavigationTab } from '../components/Sidebar';

interface PageMetaConfig {
  title: string;
  description: string;
  path: string;
}

const TAB_META: Record<NavigationTab, PageMetaConfig> = {
  home: {
    title: 'Folicue - Plant Overview',
    description: 'Check your plant health score, watering tips, and local weather alerts in one place.',
    path: '/',
  },
  identify: {
    title: 'Folicue - Plant Scanner',
    description: 'Snap a photo to identify any houseplant, herb, or garden plant in seconds with Folicue AI.',
    path: '/identify',
  },
  diagnose: {
    title: 'Folicue - Disease Check',
    description: 'Upload a leaf photo to check for pests, rot, or nutrient issues and get a simple recovery plan.',
    path: '/diagnose',
  },
  garden: {
    title: 'Folicue - My Plants',
    description: 'View all your saved houseplants, track leaf health over time, and organize your garden.',
    path: '/garden',
  },
  calendar: {
    title: 'Folicue - Care Planner',
    description: 'Plan watering, misting, pruning, and feeding tasks with 1-click Google Calendar sync.',
    path: '/calendar',
  },
  reminders: {
    title: 'Folicue - Care Reminders',
    description: 'Set custom watering and misting reminders tailored to your plants and local timezone.',
    path: '/reminders',
  },
  chat: {
    title: 'Folicue - Ask Sage',
    description: 'Chat with Sage, your friendly Folicue plant care helper, with context from your saved plants.',
    path: '/chat',
  },
  guide: {
    title: 'Folicue - Plant Care Guide',
    description: 'Browse light, water, soil, and humidity guides for popular indoor and outdoor plants.',
    path: '/guide',
  },
  community: {
    title: 'Folicue - Community',
    description: 'Ask plant care questions, share recovery wins, and browse tips from fellow plant owners.',
    path: '/community',
  },
  shop: {
    title: 'Folicue - Plant Care Shop',
    description: 'Explore curated organic fertilizers, moisture meters, pruners, and breathable pots.',
    path: '/shop',
  },
  profile: {
    title: 'Folicue - Profile & Settings',
    description: 'Manage your Folicue account, care preferences, notifications, and billing receipts.',
    path: '/profile',
  },
  pricing: {
    title: 'Folicue - Pricing',
    description: 'Start free with Seed, upgrade to Grower for ₹199/month, or run your plant shop with Nursery.',
    path: '/pricing',
  },
};

const LANDING_META: PageMetaConfig = {
  title: 'Folicue - Smart Plant Care & Disease Help',
  description: 'Identify plants, spot leaf diseases early, and get simple daily care advice.',
  path: '/',
};

const NOT_FOUND_META: PageMetaConfig = {
  title: 'Folicue - 404 Page Not Found',
  description: 'The page you were looking for could not be found. Return to your Folicue garden.',
  path: '/404',
};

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

    let meta: PageMetaConfig;
    if (isNotFound) {
      meta = NOT_FOUND_META;
    } else if (!isAuthenticated && activeTab !== 'pricing') {
      meta = LANDING_META;
    } else {
      meta = TAB_META[activeTab] || TAB_META.home;
      if (activeTab === 'home' && activePlantName) {
        meta = {
          ...meta,
          title: `Folicue - ${activePlantName}`,
          description: `View health score, watering tips, and local weather guidance for ${activePlantName} on Folicue.`,
        };
      }
    }

    const canonicalUrl = `${window.location.origin}${meta.path}`;

    document.title = meta.title;
    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag('property', 'og:title', meta.title);
    upsertMetaTag('property', 'og:description', meta.description);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('name', 'twitter:title', meta.title);
    upsertMetaTag('name', 'twitter:description', meta.description);
    upsertCanonicalLink(canonicalUrl);
  }, [activeTab, isAuthenticated, isNotFound, activePlantName]);
}
