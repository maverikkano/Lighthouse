/**
 * In-page highlighting.
 *
 * `highlightFindings` is intentionally self-contained (no module-scope
 * references) so it can be serialized and injected with
 * `chrome.scripting.executeScript`. It rebuilds the exact extracted text and a
 * character -> text-node map, validates every finding's offset against that
 * text, then wraps the matched nodes in `<mark>` elements.
 *
 * If the page has changed, offsets no longer validate and the finding is
 * skipped: we never highlight unrelated text.
 */

export interface HighlightFinding {
  offset: number;
  quote: string;
  category: string;
  severity: string;
}

export interface HighlightResult {
  highlighted: number;
  skipped: number;
}

export function highlightFindings(
  findings: HighlightFinding[],
  doc: Document = document,
): HighlightResult {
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

  const clear = (): void => {
    const marks = doc.querySelectorAll('mark.lighthouse-highlight');
    for (let index = marks.length - 1; index >= 0; index -= 1) {
      const mark = marks[index];
      const parent = mark.parentNode;
      if (!parent) {
        continue;
      }
      while (mark.firstChild) {
        parent.insertBefore(mark.firstChild, mark);
      }
      parent.removeChild(mark);
      if (typeof (parent as ParentNode).normalize === 'function') {
        parent.normalize();
      }
    }
  };

  clear();

  if (findings.length === 0) {
    return { highlighted: 0, skipped: 0 };
  }

  const semanticSelectors = ['main', '[role="main"]', 'article'];
  let root: Element | null = null;
  for (const selector of semanticSelectors) {
    const found = doc.querySelector(selector);
    if (found) {
      root = found;
      break;
    }
  }
  if (!root) {
    const bodyLevel = ['#content', '.content', '.policy', '.privacy', '.terms', '.legal'];
    for (const selector of bodyLevel) {
      const found = doc.querySelector(selector);
      if (found) {
        root = found;
        break;
      }
    }
  }
  root = root || doc.body;
  if (!root) {
    return { highlighted: 0, skipped: findings.length };
  }

  type Piece = { node: Text; norm: string; source: number[] } | { breakHere: true };
  const pieces: Piece[] = [];

  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      const value = node.nodeValue || '';
      let norm = '';
      const source: number[] = [];
      for (let index = 0; index < value.length; index += 1) {
        const character = value[index];
        if (/\s/.test(character)) {
          if (norm.length > 0 && norm[norm.length - 1] === ' ') {
            continue;
          }
          norm += ' ';
          source.push(index);
        } else {
          norm += character;
          source.push(index);
        }
      }
      if (norm.length > 0) {
        pieces.push({ node: node as Text, norm, source });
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
      pieces.push({ breakHere: true });
    }
  };

  walk(root);

  let raw = '';
  const rawNode: (Text | null)[] = [];
  const rawSource: number[] = [];
  for (const piece of pieces) {
    if ('breakHere' in piece) {
      raw += '\n';
      rawNode.push(null);
      rawSource.push(-1);
      continue;
    }
    for (let index = 0; index < piece.norm.length; index += 1) {
      raw += piece.norm[index];
      rawNode.push(piece.node);
      rawSource.push(piece.source[index]);
    }
  }

  let text = '';
  const nodeAt: (Text | null)[] = [];
  const sourceAt: number[] = [];
  let cursor = 0;
  for (const line of raw.split('\n')) {
    let start = 0;
    let end = line.length;
    while (start < end && line[start] === ' ') {
      start += 1;
    }
    while (end > start && line[end - 1] === ' ') {
      end -= 1;
    }
    if (end > start) {
      for (let index = start; index < end; index += 1) {
        text += line[index];
        nodeAt.push(rawNode[cursor + index]);
        sourceAt.push(rawSource[cursor + index]);
      }
      text += '\n';
      nodeAt.push(null);
      sourceAt.push(-1);
    }
    cursor += line.length + 1;
  }
  if (text.endsWith('\n')) {
    text = text.slice(0, -1);
    nodeAt.pop();
    sourceAt.pop();
  }

  type Range = { start: number; end: number; finding: HighlightFinding };
  const byNode = new Map<Text, Range[]>();
  let skipped = 0;

  for (const finding of findings) {
    const start = finding.offset;
    const end = start + finding.quote.length;
    if (start < 0 || end > text.length || text.slice(start, end) !== finding.quote) {
      skipped += 1;
      continue;
    }

    let index = start;
    while (index < end) {
      const node = nodeAt[index];
      const source = sourceAt[index];
      if (!node || source < 0) {
        index += 1;
        continue;
      }
      let runEnd = index;
      while (
        runEnd < end &&
        nodeAt[runEnd] === node &&
        sourceAt[runEnd] === sourceAt[index] + (runEnd - index)
      ) {
        runEnd += 1;
      }
      const ranges = byNode.get(node) || [];
      ranges.push({ start: source, end: sourceAt[runEnd - 1] + 1, finding });
      byNode.set(node, ranges);
      index = runEnd;
    }
  }

  let highlighted = 0;
  for (const [node, ranges] of byNode) {
    ranges.sort((a, b) => a.start - b.start);
    const merged: Range[] = [];
    for (const range of ranges) {
      const last = merged[merged.length - 1];
      if (last && range.start <= last.end) {
        last.end = Math.max(last.end, range.end);
      } else {
        merged.push({ ...range });
      }
    }

    for (let index = merged.length - 1; index >= 0; index -= 1) {
      const range = merged[index];
      const parent = node.parentNode;
      if (!parent) {
        continue;
      }
      let target: Text = node;
      const length = (target.nodeValue || '').length;
      if (range.end < length) {
        // splitText returns the tail; the original node keeps the head.
        target.splitText(range.end);
      }
      if (range.start > 0) {
        target = target.splitText(range.start);
      }

      const mark = doc.createElement('mark');
      mark.className = 'lighthouse-highlight';
      mark.setAttribute('data-category', range.finding.category);
      mark.setAttribute('data-severity', range.finding.severity);
      mark.setAttribute(
        'title',
        `${range.finding.severity} — ${range.finding.category.replace(/_/g, ' ')}`,
      );
      mark.setAttribute('tabindex', '0');
      target.parentNode?.insertBefore(mark, target);
      mark.appendChild(target);
      highlighted += 1;
    }
  }

  return { highlighted, skipped };
}

export function clearHighlights(doc: Document = document): void {
  const marks = doc.querySelectorAll('mark.lighthouse-highlight');
  for (let index = marks.length - 1; index >= 0; index -= 1) {
    const mark = marks[index];
    const parent = mark.parentNode;
    if (!parent) {
      continue;
    }
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    if (typeof (parent as ParentNode).normalize === 'function') {
      parent.normalize();
    }
  }
}
