"use strict";

const MENU_ID = "extract-multimedia-download";

function registerContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Download multimedia",
      contexts: ["all"]
    });
  });
}

chrome.runtime.onInstalled.addListener(registerContextMenu);
chrome.runtime.onStartup.addListener(registerContextMenu);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab || typeof tab.id !== "number") {
    return;
  }

  const payload = {
    type: "DOWNLOAD_CONTEXT_TARGET",
    srcUrl: info.mediaType === "audio" || info.mediaType === "video" ? info.srcUrl : "",
    mediaType: info.mediaType || ""
  };

  const options = typeof info.frameId === "number" ? { frameId: info.frameId } : undefined;

  chrome.tabs.sendMessage(tab.id, payload, options, () => {
    // Fallback: if content script is not reachable but browser gave us a direct http(s) media URL
    if (chrome.runtime.lastError && payload.srcUrl && /^https?:/i.test(payload.srcUrl)) {
      chrome.downloads.download({ url: payload.srcUrl });
    }
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "DOWNLOAD_VIA_BROWSER") {
    return false;
  }

  chrome.downloads.download(
    {
      url: message.url,
      filename: message.filename || undefined,
      saveAs: false
    },
    (downloadId) => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      sendResponse({ ok: true, downloadId });
    }
  );

  return true;
});
