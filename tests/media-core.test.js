const test = require("node:test");
const assert = require("node:assert/strict");

const {
  collectMediaFromRoot,
  findNearestMedia,
  deriveFilename,
  deduplicateMedia,
  formatDuration,
  isSupportedMediaUrl
} = require("../src/media-core.js");

function makeEl(tag, attrs = {}, children = [], extra = {}) {
  const el = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    parentElement: null,
    children: [],
    shadowRoot: extra.shadowRoot || null,
    currentSrc: extra.currentSrc || "",
    src: attrs.src || extra.src || "",
    duration: extra.duration ?? NaN,
    poster: attrs.poster || "",
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    },
    querySelectorAll(selector) {
      const tags = selector.split(",").map((s) => s.trim().toUpperCase());
      const matches = [];
      const walk = (node) => {
        for (const child of node.children || []) {
          if (tags.includes(child.tagName)) {
            matches.push(child);
          }
          walk(child);
        }
      };
      walk(this);
      return matches;
    }
  };
  for (const child of children) {
    child.parentElement = el;
    el.children.push(child);
  }
  return el;
}

test("isSupportedMediaUrl accepts http, https, blob, and data URLs and rejects empty or javascript", () => {
  assert.equal(isSupportedMediaUrl("https://example.com/audio.mp3"), true);
  assert.equal(isSupportedMediaUrl("http://localhost:8080/clip.webm"), true);
  assert.equal(isSupportedMediaUrl("blob:https://chat.google.com/1234-5678"), true);
  assert.equal(isSupportedMediaUrl("data:audio/ogg;base64,T2dnUw=="), true);
  assert.equal(isSupportedMediaUrl(""), false);
  assert.equal(isSupportedMediaUrl("   "), false);
  assert.equal(isSupportedMediaUrl("javascript:void(0)"), false);
  assert.equal(isSupportedMediaUrl(null), false);
});

test("collectMediaFromRoot extracts audio, video, source children, and nested shadow DOM media", () => {
  const audio = makeEl("audio", { src: "https://cdn.example.com/voice.ogg", title: "Voice note" }, [], {
    currentSrc: "https://cdn.example.com/voice.ogg",
    duration: 81.4
  });
  const source1 = makeEl("source", { src: "https://cdn.example.com/clip.mp4", type: "video/mp4" });
  const source2 = makeEl("source", { src: "https://cdn.example.com/clip.webm", type: "video/webm" });
  const video = makeEl("video", {}, [source1, source2], { duration: 15 });

  const shadowAudio = makeEl("audio", { src: "blob:https://chat.google.com/abc-def" }, [], {
    currentSrc: "blob:https://chat.google.com/abc-def",
    duration: 26
  });
  const shadowHost = makeEl("div", {}, [], { shadowRoot: makeEl("div", {}, [shadowAudio]) });
  const root = makeEl("body", {}, [audio, video, shadowHost]);

  const items = collectMediaFromRoot(root, "https://chat.google.com/u/1/app/chat/abc");
  assert.equal(items.length, 4);
  assert.equal(items[0].kind, "audio");
  assert.equal(items[0].url, "https://cdn.example.com/voice.ogg");
  assert.equal(items[0].label, "Voice note");
  assert.equal(items[0].duration, 81.4);

  assert.equal(items[1].kind, "video");
  assert.equal(items[1].url, "https://cdn.example.com/clip.mp4");
  assert.equal(items[1].mimeType, "video/mp4");

  assert.equal(items[2].kind, "video");
  assert.equal(items[2].url, "https://cdn.example.com/clip.webm");

  assert.equal(items[3].kind, "audio");
  assert.equal(items[3].url, "blob:https://chat.google.com/abc-def");
});

test("collectMediaFromRoot resolves relative URLs against baseUrl", () => {
  const audio = makeEl("audio", { src: "/media/note.mp3" });
  const root = makeEl("body", {}, [audio]);
  const items = collectMediaFromRoot(root, "https://example.org/chat/room");
  assert.equal(items.length, 1);
  assert.equal(items[0].url, "https://example.org/media/note.mp3");
});

test("findNearestMedia finds direct audio/video, child media, or ancestor-scoped media for custom players", () => {
  const playBtn = makeEl("button", { "aria-label": "Play" });
  const waveform = makeEl("div", { class: "waveform" });
  const hiddenAudio = makeEl("audio", { src: "https://chat.google.com/voice/1.ogg" }, [], {
    currentSrc: "https://chat.google.com/voice/1.ogg"
  });
  const playerCard = makeEl("div", { class: "voice-card" }, [playBtn, waveform, hiddenAudio]);
  const unrelatedVideo = makeEl("video", { src: "https://example.com/other.mp4" });
  const body = makeEl("body", {}, [playerCard, unrelatedVideo]);

  // Clicking directly on the audio element
  const direct = findNearestMedia(hiddenAudio, "https://chat.google.com");
  assert.equal(direct.url, "https://chat.google.com/voice/1.ogg");

  // Clicking on the waveform inside the custom player card finds the sibling audio
  const fromWaveform = findNearestMedia(waveform, "https://chat.google.com");
  assert.equal(fromWaveform.url, "https://chat.google.com/voice/1.ogg");

  // Clicking on the player card container finds the descendant audio
  const fromCard = findNearestMedia(playerCard, "https://chat.google.com");
  assert.equal(fromCard.url, "https://chat.google.com/voice/1.ogg");

  // Clicking on an empty unrelated div returns null when not near media
  const emptyDiv = makeEl("div");
  body.children.push(emptyDiv);
  emptyDiv.parentElement = body;
  const fromEmpty = findNearestMedia(emptyDiv, "https://chat.google.com");
  // Should still find media only if within the ancestor walk limit; body has media,
  // but we do NOT want clicking random body text to silently grab an unrelated media element
  // unless the caller explicitly falls back to page media.
  assert.equal(fromEmpty, null);
});

test("deriveFilename builds safe filenames from URLs, mime types, and fallbacks", () => {
  assert.equal(
    deriveFilename({ url: "https://cdn.example.com/path/recording_01.mp3?token=abc", kind: "audio" }),
    "recording_01.mp3"
  );
  assert.equal(
    deriveFilename({ url: "blob:https://chat.google.com/1234-5678", kind: "audio", mimeType: "audio/ogg" }),
    "audio-1234-5678.ogg"
  );
  assert.equal(
    deriveFilename({ url: "https://chat.google.com/download?id=99", kind: "video", mimeType: "video/webm" }),
    "video.webm"
  );
  assert.equal(
    deriveFilename({ url: "https://example.com/bad:name*file.wav", kind: "audio" }),
    "bad_name_file.wav"
  );
});

test("deduplicateMedia merges duplicate URLs keeping richest metadata", () => {
  const list = [
    { url: "https://example.com/a.mp3", kind: "audio", label: "", duration: null, mimeType: "" },
    { url: "https://example.com/a.mp3", kind: "audio", label: "Voice 1", duration: 42, mimeType: "audio/mpeg" },
    { url: "https://example.com/b.mp4", kind: "video", label: "Clip", duration: 10, mimeType: "video/mp4" }
  ];
  const deduped = deduplicateMedia(list);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].label, "Voice 1");
  assert.equal(deduped[0].duration, 42);
  assert.equal(deduped[0].mimeType, "audio/mpeg");
});

test("formatDuration formats seconds as mm:ss or hh:mm:ss", () => {
  assert.equal(formatDuration(81.4), "1:21");
  assert.equal(formatDuration(26), "0:26");
  assert.equal(formatDuration(3661), "1:01:01");
  assert.equal(formatDuration(NaN), "");
  assert.equal(formatDuration(Infinity), "");
});
