import { beforeEach, describe, expect, it } from 'vitest';

import { collectLinkCandidates, rankCandidates, scoreCandidate } from '../src/lib/discover';
import type { RawLink } from '../src/lib/types';

function link(href: string, text = '', rel = ''): RawLink {
  return { href, text, rel };
}

describe('scoreCandidate', () => {
  it('ranks rel="privacy-policy" above a plain keyword link', () => {
    const withRel = scoreCandidate(link('https://a.test/x', 'Legal', 'privacy-policy'));
    const keywordOnly = scoreCandidate(link('https://a.test/privacy', 'Privacy'));
    expect(withRel.score).toBeGreaterThan(keywordOnly.score);
  });

  it('scores a terms link from its text', () => {
    expect(scoreCandidate(link('https://a.test/x', 'Terms of Service')).score).toBeGreaterThan(0);
  });

  it('ignores unrelated links', () => {
    expect(scoreCandidate(link('https://a.test/pricing', 'Pricing')).score).toBe(0);
  });
});

describe('rankCandidates', () => {
  const links: RawLink[] = [
    link('https://a.test/pricing', 'Pricing'),
    link('https://a.test/about', 'About us'),
    link('https://a.test/legal/privacy', 'Privacy Policy'),
    link('https://a.test/tos', 'Terms of Service'),
    link('https://a.test/legal/privacy#section-2', 'Privacy Policy', 'privacy-policy'),
  ];

  it('returns only policy-like links, best first, deduped by fragment', () => {
    const ranked = rankCandidates(links);
    expect(ranked.map((candidate) => candidate.href)).toEqual([
      'https://a.test/legal/privacy',
      'https://a.test/tos',
    ]);
    expect(ranked[0].reasons).toContain('rel');
  });

  it('returns an empty list when nothing looks like a policy', () => {
    expect(rankCandidates([link('https://a.test/pricing', 'Pricing')])).toEqual([]);
  });

  it('rejects non-http schemes', () => {
    expect(
      rankCandidates([
        link('javascript:void(0)', 'Privacy Policy'),
        link('mailto:legal@a.test', 'Privacy'),
        link('tel:+10000000000', 'Terms'),
      ]),
    ).toEqual([]);
  });

  it('is deterministic regardless of input order', () => {
    const forward = rankCandidates(links).map((candidate) => candidate.href);
    const reversed = rankCandidates([...links].reverse()).map((candidate) => candidate.href);
    expect(reversed).toEqual(forward);
  });

  it('caps the number of candidates', () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      link(`https://a.test/privacy/${index}`, 'Privacy Policy'),
    );
    expect(rankCandidates(many, 5)).toHaveLength(5);
  });
});

describe('collectLinkCandidates', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('collects absolute hrefs, link text, and rel attributes', () => {
    document.body.innerHTML = `
      <a href="https://a.test/privacy" rel="privacy-policy">Privacy Policy</a>
      <a href="https://a.test/tos">Terms   of
        Service</a>
    `;

    const links = collectLinkCandidates(document);

    expect(links).toHaveLength(2);
    expect(links[0]).toMatchObject({
      href: 'https://a.test/privacy',
      text: 'Privacy Policy',
      rel: 'privacy-policy',
    });
    expect(links[1].text).toBe('Terms of Service');
  });
});
