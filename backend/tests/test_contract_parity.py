from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
ANDROID_MODELS = (
    ROOT
    / "android/app/src/main/java/com/anitamedical/fieldvisit/data/ApiModels.kt"
)
SCRIPT = ROOT / "scripts/check_contract_parity.py"


def test_android_models_match_openapi():
    if not ANDROID_MODELS.is_file():
        pytest.skip("Android client is not present in this checkout.")

    result = subprocess.run(
        [sys.executable, str(SCRIPT)],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"
