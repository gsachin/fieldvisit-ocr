from __future__ import annotations

import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


def render() -> str:
    app = create_app(Settings(database_url="sqlite://"))
    return yaml.safe_dump(app.openapi(), sort_keys=False, allow_unicode=True, width=120)


if __name__ == "__main__":
    target = ROOT / "contracts" / "openapi.yaml"
    target.parent.mkdir(parents=True, exist_ok=True)
    text = render()
    if "--check" in sys.argv:
        current = target.read_text(encoding="utf-8") if target.is_file() else ""
        if current != text:
            print("Service-template OpenAPI contract is stale")
            raise SystemExit(1)
        print("Service-template OpenAPI contract is current")
    else:
        target.write_text(text, encoding="utf-8")
        print(f"Wrote {target}")
