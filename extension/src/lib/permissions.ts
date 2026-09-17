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
