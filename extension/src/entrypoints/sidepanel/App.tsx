import { useCallback, useState } from 'react';

import { acquirePolicyPage } from '../../lib/acquire';
import { analyzePage } from '../../lib/analyze';
import { AnalyzeError } from '../../lib/api';
import { collectLinkCandidates, rankCandidates } from '../../lib/discover';
import { clearHighlights, highlightFindings } from '../../lib/highlight';
import { runWithHostPermission } from '../../lib/inject';
import {
  buildPageContent,
  extractPageText,
  type PageContent,
} from '../../lib/page-extract';
import { requestAnyHostPermission, requestOriginPermission } from '../../lib/permissions';
import { getBackendUrl } from '../../lib/settings';
import type { AnalyzeResponse, PolicyCandidate, Severity } from '../../lib/types';

const severityStyles: Record<Severity, string> = {
  high: 'bg-red-100 text-red-800 border-red-200',
  medium: 'bg-amber-100 text-amber-800 border-amber-200',
  low: 'bg-slate-100 text-slate-700 border-slate-200',
};

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new AnalyzeError('No active tab to analyze.', 'no_active_tab', 0);
  }
  return tab;
}

async function injectIntoActiveTab<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  func: (...args: any[]) => T,
  args: unknown[],
): Promise<{ tab: chrome.tabs.Tab; value: T }> {
  const tab = await activeTab();
  const value = (await runWithHostPermission({
    url: tab.url ?? '',
    requestPermission: requestOriginPermission,
    requestAnyHost: requestAnyHostPermission,
    execute: async () => {
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId: tab.id! },
        func,
        args,
      });
      return injection?.result;
    },
  })) as T;
  return { tab, value };
}

async function readActivePage(): Promise<PageContent> {
  const { tab, value } = await injectIntoActiveTab(extractPageText, []);
  const text = typeof value === 'string' ? value : '';
  return buildPageContent(tab.url ?? '', tab.title ?? '', text);
}

async function paintHighlights(findings: AnalyzeResponse['findings']): Promise<void> {
  await injectIntoActiveTab(highlightFindings, [findings]);
}

async function clearActiveHighlights(): Promise<void> {
  try {
    await injectIntoActiveTab(clearHighlights, []);
  } catch {
    // Nothing to clear if the tab is gone.
  }
}

export default function App() {
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [candidates, setCandidates] = useState<PolicyCandidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runAnalysis = useCallback(
    async (load: () => Promise<PageContent>, highlightInPage: boolean) => {
      setLoading(true);
      setError(null);
      setResult(null);
      setCandidates(null);
      try {
        const content = await load();
        const baseUrl = await getBackendUrl();
        const response = await analyzePage(content, { baseUrl });
        setResult(response);
        if (highlightInPage) {
          await paintHighlights(response.findings).catch(() => undefined);
        } else {
          await clearActiveHighlights();
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Analysis failed.');
      } finally {
        setLoading(false);
        setStatus(null);
      }
    },
    [],
  );

  const discover = useCallback(async () => {
    setError(null);
    setResult(null);
    setCandidates(null);
    setStatus('Looking for policy links…');
    try {
      const { value } = await injectIntoActiveTab(collectLinkCandidates, []);
      const links = Array.isArray(value) ? value : [];
      const ranked = rankCandidates(links);
      setCandidates(ranked);
      if (ranked.length === 0) {
        setError('No privacy policy or terms links were found on this page.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Discovery failed.');
    } finally {
      setStatus(null);
    }
  }, []);

  const selectCandidate = useCallback(
    (candidate: PolicyCandidate) => {
      void runAnalysis(
        () =>
          acquirePolicyPage(candidate.href, { requestPermission: requestOriginPermission }),
        false,
      );
    },
    [runAnalysis],
  );

  return (
    <main className="flex h-screen flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Lighthouse</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={discover}
            disabled={loading}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
          >
            Find policy links
          </button>
          <button
            type="button"
            onClick={() => void runAnalysis(readActivePage, true)}
            disabled={loading}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {loading ? 'Analyzing…' : 'Analyze this page'}
          </button>
        </div>
      </header>

      {status && <p className="text-sm text-slate-600">{status}</p>}

      {candidates && candidates.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Policy links on this page
          </h2>
          <ul className="flex flex-col gap-1">
            {candidates.map((candidate) => (
              <li key={candidate.href}>
                <button
                  type="button"
                  onClick={() => selectCandidate(candidate)}
                  disabled={loading}
                  className="w-full truncate rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-sm hover:border-slate-400 disabled:opacity-50"
                  title={candidate.href}
                >
                  {candidate.text || candidate.href}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {result && (
        <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <div className="rounded-md border border-slate-200 bg-white p-3">
            <p className="text-xs uppercase tracking-wide text-slate-500">Risk score</p>
            <p className="text-3xl font-semibold" data-testid="risk-score">
              {result.risk_score}
              <span className="text-base font-normal text-slate-400"> / 100</span>
            </p>
            {result.cached && <p className="text-xs text-slate-500">Cached result</p>}
          </div>

          {result.findings.length === 0 ? (
            <p className="text-sm text-slate-600">No findings for this page.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {result.findings.map((finding) => (
                <li
                  key={`${finding.category}-${finding.offset}`}
                  className="rounded-md border border-slate-200 bg-white p-3"
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      {finding.category.replace(/_/g, ' ')}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-medium ${severityStyles[finding.severity]}`}
                    >
                      {finding.severity}
                    </span>
                  </div>
                  <blockquote className="border-l-2 border-slate-300 pl-2 text-sm text-slate-700">
                    {finding.quote}
                  </blockquote>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!result && !candidates && !error && !loading && !status && (
        <p className="text-sm text-slate-600">
          Open a privacy policy or terms page, then analyze it. Lighthouse returns verbatim
          quotes with a severity for each finding.
        </p>
      )}
    </main>
  );
}
