# Extract Multimedia

> **Extract and download any audio, video, or multimedia component from any page in Microsoft Edge and Google Chrome.**

Lightweight Chromium Manifest V3 extension with zero build step, compatible with Edge and Chrome, featuring a toolbar popup and a right-click context menu action.

[Documentation](docs/architecture.en.md) · [Install](#quick-proof) · [Architecture](docs/architecture.en.md) · [Español](README.md) | [English](README.en.md)

Built for Edge and Chrome users who need to download embedded audio, voice notes, or video from web apps (such as Google Chat) in one click.

## Problem and differentiator

Modern web apps frequently render voice notes and media inside custom players, Shadow DOMs, `blob:` URLs, or cookie-authenticated endpoints where the browser's native right-click menu offers no "Save audio as..." option.

- **Dual detection path.** Scans `<audio>`, `<video>`, `<source>`, `<embed>`/`<object>` (across iframes and open Shadow DOMs) and passively observes JS-instantiated media (`HTMLMediaElement.prototype.play`/`load` and `URL.createObjectURL`). Evidence: [`src/media-core.js`](src/media-core.js), [`src/page-hook.js`](src/page-hook.js).
- **Page-context download with fallback.** Downloads `blob:`, `data:`, and cookie-authenticated URLs directly inside the tab context, falling back to `chrome.downloads.download` when CORS blocks fetch. Evidence: [`src/content.js`](src/content.js), [`src/background.js`](src/background.js).
- **Zero runtime dependencies.** Load the folder directly as an unpacked extension in `edge://extensions` and `chrome://extensions`. Evidence: [`manifest.json`](manifest.json).

## Status

Version `1.0.0`. Each state below is kept apart on purpose.

- **Implemented** (code in this repository): complete MV3 extension (`manifest.json`, `src/`, `icons/`) and unit test suite (`tests/media-core.test.js`).
- **Verified**: unit tests passing (`npm test`, 7/7 passing on Node 22).
- **Published**: public GitHub repository (`mdesantis1984/ExtractMultimediaCromiunm`), `main` and `develop` branches. No packaged release yet.
- **Planned**: none at this time.

## Quick proof

Prerequisites: Node.js 22+ (for running tests only) and Microsoft Edge or Google Chrome.

1. Run unit tests from the repository root:

```bash
npm test
```

Success signal: `7` passing tests, `0` failures.

2. Load the extension in your browser:
   - **Microsoft Edge**: open `edge://extensions` → enable **Developer mode** → **Load unpacked** → select this repository folder.
   - **Google Chrome**: open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this repository folder.

Success signal: **Extract Multimedia** loads with no warnings; clicking the toolbar icon lists detected media and right-clicking shows **Download multimedia**.

## Architecture flow

### Detection and download

The isolated content script scans the DOM and listens for events from a lightweight `MAIN`-world hook for JS-instantiated media; the popup queries all frames and the context menu resolves the closest media element to the right-click target.

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "ui-sans-serif, system-ui, sans-serif", "lineColor": "#6e7781", "textColor": "#1f2328", "edgeLabelBackground": "#ffffff"}}}%%
flowchart LR
  Page["Page and iframe"] --> Hook["page-hook.js"]
  Page --> Content["content.js and media-core.js"]
  Hook --> Content
  Popup["popup.js"] --> Content
  Bg["background.js"] --> Content
  Content -->|"blob or cookies"| BrowserDL["Browser download"]
  Content -.->|"CORS fallback"| Bg
  Bg --> BrowserDL

  classDef actor fill:#d0d7de,stroke:#57606a,color:#1f2328
  classDef client fill:#9ec5fe,stroke:#2f6fcb,color:#0b1f3a
  classDef service fill:#cbb8f5,stroke:#6f42c1,color:#24103f
  classDef data fill:#8fd6c4,stroke:#1a7f64,color:#06261f
  class Page actor
  class Popup,Hook,Content client
  class Bg service
  class BrowserDL data
```

## Capabilities and limits

| Capability | Evidence | Limit |
| --- | --- | --- |
| Scanning `<audio>`, `<video>`, `<source>`, `<embed>`, `<object>` | [`src/media-core.js`](src/media-core.js) | Open Shadow DOM only; restricted cross-origin iframes follow browser policy. |
| Runtime media capture (`new Audio()`, `blob:`) | [`src/page-hook.js`](src/page-hook.js) | On-demand media must be played/loaded at least once to be captured. |
| Context menu & popup downloads | [`src/content.js`](src/content.js), [`src/popup.js`](src/popup.js) | DRM/EME-encrypted streams (e.g. Widevine) cannot be downloaded. |

## Explore the repository

| Path | What is there |
| --- | --- |
| [`manifest.json`](manifest.json) | Manifest V3 configuration compatible with Edge and Chrome |
| [`src/media-core.js`](src/media-core.js) | Pure testable media extraction, nearest-target lookup, and filename logic |
| [`src/page-hook.js`](src/page-hook.js) | Lightweight `MAIN`-world observer for dynamic and `blob:` media |
| [`src/content.js`](src/content.js) | Content script: scan coordination, context menu target handling, and downloads |
| [`src/background.js`](src/background.js) | Service worker: context menu registration and `chrome.downloads` fallback |
| [`src/popup.html`](src/popup.html) | Extension popup UI (`popup.css`, `popup.js`) |
| [`tests/media-core.test.js`](tests/media-core.test.js) | Unit tests via `node --test` |
| [`docs/architecture.en.md`](docs/architecture.en.md) | Architecture and permissions reference |

## License and release

No license file assigned yet (pending owner decision). Public repository (`mdesantis1984/ExtractMultimediaCromiunm`). Release: unpublished.
