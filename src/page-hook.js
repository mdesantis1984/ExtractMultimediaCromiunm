(function initExtractMultimediaPageHook() {
  "use strict";

  if (window.__extractMultimediaHookInstalled) return;
  window.__extractMultimediaHookInstalled = true;

  const EVENT_NAME = "__extract_multimedia_detected__";

  function notify(detail) {
    if (!detail || !detail.url) return;
    try {
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
    } catch {
      // Ignore cross-realm or restricted dispatch failures
    }
  }

  function inspectMediaElement(el) {
    if (!el) return;
    const url = el.currentSrc || el.src || "";
    if (!url) return;
    const tag = el.tagName ? String(el.tagName).toUpperCase() : "";
    const kind = tag === "VIDEO" ? "video" : "audio";
    const duration =
      typeof el.duration === "number" && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : null;
    notify({
      url,
      kind,
      duration,
      mimeType: "",
      label: el.title || el.getAttribute?.("aria-label") || "",
      source: "runtime"
    });
  }

  // Capture detached or dynamic <audio>/<video> (e.g. new Audio(url) in web apps like Google Chat)
  const originalPlay = HTMLMediaElement.prototype.play;
  if (typeof originalPlay === "function") {
    HTMLMediaElement.prototype.play = function hookedPlay(...args) {
      inspectMediaElement(this);
      return originalPlay.apply(this, args);
    };
  }

  const originalLoad = HTMLMediaElement.prototype.load;
  if (typeof originalLoad === "function") {
    HTMLMediaElement.prototype.load = function hookedLoad(...args) {
      inspectMediaElement(this);
      return originalLoad.apply(this, args);
    };
  }

  // Capture audio/video blobs created via URL.createObjectURL
  const originalCreateObjectURL = URL.createObjectURL;
  if (typeof originalCreateObjectURL === "function") {
    URL.createObjectURL = function hookedCreateObjectURL(obj) {
      const url = originalCreateObjectURL.apply(this, arguments);
      try {
        if (obj && typeof obj.type === "string" && /^(audio|video)\//i.test(obj.type)) {
          notify({
            url,
            kind: obj.type.toLowerCase().startsWith("video/") ? "video" : "audio",
            duration: null,
            mimeType: obj.type,
            label: "",
            source: "blob"
          });
        }
      } catch {
        // Ignore inspection errors
      }
      return url;
    };
  }
})();
