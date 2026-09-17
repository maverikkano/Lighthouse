import { originOf } from './acquire';

export class HostAccessError extends Error {
  readonly code = 'host_access_denied';

  constructor(message: string) {
    super(message);
    this.name = 'HostAccessError';
  }
}

export interface HostPermissionRetryDeps {
  /** The tab URL, if the browser exposes it. Often empty before access is granted. */
  url: string;
  execute: () => Promise<unknown>;
  requestPermission: (origin: string) => Promise<boolean>;
  /** Used when the URL is hidden, so no origin can be named. */
  requestAnyHost?: () => Promise<boolean>;
}

/**
 * Run an injection, asking for the tab's origin at runtime if the first attempt
 * is refused.
 *
 * `activeTab` is only granted on the extension-action invocation and does not
 * survive navigating to a new tab or opening the panel from Chrome's menu.
 * Requesting one origin (never `<all_urls>`) on the user's click makes the
 * analyze/highlight actions work regardless of which tab is active.
 */
export async function runWithHostPermission(
  deps: HostPermissionRetryDeps,
): Promise<unknown> {
  try {
    return await deps.execute();
  } catch (cause) {
    let canRequest = false;
    let granted = false;

    try {
      const origin = originOf(deps.url);
      canRequest = true;
      granted = await deps.requestPermission(origin);
    } catch {
      // The tab URL is hidden until access is granted; fall through.
    }

    if (!canRequest && deps.requestAnyHost) {
      canRequest = true;
      granted = await deps.requestAnyHost();
    }

    if (!canRequest) {
      throw cause;
    }
    if (!granted) {
      throw new HostAccessError(
        'Lighthouse needs permission to read this site. Grant access and try again.',
      );
    }
    return deps.execute();
  }
}
