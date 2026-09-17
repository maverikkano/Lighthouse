import {
  analyzeRequestSchema,
  analyzeResponseSchema,
  errorResponseSchema,
  type AnalyzeRequest,
  type AnalyzeResponse,
} from './types';

export class AnalyzeError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'AnalyzeError';
    this.code = code;
    this.status = status;
  }
}

export interface AnalyzeClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
}

export async function analyzePolicy(
  request: AnalyzeRequest,
  options: AnalyzeClientOptions,
): Promise<AnalyzeResponse> {
  const payload = analyzeRequestSchema.parse(request);
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = `${options.baseUrl.replace(/\/+$/, '')}/api/analyze`;

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AnalyzeError(
      'Could not reach the Lighthouse backend.',
      'network_error',
      0,
    );
  }

  if (!response.ok) {
    let detail = `The backend returned status ${response.status}.`;
    let code = 'backend_error';
    try {
      const parsed = errorResponseSchema.safeParse(await response.json());
      if (parsed.success) {
        code = parsed.data.error;
        detail = parsed.data.detail || parsed.data.error;
      }
    } catch {
      // Fall through to the generic message above.
    }
    throw new AnalyzeError(detail, code, response.status);
  }

  const parsed = analyzeResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new AnalyzeError(
      'The backend returned a response that did not match the contract.',
      'invalid_response',
      response.status,
    );
  }
  return parsed.data;
}
