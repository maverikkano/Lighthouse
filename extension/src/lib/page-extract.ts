/**
 * Page text extraction.
 *
 * `extractPageText` is intentionally self-contained: it references nothing from
 * module scope, so the same function can be serialized and injected into a page
 * with `chrome.scripting.executeScript`. It is also directly importable under
 * happy-dom for tests.
 *
 * The output is a stable, plain-text rendering of the policy: headings and
 * clause order are preserved, whitespace is normalized, and page chrome is
 * dropped. No HTML ever leaves this function, so nothing unsafe can reach the
 * UI.
 */

const MIN_USEFUL_LENGTH = 200;

export function extractPageText(doc: Document = document): string {
  const skipTags = [
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'NAV',
    'HEADER',
    'FOOTER',
    'ASIDE',
    'FORM',
    'BUTTON',
    'IFRAME',
    'SVG',
    'CANVAS',
    'VIDEO',
    'AUDIO',
  ];
  const skipRoles = ['navigation', 'banner', 'contentinfo', 'complementary', 'search', 'form'];
  const blockTags = [
    'P',
    'DIV',
    'LI',
    'BR',
    'TR',
    'TD',
    'TH',
    'SECTION',
    'ARTICLE',
    'UL',
    'OL',
    'TABLE',
    'BLOCKQUOTE',
    'PRE',
    'DL',
    'DT',
    'DD',
    'HR',
  ];

  const pickRoot = (): Element | null => {
    const semanticSelectors = ['main', '[role="main"]', 'article'];
    const semantic: Element[] = [];
    for (const selector of semanticSelectors) {
      const found = doc.querySelector(selector);
      if (found && semantic.indexOf(found) === -1) {
        semantic.push(found);
      }
    }
    if (semantic.length > 0) {
      let best = semantic[0];
      for (const element of semantic) {
        if ((element.textContent || '').length > (best.textContent || '').length) {
          best = element;
        }
      }
      return best;
    }

    const bodyLevel = ['#content', '.content', '.policy', '.privacy', '.terms', '.legal'];
    let best: Element | null = null;
    for (const selector of bodyLevel) {
      const found = doc.querySelector(selector);
      if (found && (!best || (found.textContent || '').length > (best.textContent || '').length)) {
        best = found;
      }
    }

    return best || doc.body;
  };

  const root = pickRoot();
  if (!root) {
    return '';
  }

  const out: string[] = [];

  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      const value = (node.nodeValue || '').replace(/\s+/g, ' ');
      if (value) {
        out.push(value);
      }
      return;
    }
    if (node.nodeType !== 1) {
      return;
    }
    const element = node as Element;
    const tag = element.tagName;
    if (skipTags.indexOf(tag) !== -1) {
      return;
    }
    if (element.getAttribute('aria-hidden') === 'true' || element.hasAttribute('hidden')) {
      return;
    }
    const role = (element.getAttribute('role') || '').toLowerCase();
    if (skipRoles.indexOf(role) !== -1) {
      return;
    }
    const heading = /^H[1-6]$/.test(tag);
    for (let child = element.firstChild; child; child = child.nextSibling) {
      walk(child);
    }
    if (heading || blockTags.indexOf(tag) !== -1) {
      out.push('\n');
    }
  };

  walk(root);

  return out
    .join('')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
}

export interface PageContent {
  url: string;
  title: string;
  text: string;
}

export function buildPageContent(url: string, title: string, text: string): PageContent {
  if (text.trim().length < MIN_USEFUL_LENGTH) {
    throw new Error('Could not find enough readable text on this page to analyze.');
  }
  return { url, title, text };
}

export function extractPageContent(doc: Document): PageContent {
  return buildPageContent(doc.location?.href ?? '', doc.title ?? '', extractPageText(doc));
}
