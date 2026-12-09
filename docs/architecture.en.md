# Architecture — Extract Multimedia

[Español](architecture.md) | [English](architecture.en.md)

## Components

1. **`src/media-core.js`** — Pure module compatible with both browser and Node.js:
   - Walks the DOM and open Shadow DOMs for `<audio>`, `<video>`, `<source>`, `<embed>`, and `<object>`.
   - Finds the closest media element to the right-click target (`findNearestMedia`).
   - Resolves URLs, deduplicates entries, and generates sanitized filenames (`deriveFilename`).
2. **`src/page-hook.js` (`world: "MAIN"`)** — Minimal passive observer wrapping `HTMLMediaElement.prototype.play`, `HTMLMediaElement.prototype.load`, and `URL.createObjectURL` (`audio/*` and `video/*` blobs only), dispatching `CustomEvent` notifications to the content script.
3. **`src/content.js` (`ISOLATED` world)** — Listens for hook events, tracks the last right-clicked element, responds to popup queries across all frames, and executes downloads in page context (falling back to the service worker on CORS errors).
4. **`src/background.js` (Service Worker)** — Registers the `Download multimedia` context menu item (`contexts: ["all"]`) and handles `chrome.downloads.download` fallbacks.
5. **`src/popup.{html,css,js}`** — Toolbar UI querying all frames of the active tab via `chrome.scripting.executeScript`.

## Manifest V3 Permissions

| Permission | Purpose |
| --- | --- |
| `contextMenus` | Register the **Download multimedia** context menu action. |
| `downloads` | Download cross-origin media when page-context `fetch` is blocked by CORS. |
| `activeTab` | Access the active tab when the user opens the toolbar popup. |
| `scripting` | Collect media across all frames of the active tab when the popup opens. |
