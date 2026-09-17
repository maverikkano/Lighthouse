import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

function read(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');
}

describe('service worker boundaries', () => {
  const background = read('../src/entrypoints/background.ts');

  it('never calls the model or the backend from the service worker', () => {
    expect(background).not.toMatch(/\bfetch\s*\(/);
    expect(background).not.toMatch(/analyzePolicy|analyzePage/);
    expect(background).not.toMatch(/api\/analyze/);
    expect(background).not.toMatch(/litellm|openai|groq/i);
  });

  it('keeps analysis in the side panel, which is where the request runs', () => {
    const sidepanel = read('../src/entrypoints/sidepanel/App.tsx');
    expect(sidepanel).toMatch(/analyzePage/);
    expect(sidepanel).toMatch(/chrome\.scripting\.executeScript/);
  });
});

describe('no raw HTML reaches the UI', () => {
  it('never uses dangerouslySetInnerHTML in a rendered entrypoint', () => {
    for (const entry of ['sidepanel/App.tsx', 'options/App.tsx']) {
      expect(read(`../src/entrypoints/${entry}`)).not.toContain('dangerouslySetInnerHTML');
    }
  });

  it('returns plain text from extraction, never markup', () => {
    const extractor = read('../src/lib/page-extract.ts');
    expect(extractor).not.toMatch(/innerHTML\s*=/);
  });

  it('builds highlights with DOM nodes, never raw HTML', () => {
    const highlighter = read('../src/lib/highlight.ts');
    expect(highlighter).not.toMatch(/innerHTML\s*=/);
    expect(highlighter).toMatch(/createElement\('mark'\)/);
  });

  it('paints highlights from the side panel', () => {
    const sidepanel = read('../src/entrypoints/sidepanel/App.tsx');
    expect(sidepanel).toMatch(/highlightFindings/);
    expect(sidepanel).toMatch(/clearHighlights/);
  });
});

describe('manifest permissions', () => {
  const config = read('../wxt.config.ts');

  it('requests only the documented install-time permissions', () => {
    const match = config.match(/\bpermissions:\s*\[([^\]]*)\]/);
    expect(match).not.toBeNull();
    const permissions = match![1]
      .split(',')
      .map((entry) => entry.trim().replace(/['"]/g, ''))
      .filter(Boolean);
    expect(permissions).toEqual(['activeTab', 'scripting', 'storage', 'sidePanel']);
  });

  it('never requests all_urls', () => {
    expect(config).not.toContain('<all_urls>');
  });

  it('asks for cross-origin host access only at runtime, never at install', () => {
    expect(config).toMatch(/optional_host_permissions/);
    const sidepanel = read('../src/entrypoints/sidepanel/App.tsx');
    expect(sidepanel).toMatch(/requestOriginPermission/);
  });
});
