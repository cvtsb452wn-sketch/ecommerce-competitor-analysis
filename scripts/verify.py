"""Assert the deliverables exist and the core tables are sane."""
from __future__ import annotations

import sys
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "processed" / "analysis.duckdb"
CHARTS = [
    "01_monthly_gmv.png", "02_platform_price.png", "03_category_mix.png",
    "04_price_bands.png", "05_price_rating.png", "06_finance.png",
]
PAGES = ["index.html", "competitors.html", "finance.html"]


def fail(message: str) -> None:
    print("FAIL:", message)
    raise SystemExit(1)


def main() -> None:
    if not DB.exists():
        fail(f"database missing: {DB}")
    con = duckdb.connect(str(DB), read_only=True)

    total = con.execute("SELECT COUNT(*) FROM competitor_products").fetchone()[0]
    valid = con.execute("SELECT SUM(is_valid) FROM competitor_products").fetchone()[0]
    platforms = con.execute("SELECT COUNT(DISTINCT platform) FROM competitor_products").fetchone()[0]
    categories = con.execute("SELECT COUNT(DISTINCT category_std) FROM competitor_products").fetchone()[0]
    null_price = con.execute("SELECT COUNT(*) FROM competitor_products WHERE price_usd IS NULL").fetchone()[0]

    checks = [
        ("30,000 competitor rows", total == 30000, f"{total:,}"),
        ("valid rows >= 29,700", valid >= 29700, f"{valid:,}"),
        ("4 platforms", platforms == 4, str(platforms)),
        ("11 categories", categories == 11, str(categories)),
        ("null price <= 5", null_price <= 5, str(null_price)),
    ]

    for name, ok, value in checks:
        print(f"{'PASS' if ok else 'FAIL'}  {name}: {value}")
        if not ok:
            raise SystemExit(1)

    for name in CHARTS:
        path = ROOT / "charts" / name
        if not path.exists() or path.stat().st_size < 20_000:
            fail(f"chart missing or too small: {path}")
    print(f"PASS  {len(CHARTS)} chart PNGs")

    for name in PAGES:
        path = ROOT / "site" / name
        if not path.exists() or path.stat().st_size < 2_000:
            fail(f"page missing: {path}")
    print(f"PASS  {len(PAGES)} static pages")

    dashboard = ROOT / "site" / "data" / "dashboard.js"
    if not dashboard.exists() or dashboard.stat().st_size < 500_000:
        fail(f"dashboard.js missing or small: {dashboard}")
    print(f"PASS  dashboard.js ({dashboard.stat().st_size/1024:.0f} KB)")

    for rel in ["README.md", "docs/methodology.md", "docs/data_dictionary.md", "sql/02_clean.sql"]:
        if not (ROOT / rel).exists():
            fail(f"document missing: {rel}")
    print("PASS  docs and SQL files")

    print("\nAll checks passed.")


if __name__ == "__main__":
    main()
