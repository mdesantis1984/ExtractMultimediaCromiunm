(function initExtractMultimediaCore(globalScope) {
  "use strict";

  const MEDIA_TAGS = new Set(["AUDIO", "VIDEO"]);
  const EMBED_TAGS = new Set(["EMBED", "OBJECT"]);
  const SUPPORTED_PROTOCOLS = /^(https?:|blob:|data:)/i;

  const MIME_EXTENSIONS = {
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/ogg": "ogg",
    "audio/opus": "opus",
    "audio/webm": "webm",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/aac": "aac",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/flac": "flac",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/ogg": "ogv",
    "video/quicktime": "mov",
    "video/x-matroska": "mkv",
    "application/vnd.apple.mpegurl": "m3u8",
    "application/x-mpegurl": "m3u8"
  };

  const MEDIA_EXTENSION_RE = /\.(mp3|ogg|oga|opus|wav|m4a|aac|flac|webm|mp4|m4v|mov|ogv|mkv|m3u8)$/i;

  function isSupportedMediaUrl(url) {
    if (typeof url !== "string") return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    return SUPPORTED_PROTOCOLS.test(trimmed);
  }

  function resolveMediaUrl(rawUrl, baseUrl) {
    if (typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    if (!trimmed) return "";
    if (SUPPORTED_PROTOCOLS.test(trimmed)) return trimmed;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return "";
    if (!baseUrl) return "";
    try {
      const resolved = new URL(trimmed, baseUrl).href;
      return isSupportedMediaUrl(resolved) ? resolved : "";
    } catch {
      return "";
    }
  }

  function getAttr(el, name) {
    if (!el || typeof el.getAttribute !== "function") return "";
    return el.getAttribute(name) || "";
  }

  function inferKindFromMimeOrUrl(mimeType, url, fallback = "media") {
    const mime = (mimeType || "").toLowerCase();
    if (mime.startsWith("audio/")) return "audio";
    if (mime.startsWith("video/")) return "video";
    if (/\.(mp3|ogg|oga|opus|wav|m4a|aac|flac)(\?|$|#)/i.test(url || "")) return "audio";
    if (/\.(mp4|m4v|mov|ogv|mkv|webm|m3u8)(\?|$|#)/i.test(url || "")) return "video";
    return fallback;
  }

  function extractLabel(el) {
    return (
      getAttr(el, "title") ||
      getAttr(el, "aria-label") ||
      getAttr(el, "data-filename") ||
      ""
    ).trim();
  }

  function extractFromMediaElement(el, baseUrl) {
    const items = [];
    const kind = el.tagName === "AUDIO" ? "audio" : "video";
    const label = extractLabel(el);
    const duration =
      typeof el.duration === "number" && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : null;

    const directCandidates = [el.currentSrc, getAttr(el, "src"), el.src];
    const seen = new Set();

    for (const candidate of directCandidates) {
      const url = resolveMediaUrl(candidate, baseUrl);
      if (url && !seen.has(url)) {
        seen.add(url);
        items.push({
          url,
          kind,
          label,
          duration,
          mimeType: getAttr(el, "type").trim(),
          source: "dom"
        });
      }
    }

    const sources = typeof el.querySelectorAll === "function" ? el.querySelectorAll("source") : [];
    for (const sourceEl of sources) {
      const url = resolveMediaUrl(getAttr(sourceEl, "src") || sourceEl.src, baseUrl);
      if (url && !seen.has(url)) {
        seen.add(url);
        items.push({
          url,
          kind,
          label: label || extractLabel(sourceEl),
          duration,
          mimeType: getAttr(sourceEl, "type").trim(),
          source: "dom"
        });
      }
    }

    return items;
  }

  function extractFromEmbedElement(el, baseUrl) {
    const rawUrl = el.tagName === "OBJECT" ? getAttr(el, "data") : getAttr(el, "src");
    const mimeType = getAttr(el, "type").trim();
    const url = resolveMediaUrl(rawUrl, baseUrl);
    if (!url) return [];
    const isMediaMime = /^(audio|video)\//i.test(mimeType);
    const isMediaExt = MEDIA_EXTENSION_RE.test(url.split(/[?#]/)[0]);
    if (!isMediaMime && !isMediaExt) return [];

    return [
      {
        url,
        kind: inferKindFromMimeOrUrl(mimeType, url, "media"),
        label: extractLabel(el),
        duration: null,
        mimeType,
        source: "dom"
      }
    ];
  }

  function collectMediaFromRoot(root, baseUrl) {
    if (!root) return [];
    const results = [];
    const visited = new Set();

    function walk(node) {
      if (!node || visited.has(node)) return;
      visited.add(node);

      const tag = node.tagName ? String(node.tagName).toUpperCase() : "";
      if (MEDIA_TAGS.has(tag)) {
        results.push(...extractFromMediaElement(node, baseUrl));
      } else if (EMBED_TAGS.has(tag)) {
        results.push(...extractFromEmbedElement(node, baseUrl));
      }

      if (node.shadowRoot) {
        walk(node.shadowRoot);
      }

      const children = node.children || [];
      for (let i = 0; i < children.length; i += 1) {
        walk(children[i]);
      }
    }

    walk(root);
    return deduplicateMedia(results);
  }

  function findNearestMedia(targetEl, baseUrl, maxAncestorDepth = 6) {
    if (!targetEl) return null;

    // 1. Check target itself and its subtree
    const direct = collectMediaFromRoot(targetEl, baseUrl);
    if (direct.length > 0) return direct[0];

    // 2. Walk up ancestors (stop before BODY/HTML so unrelated clicks don't grab random page media)
    let current = targetEl.parentElement;
    let depth = 0;
    while (current && depth < maxAncestorDepth) {
      const tag = current.tagName ? String(current.tagName).toUpperCase() : "";
      if (tag === "BODY" || tag === "HTML") break;

      const found = collectMediaFromRoot(current, baseUrl);
      if (found.length > 0) return found[0];

      current = current.parentElement;
      depth += 1;
    }

    return null;
  }

  function sanitizeFilenameSegment(name) {
    return name
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function extensionFromMime(mimeType, kind) {
    const cleanMime = (mimeType || "").split(";")[0].trim().toLowerCase();
    if (MIME_EXTENSIONS[cleanMime]) return MIME_EXTENSIONS[cleanMime];
    if (kind === "audio") return "mp3";
    if (kind === "video") return "mp4";
    return "bin";
  }

  function deriveFilename(item) {
    const url = (item && item.url) || "";
    const kind = (item && item.kind) || "media";
    const mimeType = (item && item.mimeType) || "";
    const fallbackExt = extensionFromMime(mimeType, kind);

    if (url.startsWith("blob:")) {
      const rawId = url.split("/").pop() || String(Date.now());
      const safeId = sanitizeFilenameSegment(rawId).slice(0, 32) || String(Date.now());
      return `${kind}-${safeId}.${fallbackExt}`;
    }

    if (url.startsWith("data:")) {
      const match = url.match(/^data:([^;,]+)/i);
      const dataExt = extensionFromMime(match ? match[1] : mimeType, kind);
      return `${kind}-${Date.now()}.${dataExt}`;
    }

    try {
      const parsed = new URL(url);
      let rawSegment = decodeURIComponent(parsed.pathname.split("/").pop() || "");
      // Also handle query-like characters accidentally embedded in pathname in malformed URLs
      const sanitized = sanitizeFilenameSegment(rawSegment);
      if (sanitized && MEDIA_EXTENSION_RE.test(sanitized)) {
        return sanitized;
      }
      if (sanitized && /\.[a-z0-9]{2,5}$/i.test(sanitized)) {
        return sanitized;
      }
    } catch {
      // Fall through to generic name
    }

    const label = sanitizeFilenameSegment((item && item.label) || "");
    if (label) {
      return `${label}.${fallbackExt}`;
    }

    return `${kind}.${fallbackExt}`;
  }

  function deduplicateMedia(items) {
    const map = new Map();
    for (const item of items || []) {
      if (!item || !isSupportedMediaUrl(item.url)) continue;
      const existing = map.get(item.url);
      if (!existing) {
        map.set(item.url, { ...item });
      } else {
        if (!existing.label && item.label) existing.label = item.label;
        if (!existing.duration && item.duration) existing.duration = item.duration;
        if (!existing.mimeType && item.mimeType) existing.mimeType = item.mimeType;
        if (existing.kind === "media" && item.kind && item.kind !== "media") {
          existing.kind = item.kind;
        }
      }
    }
    return Array.from(map.values());
  }

  function formatDuration(seconds) {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
      return "";
    }
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (hrs > 0) {
      return `${hrs}:${pad(mins)}:${pad(secs)}`;
    }
    return `${mins}:${pad(secs)}`;
  }

  const api = {
    isSupportedMediaUrl,
    resolveMediaUrl,
    collectMediaFromRoot,
    findNearestMedia,
    deriveFilename,
    deduplicateMedia,
    formatDuration
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.ExtractMultimediaCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
