# Groove Spinner

Extensión de navegador (Manifest V3, Chrome y Firefox) que muestra un disco de vinilo giratorio flotante con sobre interactivo, brazo animado, Ambient Light en tiempo real, Modo Continuo (pop-out), temas visuales (`vinyl` / `lain`), temporizador para dormir, página de opciones (`options_ui`) y playlists locales.

> **Rama `store-build` (Etapas 6–14):** Sin scraping de HTML, sin cookies de sesión ni claves internas. Funciona sin API key (botón **Reproducir video de esta pestaña**, pegado de URL/ID con `oEmbed` público y playlists locales) y permite configurar **YouTube Data API v3 + OAuth** opcionalmente.

> **Aviso de no afiliación:** Extensión no oficial. No afiliada a YouTube ni a Google. YouTube es marca de Google LLC.

## Funcionalidades incluidas
- **Disco de vinilo flotante** con sobre desplegable, video recortado en círculo (`≥ 356×200 px`), velocidad/pitch, barra de progreso en anillo y animación para guardar el disco.
- **Ambient Light híbrido en tiempo real:** proyección del fotograma real (o modo clásico por sectores en OKLab), 4 modos, preset **Wired**, dithering, luces apagadas, mezcla `screen`/`normal`, escala adaptativa y hasta 60 fps.
- **Brazo del tocadiscos** escalable según tamaño del vinilo, con switch **Mostrar brazo** en el popup y en Opciones.
- **Temporizador para dormir** (15 / 30 / 60 min / fin del tema) con fade de volumen, atajo `T`, insignia clickeable en el sobre y persistencia entre pestañas.
- **Página de opciones y respaldo:** códigos compartibles de Ambient Light (`GSL1:...`), exportación/importación JSON de ajustes/playlists y sitios excluidos.
- **Modo Continuo (pop-out)** con tema `vinyl` / `lain` y sincronización multi-pestaña con un único escritor de estado.
- **Atajos globales configurables (`commands`):** `Alt+Shift+P` (play/pausa), `Alt+Shift+A` (Ambient Light), `Alt+Shift+S` (guardar/sacar disco).
- **Internacionalización:** `_locales/es` y `_locales/en` (`default_locale: "es"`).

## Instalación en modo desarrollador
- **Chrome / Edge / Brave:** `chrome://extensions` → **Modo de desarrollador** → **Cargar descomprimida** (`manifest.json`).
- **Firefox:** `about:debugging#/runtime/this-firefox` → **Cargar complemento temporal…** (`manifest.firefox.json`).

## Empaquetado para tiendas
```bash
python scripts/package.py
```
Genera `dist/groove-spinner-chrome-1.0.0.zip` y `dist/groove-spinner-firefox-1.0.0.zip`.

## Documentación
- [Arquitectura y decisiones técnicas](docs/ARCHITECTURE.md)
- [Configuración de Store build y Google Cloud](docs/STORE_CONFIG.md)
- [Política de privacidad (es/en)](docs/PRIVACY.md)
- [Justificación de permisos](docs/PERMISSIONS_JUSTIFICATION.md)
- [Textos de ficha para tiendas (es/en)](docs/STORE_LISTING.md)
- [Checklist manual de release](docs/RELEASE_CHECKLIST.md)
- [Licencia MIT](LICENSE)
