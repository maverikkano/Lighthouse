import { analyzePolicy, type AnalyzeClientOptions } from './api';
import type { PageContent } from './page-extract';
import type { AnalyzeResponse } from './types';

/**
 * The pure side of analysis: takes already-extracted page content and returns
 * findings. Browser glue (reading the active tab, injecting the extractor)
 * lives in the side panel entrypoint, never in the service worker.
 */
export function analyzePage(
  content: PageContent,
  options: AnalyzeClientOptions,
): Promise<AnalyzeResponse> {
  return analyzePolicy(
    { url: content.url, title: content.title, text: content.text },
    options,
  );
}
