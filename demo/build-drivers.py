"""Inline drive-common.js into each driver, write build/v3/<name>.built.js (comment line dropped)."""
from pathlib import Path

here = Path(__file__).parent
common = (here / "drive-common.js").read_text().replace("\n", "\n  ")
for name in ("drive-a", "drive-b", "drive-c"):
    src = (here / f"{name}.js").read_text()
    body = "\n".join(l for l in src.splitlines() if not l.startswith("//"))
    (here / "build" / "v3" / f"{name}.built.js").write_text(body.replace("/*COMMON*/", common))
    print("built", name)
