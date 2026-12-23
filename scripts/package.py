"""Empaqueta Groove Spinner para Chrome Web Store y Firefox AMO sin dependencias."""

import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

INCLUDE_DIRS = ["src", "assets", "rules", "_locales"]
EXCLUDE_FILES = {
    "src/background/yt_parsers.js",  # Parser legacy no utilizado en store-build
}


def build_zip(manifest_name: str, out_name: str) -> Path:
    manifest_path = ROOT / manifest_name
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    version = manifest.get("version", "1.0.0")
    out_path = DIST / out_name.format(version=version)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(manifest_path, arcname="manifest.json")
        for rel_dir in INCLUDE_DIRS:
            base = ROOT / rel_dir
            if not base.exists():
                continue
            for file_path in sorted(base.rglob("*")):
                if file_path.is_file():
                    arc = file_path.relative_to(ROOT).as_posix()
                    if arc in EXCLUDE_FILES:
                        continue
                    zf.write(file_path, arcname=arc)
    return out_path


def main() -> None:
    chrome_zip = build_zip("manifest.json", "groove-spinner-chrome-{version}.zip")
    firefox_zip = build_zip("manifest.firefox.json", "groove-spinner-firefox-{version}.zip")
    print(f"OK Chrome : {chrome_zip} ({chrome_zip.stat().st_size} bytes)")
    print(f"OK Firefox: {firefox_zip} ({firefox_zip.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
