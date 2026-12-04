"""Build the DuckDB database from raw CSVs and the three SQL layers.

Run from the project root:
    python scripts/build_database.py
"""
from __future__ import annotations

import os
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "processed" / "analysis.duckdb"
SQL_FILES = ["sql/01_staging.sql", "sql/02_clean.sql", "sql/03_analysis.sql"]

REQUIRED_RAW = [
    "data/raw/olist/olist_products_dataset.csv",
    "data/raw/olist/olist_order_items_dataset.csv",
    "data/raw/olist/olist_orders_dataset.csv",
    "data/raw/olist/olist_order_reviews_dataset.csv",
    "data/raw/olist/olist_sellers_dataset.csv",
    "data/raw/olist/product_category_name_translation.csv",
    "data/raw/marketplace/amazon-products.csv",
    "data/raw/marketplace/walmart-products.csv",
    "data/raw/marketplace/lazada-products.csv",
]


def split_statements(sql: str) -> list[str]:
    return [part.strip() for part in sql.split(";") if part.strip()]


def main() -> None:
    os.chdir(ROOT)
    missing = [p for p in REQUIRED_RAW if not (ROOT / p).exists()]
    if missing:
        raise FileNotFoundError(
            "缺少原始数据：\n  " + "\n  ".join(missing)
            + "\n先运行 python scripts/download_data.py，或按 README 手动放置。"
        )

    DB.parent.mkdir(parents=True, exist_ok=True)
    DB.unlink(missing_ok=True)
    con = duckdb.connect(str(DB))

    for rel in SQL_FILES:
        path = ROOT / rel
        print(f"running {rel} ...")
        for statement in split_statements(path.read_text(encoding="utf-8")):
            con.execute(statement)

    total = con.execute("SELECT COUNT(*) FROM competitor_products").fetchone()[0]
    valid = con.execute("SELECT SUM(is_valid) FROM competitor_products").fetchone()[0]
    platforms = con.execute("SELECT COUNT(DISTINCT platform) FROM competitor_products").fetchone()[0]
    print(f"competitor_products: {total:,} rows | {valid:,} valid | {platforms} platforms")

    if total != 30000:
        raise AssertionError(f"expected 30,000 rows, got {total:,}")
    con.close()


if __name__ == "__main__":
    main()
