import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildPageContent, extractPageText } from '../src/lib/page-extract';

function fixture(name: string): Document {
  const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('nested legal markup', () => {
  const text = extractPageText(fixture('nested-legal.html'));

  it('preserves heading and clause order', () => {
    const order = [
      'Privacy Policy',
      '1. Information We Collect',
      'Account data',
      'Name and email',
      'Billing address',
      'Usage data',
      '2. How We Use Information',
      'We may share your information with third-party partners for marketing purposes.',
    ];
    const positions = order.map((fragment) => text.indexOf(fragment));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('preserves inline text inside strong and em tags', () => {
    expect(text).toContain('We collect your email address and device identifiers.');
  });

  it('emits plain text with no markup', () => {
    expect(text).not.toContain('<');
    expect(text).not.toContain('>');
  });

  it('drops nav and footer chrome', () => {
    expect(text).not.toContain('Home Pricing Login');
    expect(text).not.toContain('Copyright 2026');
  });
});

describe('noisy pages', () => {
  const text = extractPageText(fixture('noisy-page.html'));

  it('keeps the policy body', () => {
    expect(text).toContain('You agree to mandatory binding arbitration for all disputes.');
    expect(text).toContain('We may modify these terms at any time without notice.');
  });

  it('drops header, nav, dialog, script, aside, form, and footer', () => {
    expect(text).not.toContain('Acme Corp — Products, Pricing, Careers');
    expect(text).not.toContain('Home About Contact');
    expect(text).not.toContain('Accept all cookies');
    expect(text).not.toContain('ZEBRA_TRACKER');
    expect(text).not.toContain('Related articles');
    expect(text).not.toContain('Copyright 2026 Acme Corp');
  });
});

describe('article-like policies', () => {
  const text = extractPageText(fixture('article-like.html'));

  it('selects the article over surrounding page furniture', () => {
    expect(text).toContain('We do not sell your personal information to third parties.');
    expect(text).not.toContain('Trending stories');
    expect(text).not.toContain('More from Acme');
  });
});

describe('offset stability', () => {
  it('is deterministic and its offsets resolve against the exact string', () => {
    const document_ = fixture('nested-legal.html');
    const first = extractPageText(document_);
    const second = extractPageText(document_);

    expect(second).toBe(first);

    const quote = 'We may share your information with third-party partners for marketing purposes.';
    const offset = first.indexOf(quote);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(first.slice(offset, offset + quote.length)).toBe(quote);
    expect(second.indexOf(quote)).toBe(offset);
  });
});

describe('minimum useful length', () => {
  it('rejects a page whose extraction is implausibly short', () => {
    const parsed = new DOMParser().parseFromString(
      '<html><body><main><p>Hi.</p></main></body></html>',
      'text/html',
    );
    const text = extractPageText(parsed);

    expect(() => buildPageContent('https://a.test', 't', text)).toThrow(/readable text/i);
  });
});
