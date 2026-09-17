/**
 * Runtime, per-origin host permission.
 *
 * Must be called from a user gesture. The manifest never requests `<all_urls>`;
 * cross-origin reads ask for exactly one origin at the moment the user selects
 * a policy link.
 */
export async function requestOriginPermission(origin: string): Promise<boolean> {
  try {
    return await chrome.permissions.request({ origins: [`${origin}/*`] });
  } catch {
    return false;
  }
}

/**
 * Fallback for when the tab's URL is hidden (no host access yet, and no `tabs`
 * permission). The user still has to approve, and this is what makes the
 * side panel work when it was opened from Chrome's own side-panel menu rather
 * than the extension action.
 */
export async function requestAnyHostPermission(): Promise<boolean> {
  try {
    return await chrome.permissions.request({
      origins: ['https://*/*', 'http://*/*'],
    });
  } catch {
    return false;
  }
}
