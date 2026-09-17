import { describe, expect, it, beforeEach } from 'vitest';

import {
  buildPageContent,
  extractPageContent,
  extractPageText,
} from '../src/lib/page-extract';

const LONG_BODY = `
  <main>
    <h1>Privacy Policy</h1>
    <p>We collect your email address and device identifiers to operate the service.</p>
    <p>We may share your information with third-party partners for marketing purposes.</p>
    <ul>
      <li>You can request deletion of your account at any time.</li>
      <li>You can opt out of marketing communications.</li>
    </ul>
  </main>
`;

describe('extractPageText', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('returns paragraph and list text as stable, whitespace-normalized lines', () => {
    document.body.innerHTML = LONG_BODY;

    const text = extractPageText(document);

    expect(text).toContain('Privacy Policy');
    expect(text).toContain('We collect your email address and device identifiers');
    expect(text).toContain('You can opt out of marketing communications.');
    expect(text).not.toMatch(/[ \t]{2,}/);
  });

  it('excludes page chrome such as nav, script, style, and footer', () => {
    document.body.innerHTML = `
      <nav>Home About Pricing</nav>
      <script>window.secret = 'ZEBRA';</script>
      <style>.x { color: red; }</style>
      <main><p>${'Policy clause text. '.repeat(20)}</p></main>
      <footer>Copyright 2026</footer>
    `;

    const text = extractPageText(document);

    expect(text).not.toContain('Home About Pricing');
    expect(text).not.toContain('window.secret');
    expect(text).not.toContain('Copyright 2026');
    expect(text).toContain('Policy clause text.');
  });

  it('prefers main over body when both exist', () => {
    document.body.innerHTML = `
      <p>Unrelated marketing copy that should not win.</p>
      <main><p>${'The real policy clause. '.repeat(20)}</p></main>
    `;

    expect(extractPageText(document)).not.toContain('Unrelated marketing copy');
  });

  it('is deterministic for the same document', () => {
    document.body.innerHTML = LONG_BODY;

    expect(extractPageText(document)).toBe(extractPageText(document));
  });
});

describe('extractPageContent', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('rejects pages without enough readable text', () => {
    document.body.innerHTML = '<main><p>Too short.</p></main>';

    expect(() => extractPageContent(document)).toThrow(/readable text/i);
  });

  it('returns url, title, and text for a usable page', () => {
    document.body.innerHTML = LONG_BODY;
    document.title = 'Privacy Policy';

    const content = extractPageContent(document);

    expect(content.title).toBe('Privacy Policy');
    expect(content.text).toContain('Privacy Policy');
  });
});

describe('buildPageContent', () => {
  it('enforces a minimum useful length', () => {
    expect(() => buildPageContent('u', 't', 'short')).toThrow();
    expect(buildPageContent('u', 't', 'x'.repeat(300)).text).toHaveLength(300);
  });
});
