"""Export processed tables to CSV and the static site's dashboard.json."""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import duckdb
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from finance_model import load_config, project, summary  # noqa: E402

DB = ROOT / "data" / "processed" / "analysis.duckdb"
PROCESSED = ROOT / "data" / "processed"
SITE_DATA = ROOT / "site" / "data"
SITE_DATA.mkdir(parents=True, exist_ok=True)


def records(con: duckdb.DuckDBPyConnection, sql: str) -> list[dict]:
    df = con.execute(sql).fetchdf()
    return json.loads(df.to_json(orient="records", force_ascii=False, date_format="iso"))


def one(con: duckdb.DuckDBPyConnection, sql: str) -> dict:
    df = con.execute(sql).fetchdf()
    return json.loads(df.to_json(orient="records", force_ascii=False, date_format="iso"))[0]


def main() -> None:
    con = duckdb.connect(str(DB), read_only=True)

    # Committed, human-readable outputs
    for table in ["competitor_products", "platform_summary", "category_summary", "price_bands", "data_quality"]:
        con.execute(
            f"COPY (SELECT * FROM {table}) TO '{PROCESSED / (table + '.csv')}' "
            "(HEADER, DELIMITER ',')"
        )

    monthly = con.execute(
        "SELECT strftime(month, '%Y-%m') AS month, gmv_usd, orders, items, aov_usd "
        "FROM monthly_gmv ORDER BY month"
    ).fetchdf()
    monthly_records = json.loads(monthly.to_json(orient="records", force_ascii=False))

    cfg = load_config()
    projection = project(cfg)
    fin_summary = summary(projection, cfg)
    context = one(con, "SELECT * FROM finance_context")
    kpis = one(con, "SELECT * FROM kpis")

    payload = {
        "meta": {
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "title": "电商竞品分析与直播选品测算",
            "records": kpis["total_records"],
            "valid_records": kpis["valid_records"],
            "sources": [
                "Olist Brazilian E-Commerce Public Dataset (Kaggle)",
                "Amazon products sample (Bright Data)",
                "Walmart products sample (Bright Data)",
                "Lazada products sample (Bright Data)",
            ],
            "charts": [
                "01_monthly_gmv.png",
                "02_platform_price.png",
                "03_category_mix.png",
                "04_price_bands.png",
                "05_price_rating.png",
                "06_finance.png",
            ],
        },
        "kpis": kpis,
        "platforms": records(con, "SELECT * FROM platform_summary ORDER BY n_records DESC"),
        "categories": records(con, "SELECT * FROM category_summary ORDER BY n_records DESC"),
        "price_bands": records(con, "SELECT * FROM price_bands ORDER BY platform, band_order"),
        "monthly": monthly_records,
        "scatter": records(con, "SELECT * FROM scatter_points"),
        "top_table": records(con, "SELECT * FROM top_table"),
        "sellers": records(con, "SELECT * FROM seller_summary LIMIT 15"),
        "quality": records(con, "SELECT * FROM data_quality ORDER BY n_records DESC"),
        "finance": {
            "assumptions": cfg,
            "context": context,
            "projection": projection,
            "summary": fin_summary,
        },
    }

    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    out = SITE_DATA / "dashboard.json"
    out.write_text(text, encoding="utf-8")
    js = SITE_DATA / "dashboard.js"
    js.write_text("window.DASHBOARD = " + text + ";\n", encoding="utf-8")
    print(f"wrote {out.relative_to(ROOT)} ({out.stat().st_size/1024:.0f} KB)")
    print(f"wrote {js.relative_to(ROOT)} ({js.stat().st_size/1024:.0f} KB)")
    print(json.dumps(kpis, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
