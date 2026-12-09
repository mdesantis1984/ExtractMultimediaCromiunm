# Arquitectura — Extract Multimedia

[Español](architecture.md) | [English](architecture.en.md)

## Componentes

1. **`src/media-core.js`** — Módulo puro compatible con navegador y Node.js:
   - Recorre el DOM y Shadow DOM abiertos buscando `<audio>`, `<video>`, `<source>`, `<embed>` y `<object>`.
   - Resuelve el elemento multimedia más cercano al nodo donde se hizo clic derecho (`findNearestMedia`).
   - Normaliza URLs, deduplica resultados y genera nombres de archivo seguros (`deriveFilename`).
2. **`src/page-hook.js` (`world: "MAIN"`)** — Observador pasivo mínimo que intercepta `HTMLMediaElement.prototype.play`, `HTMLMediaElement.prototype.load` y `URL.createObjectURL` (solo blobs `audio/*` y `video/*`) y emite eventos `CustomEvent` hacia el content script.
3. **`src/content.js` (`ISOLATED` world)** — Recibe eventos del hook, registra el último elemento sobre el que se abrió el menú contextual, responde al popup en todos los frames y ejecuta descargas con credenciales de sesión (o delega al service worker si CORS bloquea `fetch`).
4. **`src/background.js` (Service Worker)** — Registra la opción de menú contextual `Download multimedia` (`contexts: ["all"]`) y provee el fallback `chrome.downloads.download`.
5. **`src/popup.{html,css,js}`** — Interfaz de barra de herramientas que consulta todos los frames de la pestaña activa con `chrome.scripting.executeScript`.

## Permisos de Manifest V3

| Permiso | Motivo |
| --- | --- |
| `contextMenus` | Registrar la opción **Download multimedia** en el menú contextual. |
| `downloads` | Descargar archivos cross-origin cuando `fetch` en página falla por CORS. |
| `activeTab` | Acceder a la pestaña activa cuando el usuario abre el popup. |
| `scripting` | Recolectar multimedia de todos los frames de la pestaña activa al abrir el popup. |
