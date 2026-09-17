import DOMPurify from 'dompurify';

import { buildPageContent, extractPageText, type PageContent } from './page-extract';

export class AcquireError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'AcquireError';
    this.code = code;
  }
}

export interface AcquireDeps {
  requestPermission: (origin: string) => Promise<boolean>;
  fetchImpl?: typeof fetch;
  parseHtml?: (html: string) => Document;
}

export function originOf(url: string): string {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.host}`;
}

function defaultParseHtml(html: string): Document {
  // Strip scripts and event handlers before the HTML is parsed into a document.
  return new DOMParser().parseFromString(DOMPurify.sanitize(html), 'text/html');
}

/**
 * Acquire a policy page the user explicitly selected.
 *
 * Cross-origin reads need host access, so we request it at runtime for the one
 * origin involved. The call must originate from a user gesture; the manifest
 * never asks for `<all_urls>`.
 */
export async function acquirePolicyPage(
  url: string,
  deps: AcquireDeps,
): Promise<PageContent> {
  let origin: string;
  try {
    origin = originOf(url);
  } catch {
    throw new AcquireError('That link is not a valid policy address.', 'invalid_url');
  }

  const granted = await deps.requestPermission(origin);
  if (!granted) {
    throw new AcquireError(
      'Access to that site was not granted, so the policy could not be read.',
      'permission_denied',
    );
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const parseHtml = deps.parseHtml ?? defaultParseHtml;

  let response: Response;
  try {
    response = await fetchImpl(url, { credentials: 'omit' });
  } catch {
    throw new AcquireError('Could not reach that page.', 'network_error');
  }

  if (!response.ok) {
    throw new AcquireError(
      `That page returned status ${response.status}.`,
      'fetch_failed',
    );
  }

  // The HTML is never logged: it contains the policy text.
  const html = await response.text();
  const doc = parseHtml(html);

  try {
    return buildPageContent(url, doc.title || '', extractPageText(doc));
  } catch {
    throw new AcquireError(
      'That page did not contain enough readable policy text.',
      'too_short',
    );
  }
}
