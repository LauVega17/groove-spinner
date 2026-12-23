# Guía de publicación v1.0.0 — Groove Spinner

## 1. Subir la rama y el tag al repo actual
```powershell
git push -u origin store-build --tags
```

## 2. (Opcional recomendado) Repo público separado para la tienda
Para no mezclar la rama `main` (Portfolio build) con la versión de tienda ni con la URL pública de privacidad:
1. Creá un repo público vacío en GitHub llamado **`groove-spinner`** (sin README ni `.gitignore`).
2. Desde esta carpeta, subí únicamente la rama `store-build` como `main` de ese nuevo repo:
   ```powershell
   git remote add store https://github.com/LauVega17/groove-spinner.git
   git push -u store store-build:main --tags
   ```
3. Activá **GitHub Pages** en ese repo para tener una URL pública de la política de privacidad (`docs/PRIVACY.md`).

## 3. Verificaciones finales antes de subir los ZIPs
- [ ] Confirmar visualmente que `assets/icons/icon{16,32,48,128}.png` no incluyan logos de YouTube ni Google.
- [ ] Reemplazar `https://vinyl-player.app/` en `rules/dnr_youtube.json` por un dominio propio (o el de GitHub Pages) si querés evitar el dominio placeholder, y volver a correr `python scripts/package.py`.
- [ ] Ejecutar las pruebas manuales de `docs/RELEASE_CHECKLIST.md`.
- [ ] Preparar **2–5 capturas 1280×800** (vinilo con halo, brazo y sobre; tema Lain; Ambient Light en página oscura y clara; popup; modo remoto en YouTube Music).

## 4. Subida a las tiendas
1. **Firefox Add-ons (AMO) — primero:**
   - Panel: https://addons.mozilla.org/developers/
   - Archivo: `dist/groove-spinner-firefox-1.0.0.zip`
   - Pegar textos de `docs/STORE_LISTING.md` y justificación de `docs/PERMISSIONS_JUSTIFICATION.md`.
   - Enlace de privacidad: tu URL pública de `docs/PRIVACY.md`.
   - Recolección de datos: **Ninguna** (`data_collection_permissions: { "required": ["none"] }` ya está en el manifest).
2. **Chrome Web Store — después:**
   - Panel: https://chrome.google.com/webstore/devconsole/ (requiere registro único de desarrollador).
   - Archivo: `dist/groove-spinner-chrome-1.0.0.zip`
   - Propósito único y justificación de permisos: copiar desde `docs/PERMISSIONS_JUSTIFICATION.md`.
   - Política de privacidad: URL pública de `docs/PRIVACY.md`.
   - Capturas 1280×800 + ícono 128×128 (`assets/icons/icon128.png`).
