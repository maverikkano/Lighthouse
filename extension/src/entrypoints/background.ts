/**
 * MV3 service worker.
 *
 * It only wires up the side panel. It must never extract policy text or call
 * the model: the worker is killed mid-fetch and analysis belongs in the panel.
 */
export default defineBackground(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {
      // Older Chromium builds lack setPanelBehavior; the action still opens it.
    });
});
