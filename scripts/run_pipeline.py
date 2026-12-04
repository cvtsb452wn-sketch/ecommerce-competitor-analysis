"""Run the full local pipeline: SQL -> exports -> charts -> verification."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STEPS = [
    "scripts/build_database.py",
    "scripts/export_dashboard.py",
    "scripts/make_charts.py",
    "scripts/verify.py",
]


def main() -> None:
    for step in STEPS:
        print(f"\n=== {step} ===")
        subprocess.run([sys.executable, "-I", step], cwd=ROOT, check=True)
    print("\nPipeline complete. Open site/index.html in a browser.")


if __name__ == "__main__":
    main()
