import { describe, expect, it } from 'vitest';

import { clearHighlights, highlightFindings } from '../src/lib/highlight';
import { extractPageText } from '../src/lib/page-extract';

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

const POLICY_HTML = `
  <main>
    <h1>Privacy Policy</h1>
    <p>We collect your email address and device identifiers.</p>
    <p>We may share your information with third-party partners for marketing purposes.</p>
  </main>
`;

describe('highlightFindings', () => {
  it('highlights a finding at its absolute offset with category and severity', () => {
    const doc = parse(POLICY_HTML);
    const text = extractPageText(doc);
    const quote = 'We may share your information with third-party partners for marketing purposes.';
    const offset = text.indexOf(quote);

    const result = highlightFindings(
      [{ offset, quote, category: 'third_party_sharing', severity: 'high' }],
      doc,
    );

    expect(result).toEqual({ highlighted: 1, skipped: 0 });
    const mark = doc.querySelector('mark.lighthouse-highlight')!;
    expect(mark.textContent).toBe(quote);
    expect(mark.getAttribute('title')).toBe('high — third party sharing');
    expect(mark.getAttribute('data-category')).toBe('third_party_sharing');
    expect(mark.getAttribute('data-severity')).toBe('high');
    expect(mark.getAttribute('tabindex')).toBe('0');
  });

  it('highlights each occurrence of a repeated quote', () => {
    const doc = parse(
      `<main><p>We share data with partners.</p><p>We share data with partners.</p></main>`,
    );
    const text = extractPageText(doc);
    const quote = 'We share data with partners.';
    const first = text.indexOf(quote);
    const second = text.indexOf(quote, first + 1);
    expect(second).toBeGreaterThan(first);

    const result = highlightFindings(
      [
        { offset: first, quote, category: 'third_party_sharing', severity: 'high' },
        { offset: second, quote, category: 'third_party_sharing', severity: 'high' },
      ],
      doc,
    );

    expect(result.highlighted).toBe(2);
    expect(doc.querySelectorAll('mark.lighthouse-highlight')).toHaveLength(2);
  });

  it('merges overlapping findings into one highlight', () => {
    const doc = parse('<main><p>Prefix ABCDEFGHIJ suffix.</p></main>');
    const text = extractPageText(doc);
    const base = text.indexOf('ABCDEFGHIJ');

    highlightFindings(
      [
        { offset: base, quote: 'ABCDEF', category: 'tracking', severity: 'medium' },
        { offset: base + 3, quote: 'DEFGH', category: 'tracking', severity: 'medium' },
      ],
      doc,
    );

    const marks = doc.querySelectorAll('mark.lighthouse-highlight');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('ABCDEFGH');
  });

  it('highlights a quote that spans multiple text nodes', () => {
    const doc = parse(
      '<main><p>We may <strong>share your data</strong> with partners.</p></main>',
    );
    const text = extractPageText(doc);
    const quote = 'share your data with partners.';
    const offset = text.indexOf(quote);

    highlightFindings([{ offset, quote, category: 'third_party_sharing', severity: 'high' }], doc);

    const marks = [...doc.querySelectorAll('mark.lighthouse-highlight')];
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(marks.map((mark) => mark.textContent).join('')).toBe(quote);
  });

  it('skips stale offsets without highlighting unrelated text', () => {
    const doc = parse(POLICY_HTML);

    const result = highlightFindings(
      [{ offset: 5, quote: 'this quote is not on the page', category: 'other', severity: 'low' }],
      doc,
    );

    expect(result).toEqual({ highlighted: 0, skipped: 1 });
    expect(doc.querySelectorAll('mark.lighthouse-highlight')).toHaveLength(0);
  });

  it('is idempotent across repeated runs', () => {
    const doc = parse(POLICY_HTML);
    const text = extractPageText(doc);
    const quote = 'We collect your email address and device identifiers.';
    const finding = {
      offset: text.indexOf(quote),
      quote,
      category: 'data_collection',
      severity: 'medium',
    };

    highlightFindings([finding], doc);
    const afterFirst = doc.querySelectorAll('mark.lighthouse-highlight').length;
    highlightFindings([finding], doc);

    expect(doc.querySelectorAll('mark.lighthouse-highlight')).toHaveLength(afterFirst);
  });

  it('injects no markup from finding data', () => {
    const doc = parse(POLICY_HTML);
    const quote = 'We collect your email address and device identifiers.';
    const text = extractPageText(doc);

    highlightFindings(
      [
        {
          offset: text.indexOf(quote),
          quote,
          category: '<img src=x onerror=alert(1)>',
          severity: 'low',
        },
      ],
      doc,
    );

    expect(doc.querySelector('mark.lighthouse-highlight img')).toBeNull();
    const mark = doc.querySelector('mark.lighthouse-highlight')!;
    expect(mark.getAttribute('data-category')).toBe('<img src=x onerror=alert(1)>');
    expect(mark.textContent).toBe(quote);
  });
});

describe('clearHighlights', () => {
  it('removes highlights and restores the original text', () => {
    const doc = parse(POLICY_HTML);
    const before = doc.querySelector('main')!.textContent;
    const quote = 'We collect your email address and device identifiers.';
    const text = extractPageText(doc);

    highlightFindings(
      [{ offset: text.indexOf(quote), quote, category: 'data_collection', severity: 'medium' }],
      doc,
    );
    expect(doc.querySelectorAll('mark.lighthouse-highlight').length).toBeGreaterThan(0);

    clearHighlights(doc);

    expect(doc.querySelectorAll('mark.lighthouse-highlight')).toHaveLength(0);
    expect(doc.querySelector('main')!.textContent).toBe(before);
  });
});
