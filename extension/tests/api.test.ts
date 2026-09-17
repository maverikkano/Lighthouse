import { describe, expect, it, vi } from 'vitest';

import { AnalyzeError, analyzePolicy } from '../src/lib/api';

const REQUEST = { url: 'https://example.com/privacy', title: 'Privacy', text: 'policy text' };

const VALID_RESPONSE = {
  url: 'https://example.com/privacy',
  analyzed_at: '2026-09-17T00:00:00Z',
  cached: false,
  risk_score: 35,
  findings: [
    {
      category: 'third_party_sharing',
      quote: 'We may share your information',
      offset: 10,
      severity: 'high',
    },
  ],
};

function response(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('analyzePolicy', () => {
  it('posts to the backend and returns a contract-valid response', async () => {
    const fetchImpl = vi.fn(async () => response(VALID_RESPONSE));
    const result = await analyzePolicy(REQUEST, {
      baseUrl: 'http://localhost:8000/',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8000/api/analyze',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(result.risk_score).toBe(35);
    expect(result.findings[0].severity).toBe('high');
  });

  it('rejects a response that drifts from the contract', async () => {
    const fetchImpl = vi.fn(async () =>
      response({ ...VALID_RESPONSE, risk_score: 250 }),
    );

    await expect(
      analyzePolicy(REQUEST, { baseUrl: 'http://x', fetchImpl: fetchImpl as never }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('surfaces backend error detail and status', async () => {
    const fetchImpl = vi.fn(async () =>
      response({ error: 'llm_error', detail: 'the model provider call failed' }, 502),
    );

    await expect(
      analyzePolicy(REQUEST, { baseUrl: 'http://x', fetchImpl: fetchImpl as never }),
    ).rejects.toMatchObject({ code: 'llm_error', status: 502 });
  });

  it('reports a network failure distinctly', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const failure = await analyzePolicy(REQUEST, {
      baseUrl: 'http://x',
      fetchImpl: fetchImpl as never,
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AnalyzeError);
    expect((failure as AnalyzeError).code).toBe('network_error');
  });
});
