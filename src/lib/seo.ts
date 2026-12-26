import { useEffect } from 'react';
import { OFFICIAL_BRAND_NAME, OFFICIAL_TAGLINE } from '../types.ts';

export interface SeoMetaOptions {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string;
  type?: 'website' | 'article';
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_OG_IMAGE = '/icon-192.png';

function setMetaTag(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
}

function setCanonical(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = url;
}

function setJsonLd(data: Record<string, unknown> | undefined) {
  const existing = document.head.querySelector('script[data-seo-jsonld="true"]');
  if (!data) {
    existing?.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-seo-jsonld', 'true');
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function useSeoMeta(options: SeoMetaOptions) {
  const {
    title,
    description,
    canonicalPath,
    image,
    type = 'website',
    noIndex = false,
    jsonLd,
  } = options;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const origin = window.location.origin;
    const path = canonicalPath ?? window.location.pathname;
    const canonicalUrl = `${origin}${path}`;
    const fullImage = image
      ? image.startsWith('http') || image.startsWith('data:')
        ? image
        : `${origin}${image}`
      : `${origin}${DEFAULT_OG_IMAGE}`;

    document.title = title;
    setMetaTag('meta[name="description"]', { name: 'description', content: description });
    setMetaTag('meta[name="robots"]', {
      name: 'robots',
      content: noIndex ? 'noindex, nofollow' : 'index, follow',
    });

    setMetaTag('meta[property="og:type"]', { property: 'og:type', content: type });
    setMetaTag('meta[property="og:site_name"]', {
      property: 'og:site_name',
      content: OFFICIAL_BRAND_NAME,
    });
    setMetaTag('meta[property="og:title"]', { property: 'og:title', content: title });
    setMetaTag('meta[property="og:description"]', {
      property: 'og:description',
      content: description,
    });
    setMetaTag('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
    setMetaTag('meta[property="og:image"]', { property: 'og:image', content: fullImage });

    setMetaTag('meta[name="twitter:card"]', {
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    setMetaTag('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
    setMetaTag('meta[name="twitter:description"]', {
      name: 'twitter:description',
      content: description,
    });
    setMetaTag('meta[name="twitter:image"]', { name: 'twitter:image', content: fullImage });

    setCanonical(canonicalUrl);
    setJsonLd(
      jsonLd ?? {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: `${OFFICIAL_BRAND_NAME} — Writing Showcase`,
        description: OFFICIAL_TAGLINE,
        url: origin,
      },
    );
  }, [title, description, canonicalPath, image, type, noIndex, jsonLd]);
}
