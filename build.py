"""Skleja src/ w jeden plik dist/index.html (uruchom: python3 build.py)."""
import re, pathlib
root = pathlib.Path(__file__).parent
src = root / "src"
strip = lambda s: re.sub(r"if \(typeof module[\s\S]*$", "", s)
page = (src / "page.html").read_text(encoding="utf-8")
page = (page.replace("/*THREE*/", (src / "vendor" / "three.min.js").read_text(encoding="utf-8"))
            .replace("/*CORE*/", strip((src / "core.js").read_text(encoding="utf-8")))
            .replace("/*SIM*/", strip((src / "sim.js").read_text(encoding="utf-8")))
            .replace("/*TASKS*/", strip((src / "tasks.js").read_text(encoding="utf-8")))
            .replace("/*UI*/", (src / "ui.js").read_text(encoding="utf-8")))
out = root / "dist" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_text(page, encoding="utf-8")
print(f"OK -> {out} ({len(page)} znaków)")
# kopia dla strony GitHub Pages (wersja online: docs/app/)
web = root / "docs" / "app" / "index.html"
web.parent.mkdir(parents=True, exist_ok=True)
web.write_text(page, encoding="utf-8")
