(function initExtractMultimediaContent() {
  "use strict";

  const Core = globalThis.ExtractMultimediaCore;
  if (!Core) return;

  const EVENT_NAME = "__extract_multimedia_detected__";
  const runtimeCaptured = [];
  let lastContextTarget = null;

  window.addEventListener(EVENT_NAME, (event) => {
    const detail = event && event.detail;
    if (!detail || !Core.isSupportedMediaUrl(detail.url)) return;
    runtimeCaptured.unshift({
      url: detail.url,
      kind: detail.kind || "media",
      label: detail.label || "",
      duration: detail.duration || null,
      mimeType: detail.mimeType || "",
      source: detail.source || "runtime",
      capturedAt: Date.now()
    });
    if (runtimeCaptured.length > 50) {
      runtimeCaptured.length = 50;
    }
  });

  document.addEventListener(
    "contextmenu",
    (event) => {
      lastContextTarget = event.target instanceof Element ? event.target : null;
    },
    true
  );

  function collectAllMedia() {
    const domItems = document.documentElement
      ? Core.collectMediaFromRoot(document.documentElement, window.location.href)
      : [];
    return Core.deduplicateMedia([...domItems, ...runtimeCaptured]);
  }

  // Exposed in isolated world for popup multi-frame scripting.executeScript
  globalThis.__extractMultimediaCollect = collectAllMedia;

  function triggerAnchorDownload(href, filename) {
    const a = document.createElement("a");
    a.href = href;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 1000);
  }

  function showToast(message) {
    const existing = document.getElementById("__extract_multimedia_toast__");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "__extract_multimedia_toast__";
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "20px",
      right: "20px",
      zIndex: "2147483647",
      background: "#18181b",
      color: "#fafafa",
      padding: "10px 14px",
      borderRadius: "8px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "13px",
      boxShadow: "0 4px 16px rgba(0, 0, 0, 0.35)",
      border: "1px solid rgba(255, 255, 255, 0.12)"
    });
    (document.body || document.documentElement).appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  async function downloadMediaItem(item) {
    if (!item || !Core.isSupportedMediaUrl(item.url)) {
      return { ok: false, error: "Unsupported media URL." };
    }

    const url = item.url;

    // 1. Try direct fetch in page context (handles blob:, data:, and cookie-authenticated URLs)
    if (url.startsWith("blob:") || url.startsWith("data:")) {
      try {
        const res = await fetch(url);
        const blob = await res.blob();
        const filename = Core.deriveFilename({
          ...item,
          mimeType: item.mimeType || blob.type
        });
        const objectUrl = URL.createObjectURL(blob);
        triggerAnchorDownload(objectUrl, filename);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
        return { ok: true, filename };
      } catch {
        const filename = Core.deriveFilename(item);
        triggerAnchorDownload(url, filename);
        return { ok: true, filename };
      }
    }

    // 2. For http(s) URLs, try credentialed fetch first so authenticated media (like Google Chat)
    //    downloads cleanly with session cookies; fall back to chrome.downloads on CORS restrictions.
    try {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const contentType = res.headers.get("content-type") || blob.type || item.mimeType;
      const filename = Core.deriveFilename({
        ...item,
        mimeType: contentType
      });
      const objectUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(objectUrl, filename);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
      return { ok: true, filename };
    } catch {
      const filename = Core.deriveFilename(item);
      return new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: "DOWNLOAD_VIA_BROWSER", url, filename },
          (response) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message });
              return;
            }
            resolve(response || { ok: true, filename });
          }
        );
      });
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === "GET_MEDIA_LIST") {
      sendResponse({ items: collectAllMedia() });
      return false;
    }

    if (message.type === "DOWNLOAD_MEDIA") {
      downloadMediaItem(message.item).then(sendResponse);
      return true;
    }

    if (message.type === "DOWNLOAD_CONTEXT_TARGET") {
      let targetItem = null;

      // Priority 1: explicit srcUrl from browser context menu (when right-clicking native <audio>/<video>)
      if (message.srcUrl && Core.isSupportedMediaUrl(message.srcUrl)) {
        targetItem = {
          url: message.srcUrl,
          kind: message.mediaType === "video" ? "video" : "audio",
          label: "",
          mimeType: ""
        };
      }

      // Priority 2: nearest DOM media around the right-clicked element (handles custom players)
      if (!targetItem && lastContextTarget) {
        targetItem = Core.findNearestMedia(lastContextTarget, window.location.href);
      }

      // Priority 3: fallback to most recently captured runtime media or first media on the page
      if (!targetItem) {
        const all = collectAllMedia();
        if (runtimeCaptured.length > 0) {
          targetItem = runtimeCaptured[0];
        } else if (all.length > 0) {
          targetItem = all[0];
        }
      }

      if (!targetItem) {
        showToast("No multimedia found on this page. Play the audio/video once and try again.");
        sendResponse({ ok: false, error: "No multimedia found." });
        return false;
      }

      downloadMediaItem(targetItem).then((result) => {
        if (!result.ok) {
          showToast(`Download failed: ${result.error || "unknown error"}`);
        }
        sendResponse(result);
      });
      return true;
    }

    return false;
  });
})();
