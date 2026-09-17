import { policyCandidateSchema, rawLinkSchema, type PolicyCandidate, type RawLink } from './types';

/**
 * Collects candidate links from a document.
 *
 * Self-contained so it can be serialized and injected with
 * `chrome.scripting.executeScript`. Ranking is left to `rankCandidates`, which
 * is pure and testable.
 */
export function collectLinkCandidates(doc: Document = document): RawLink[] {
  const anchors = doc.querySelectorAll('a[href]');
  const out: RawLink[] = [];

  for (let index = 0; index < anchors.length; index += 1) {
    const anchor = anchors[index] as HTMLAnchorElement;
    const attribute = anchor.getAttribute('href') || '';
    if (!attribute) {
      continue;
    }

    let href = attribute;
    try {
      href = new URL(attribute, doc.baseURI).href;
    } catch {
      continue;
    }

    out.push({
      href,
      text: (anchor.textContent || '').replace(/\s+/g, ' ').trim(),
      rel: (anchor.getAttribute('rel') || '').toLowerCase(),
    });
  }

  return out;
}

const REL_HINTS = ['privacy-policy', 'terms-of-service', 'privacy', 'terms'];
const PATH_HINT = /(privacy|terms|tos|legal|eula|cookie)/i;
const TEXT_HINT = /\b(privacy|terms|conditions|tos|legal|eula|cookie)\b/i;

export function scoreCandidate(link: RawLink): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  if (REL_HINTS.some((hint) => link.rel.includes(hint))) {
    score += 5;
    reasons.push('rel');
  }
  if (PATH_HINT.test(link.href)) {
    score += 3;
    reasons.push('url');
  }
  if (TEXT_HINT.test(link.text)) {
    score += 3;
    reasons.push('text');
  }
  if (/privacy/i.test(link.href) || /privacy/i.test(link.text)) {
    score += 1;
  }
  if (/(terms|tos)/i.test(link.href) || /(terms|conditions)/i.test(link.text)) {
    score += 1;
  }

  return { score, reasons };
}

export function rankCandidates(links: RawLink[], limit = 10): PolicyCandidate[] {
  const best = new Map<string, PolicyCandidate>();

  for (const raw of links) {
    const parsed = rawLinkSchema.safeParse(raw);
    if (!parsed.success) {
      continue;
    }
    const link = parsed.data;

    let url: URL;
    try {
      url = new URL(link.href);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      continue;
    }

    const { score, reasons } = scoreCandidate(link);
    if (score === 0) {
      continue;
    }

    const key = `${url.origin}${url.pathname}${url.search}`;
    const existing = best.get(key);
    if (existing && existing.score >= score) {
      continue;
    }
    best.set(
      key,
      policyCandidateSchema.parse({
        href: key,
        text: link.text,
        rel: link.rel,
        score,
        reasons,
      }),
    );
  }

  return [...best.values()]
    .sort((a, b) => (b.score - a.score) || a.href.localeCompare(b.href))
    .slice(0, limit);
}
