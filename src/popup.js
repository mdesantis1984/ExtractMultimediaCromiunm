(function initExtractMultimediaPopup() {
  "use strict";

  const Core = globalThis.ExtractMultimediaCore;
  const countBadge = document.getElementById("count-badge");
  const statusEl = document.getElementById("status");
  const listEl = document.getElementById("media-list");
  const refreshBtn = document.getElementById("refresh-btn");

  let activeTabId = null;

  function setStatus(text) {
    statusEl.textContent = text;
    statusEl.hidden = false;
    listEl.hidden = true;
  }

  async function downloadItem(item, button) {
    if (activeTabId === null) return;
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Saving...";

    const options = typeof item.frameId === "number" ? { frameId: item.frameId } : undefined;

    chrome.tabs.sendMessage(
      activeTabId,
      { type: "DOWNLOAD_MEDIA", item },
      options,
      (response) => {
        if (chrome.runtime.lastError || !response || !response.ok) {
          button.textContent = "Failed";
          setTimeout(() => {
            button.disabled = false;
            button.textContent = originalText;
          }, 1500);
          return;
        }
        button.textContent = "Saved";
        setTimeout(() => {
          button.disabled = false;
          button.textContent = originalText;
        }, 1200);
      }
    );
  }

  function renderItems(items) {
    countBadge.textContent = String(items.length);
    listEl.innerHTML = "";

    if (items.length === 0) {
      setStatus(
        "No multimedia detected on this page. If audio/video loads on demand, play it once and click Refresh."
      );
      return;
    }

    statusEl.hidden = true;
    listEl.hidden = false;

    for (const item of items) {
      const li = document.createElement("li");
      li.className = "media-item";

      const info = document.createElement("div");
      info.className = "media-info";

      const top = document.createElement("div");
      top.className = "media-top";

      const pill = document.createElement("span");
      const kind = item.kind === "audio" || item.kind === "video" ? item.kind : "media";
      pill.className = `kind-pill ${kind}`;
      pill.textContent = kind;

      const name = document.createElement("span");
      name.className = "media-name";
      const displayName = item.label || Core.deriveFilename(item);
      name.textContent = displayName;
      name.title = displayName;

      top.appendChild(pill);
      top.appendChild(name);

      const meta = document.createElement("div");
      meta.className = "media-meta";
      const parts = [];
      const dur = Core.formatDuration(item.duration);
      if (dur) parts.push(dur);
      if (item.mimeType) parts.push(item.mimeType);
      if (item.url.startsWith("blob:")) {
        parts.push("blob stream");
      } else {
        try {
          parts.push(new URL(item.url).hostname);
        } catch {
          // Ignore non-standard URLs
        }
      }
      meta.textContent = parts.join(" · ") || item.url;
      meta.title = item.url;

      info.appendChild(top);
      info.appendChild(meta);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "download-btn";
      btn.textContent = "Download";
      btn.addEventListener("click", () => downloadItem(item, btn));

      li.appendChild(info);
      li.appendChild(btn);
      listEl.appendChild(li);
    }
  }

  async function scanActiveTab() {
    setStatus("Scanning page...");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || typeof tab.id !== "number") {
        setStatus("No active tab found.");
        return;
      }
      activeTabId = tab.id;

      if (!tab.url || /^(chrome|edge|about|chrome-extension|extension):/i.test(tab.url)) {
        countBadge.textContent = "0";
        setStatus("Browser internal pages cannot be inspected.");
        return;
      }

      const frameResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: () =>
          typeof globalThis.__extractMultimediaCollect === "function"
            ? globalThis.__extractMultimediaCollect()
            : []
      });

      const merged = [];
      const seenUrls = new Set();

      for (const entry of frameResults || []) {
        const frameId = entry.frameId;
        const items = Array.isArray(entry.result) ? entry.result : [];
        for (const item of items) {
          if (!item || !item.url || seenUrls.has(item.url)) continue;
          seenUrls.add(item.url);
          merged.push({ ...item, frameId });
        }
      }

      renderItems(merged);
    } catch (err) {
      countBadge.textContent = "0";
      setStatus(`Unable to scan this page: ${err && err.message ? err.message : "unknown error"}`);
    }
  }

  refreshBtn.addEventListener("click", scanActiveTab);
  scanActiveTab();
})();
