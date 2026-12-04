"""Shared 3-year live-commerce unit-economics model.

The GMV path is an explicit operating assumption, not a projection fitted from
the public competitor sample. Data-derived inputs (AOV, median price, category
mix) are shown separately in the UI so the two do not get conflated.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "config" / "finance.json"


def load_config() -> dict:
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def project(cfg: dict | None = None) -> list[dict]:
    cfg = cfg or load_config()
    growth = list(cfg["gmv_growth"])
    rows: list[dict] = []
    gmv = float(cfg["year1_gmv"])
    cumulative = 0.0

    for i, label in enumerate(cfg["year_labels"]):
        if i > 0:
            gmv *= 1 + growth[min(i - 1, len(growth) - 1)]

        revenue = gmv * cfg["take_rate"]
        cogs = gmv * (cfg["creator_commission_rate"] + cfg["fulfillment_rate"])
        gross_profit = revenue - cogs
        marketing = gmv * cfg["marketing_rate"]
        fixed_cost = cfg["fixed_cost_year1"] * (1 + cfg["fixed_cost_growth"]) ** i
        ebitda = gross_profit - marketing - fixed_cost
        tax = max(ebitda, 0) * cfg["tax_rate"]
        net_profit = ebitda - tax
        cumulative += net_profit

        rows.append(
            {
                "year": label,
                "gmv": round(gmv, 2),
                "revenue": round(revenue, 2),
                "cogs": round(cogs, 2),
                "gross_profit": round(gross_profit, 2),
                "marketing": round(marketing, 2),
                "fixed_cost": round(fixed_cost, 2),
                "ebitda": round(ebitda, 2),
                "tax": round(tax, 2),
                "net_profit": round(net_profit, 2),
                "cumulative_net": round(cumulative, 2),
            }
        )
    return rows


def break_even_month(rows: list[dict]) -> int | None:
    """Return the 1-based month in which cumulative net profit turns positive."""
    month = 0
    previous_cum = 0.0
    for row in rows:
        monthly = row["net_profit"] / 12
        for m in range(1, 13):
            month += 1
            if previous_cum + monthly * m >= 0:
                return month
        previous_cum = row["cumulative_net"]
    return None


def summary(rows: list[dict], cfg: dict | None = None) -> dict:
    cfg = cfg or load_config()
    be = break_even_month(rows)
    min_cum = min(r["cumulative_net"] for r in rows)
    return {
        "financing_ask": cfg["financing_ask"],
        "runway_months": cfg["runway_months"],
        "break_even_month": be,
        "max_funding_gap": round(abs(min(min_cum, 0)), 2),
        "year1_gmv": round(rows[0]["gmv"], 2),
        "year3_gmv": round(rows[-1]["gmv"], 2),
        "year3_net_profit": round(rows[-1]["net_profit"], 2),
        "year3_margin": round(rows[-1]["net_profit"] / rows[-1]["gmv"], 4),
    }


if __name__ == "__main__":
    rows = project()
    print(json.dumps({"projection": rows, "summary": summary(rows)}, ensure_ascii=False, indent=2))
