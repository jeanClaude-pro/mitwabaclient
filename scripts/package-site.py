"""Package the validated Vite output with the Netlify rules for a direct upload."""

import json
import re
import shutil
import sys
import tomllib
from pathlib import Path


def package(commit: str, destination: Path) -> None:
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise SystemExit("Expected a full Git commit SHA")
    if destination.suffix != ".zip":
        raise SystemExit("Expected a ZIP destination")

    config = tomllib.loads(Path("netlify.toml").read_text(encoding="utf-8"))
    publish = Path(config["build"]["publish"])
    if publish != Path("dist"):
        raise SystemExit("Netlify must publish the validated dist directory")
    required = [
        "index.html", "manifest.webmanifest", "sw.js", "push-sw.js", "theme.js",
        "logo.svg", "icons/apple-touch-icon.png",
    ]
    manifest = json.loads((publish / "manifest.webmanifest").read_text(encoding="utf-8"))
    required.extend(icon["src"].removeprefix("/") for icon in manifest["icons"])
    for relative in required:
        if not (publish / relative).is_file():
            raise SystemExit(f"Missing production asset: {relative}")
    if not list((publish / "assets").glob("*.js")):
        raise SystemExit("Production JavaScript bundle is missing")

    for path in publish.rglob("*"):
        if path.is_symlink() or path.name.startswith(".") or path.suffix in {".pem", ".key"}:
            raise SystemExit(f"Unexpected file in publish directory: {path.relative_to(publish)}")

    redirects = []
    for rule in config["redirects"]:
        if rule.keys() - {"from", "to", "status", "force"}:
            raise SystemExit("Unsupported Netlify redirect property")
        status = f'{rule["status"]}{"!" if rule.get("force") else ""}'
        redirects.append(f'{rule["from"]} {rule["to"]} {status}')
    headers = []
    for rule in config["headers"]:
        if rule.keys() != {"for", "values"}:
            raise SystemExit("Unsupported Netlify header property")
        headers.append(rule["for"])
        headers.extend(f"  {key}: {value}" for key, value in rule["values"].items())

    (publish / "_redirects").write_text("\n".join(redirects) + "\n", encoding="utf-8")
    (publish / "_headers").write_text("\n".join(headers) + "\n", encoding="utf-8")
    (publish / "release.json").write_text(json.dumps({"commit": commit}), encoding="utf-8")
    shutil.make_archive(str(destination.with_suffix("")), "zip", root_dir=publish)


if __name__ == "__main__":
    package(sys.argv[1], Path(sys.argv[2]))
