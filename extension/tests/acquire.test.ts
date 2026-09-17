import { describe, expect, it, vi } from 'vitest';

import { AcquireError, acquirePolicyPage, originOf } from '../src/lib/acquire';

const LONG_HTML = `
  <html>
    <head><title>Privacy Policy</title></head>
    <body>
      <nav>Home About Pricing</nav>
      <main><p>${'We collect your personal data. '.repeat(30)}</p></main>
    </body>
  </html>
`;

const parseHtml = (html: string) => new DOMParser().parseFromString(html, 'text/html');

function fetchResponding(body: string, status = 200) {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  })) as unknown as typeof fetch;
}

describe('originOf', () => {
  it('includes protocol and host, including port', () => {
    expect(originOf('https://a.test/privacy?x=1')).toBe('https://a.test');
    expect(originOf('http://localhost:8000/p')).toBe('http://localhost:8000');
  });
});

describe('acquirePolicyPage', () => {
  it('acquires and extracts a user-selected policy page', async () => {
    const content = await acquirePolicyPage('https://other.test/privacy', {
      requestPermission: async () => true,
      fetchImpl: fetchResponding(LONG_HTML),
      parseHtml,
    });

    expect(content.url).toBe('https://other.test/privacy');
    expect(content.title).toBe('Privacy Policy');
    expect(content.text).toContain('We collect your personal data.');
    expect(content.text).not.toContain('Home About Pricing');
  });

  it('does not fetch when the origin permission is denied', async () => {
    const fetchImpl = vi.fn();

    await expect(
      acquirePolicyPage('https://other.test/privacy', {
        requestPermission: async () => false,
        fetchImpl: fetchImpl as never,
        parseHtml,
      }),
    ).rejects.toMatchObject({ code: 'permission_denied' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a non-200 response without leaking the body', async () => {
    const failure = await acquirePolicyPage('https://other.test/privacy', {
      requestPermission: async () => true,
      fetchImpl: fetchResponding('SECRET POLICY TEXT', 404),
      parseHtml,
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AcquireError);
    expect((failure as AcquireError).code).toBe('fetch_failed');
    expect((failure as AcquireError).message).not.toContain('SECRET');
  });

  it('reports a network failure distinctly', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(
      acquirePolicyPage('https://other.test/privacy', {
        requestPermission: async () => true,
        fetchImpl: fetchImpl as never,
        parseHtml,
      }),
    ).rejects.toMatchObject({ code: 'network_error' });
  });

  it('rejects a page without enough readable text', async () => {
    await expect(
      acquirePolicyPage('https://other.test/privacy', {
        requestPermission: async () => true,
        fetchImpl: fetchResponding('<html><body><p>Hi</p></body></html>'),
        parseHtml,
      }),
    ).rejects.toMatchObject({ code: 'too_short' });
  });

  it('rejects an invalid URL', async () => {
    await expect(
      acquirePolicyPage('not a url', {
        requestPermission: async () => true,
        fetchImpl: fetchResponding(LONG_HTML),
        parseHtml,
      }),
    ).rejects.toMatchObject({ code: 'invalid_url' });
  });
});
