# Extract Multimedia

> **Extrae y descarga cualquier audio, video o componente multimedia desde cualquier página en Microsoft Edge y Google Chrome.**

Extensión liviana Chromium Manifest V3 sin paso de compilación, compatible con Edge y Chrome, con popup en la barra de herramientas y opción en el menú contextual.

[Documentación](docs/architecture.md) · [Instalación](#prueba-rápida) · [Arquitectura](docs/architecture.md) · [Español](README.md) | [English](README.en.md)

Pensada para usuarios de Edge y Chrome que necesitan descargar audios, notas de voz o videos embebidos en aplicaciones web (por ejemplo Google Chat) con un clic.

## Problema y diferenciador

Muchas aplicaciones web modernas reproducen notas de voz o videos mediante reproductores personalizados, Shadow DOM, `blob:` URLs o recursos autenticados por cookies, donde el clic derecho nativo del navegador no ofrece "Guardar audio como...".

- **Doble vía de extracción.** Escanea `<audio>`, `<video>`, `<source>`, `<embed>`/`<object>` (incluyendo iframes y Shadow DOM abiertos) y además observa en tiempo de ejecución elementos creados por JavaScript (`HTMLMediaElement.prototype.play`/`load` y `URL.createObjectURL`). Evidencia: [`src/media-core.js`](src/media-core.js), [`src/page-hook.js`](src/page-hook.js).
- **Descarga en contexto de página con fallback.** Descarga `blob:`, `data:` y URLs autenticadas desde el contexto de la pestaña, y cae a `chrome.downloads.download` ante restricciones CORS. Evidencia: [`src/content.js`](src/content.js), [`src/background.js`](src/background.js).
- **Cero dependencias en tiempo de ejecución.** Se carga directamente como extensión descomprimida en `edge://extensions` y `chrome://extensions`. Evidencia: [`manifest.json`](manifest.json).

## Estado

Versión `1.0.0`. Cada estado se mantiene separado a propósito.

- **Implementado** (código en este repositorio): extensión MV3 completa (`manifest.json`, `src/`, `icons/`) y suite de tests unitarios (`tests/media-core.test.js`).
- **Verificado**: tests unitarios en verde (`npm test`, 7/7 pasando con Node 22).
- **Publicado**: repositorio público en GitHub (`mdesantis1984/ExtractMultimediaCromiunm`), ramas `main` y `develop`. Sin release empaquetado todavía.
- **Planificado**: ninguno por el momento.

## Prueba rápida

Prerrequisitos: Node.js 22+ (solo para ejecutar tests) y Microsoft Edge o Google Chrome.

1. Ejecutar tests unitarios desde la raíz del repositorio:

```bash
npm test
```

Señal de éxito: `7` tests pasando, `0` fallos.

2. Cargar la extensión en el navegador:
   - **Microsoft Edge**: abrir `edge://extensions` → activar **Modo de desarrollador** → **Cargar descomprimida** → seleccionar la carpeta del repositorio.
   - **Google Chrome**: abrir `chrome://extensions` → activar **Modo de desarrollador** → **Cargar descomprimida** → seleccionar la carpeta del repositorio.

Señal de éxito: aparece **Extract Multimedia** sin errores en la lista de extensiones; al hacer clic en el ícono se abre el listado de multimedia y el clic derecho muestra **Download multimedia**.

## Flujo de arquitectura

### Detección y descarga

El content script aislado escanea el DOM y recibe eventos de un hook liviano en el mundo `MAIN` para medios instanciados por JS; el popup consulta todos los frames y el menú contextual resuelve el medio más cercano al clic derecho.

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

## Capacidades y límites

| Capacidad | Evidencia | Límite |
| --- | --- | --- |
| Escaneo de `<audio>`, `<video>`, `<source>`, `<embed>`, `<object>` | [`src/media-core.js`](src/media-core.js) | Solo Shadow DOM abiertos (`open`); iframes cross-origin restringidos por políticas del navegador. |
| Captura de medios dinámicos (`new Audio()`, `blob:`) | [`src/page-hook.js`](src/page-hook.js) | Requiere que el medio se haya cargado o reproducido al menos una vez si la app lo carga bajo demanda. |
| Descarga desde menú contextual y popup | [`src/content.js`](src/content.js), [`src/popup.js`](src/popup.js) | Streams cifrados con DRM/EME (p. ej. Widevine) no son descargables. |

## Explorar el repositorio

| Ruta | Qué contiene |
| --- | --- |
| [`manifest.json`](manifest.json) | Manifiesto Manifest V3 compatible con Edge y Chrome |
| [`src/media-core.js`](src/media-core.js) | Lógica pura y testeable de extracción, búsqueda de medio cercano y nombres de archivo |
| [`src/page-hook.js`](src/page-hook.js) | Observador liviano en `MAIN` world para medios dinámicos y `blob:` |
| [`src/content.js`](src/content.js) | Content script: coordinación de escaneo, menú contextual y descarga |
| [`src/background.js`](src/background.js) | Service worker: registro de menú contextual y fallback `chrome.downloads` |
| [`src/popup.html`](src/popup.html) | Interfaz del popup de la extensión (`popup.css`, `popup.js`) |
| [`tests/media-core.test.js`](tests/media-core.test.js) | Tests unitarios con `node --test` |
| [`docs/architecture.md`](docs/architecture.md) | Detalle de arquitectura y permisos |

## Licencia y release

Sin archivo de licencia asignado todavía (pendiente de definición del propietario). Repositorio público (`mdesantis1984/ExtractMultimediaCromiunm`). Release: no publicado.
