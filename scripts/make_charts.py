"""Render the six portfolio charts with matplotlib.

Run from the project root after scripts/build_database.py:
    python scripts/make_charts.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import duckdb
import matplotlib

matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.font_manager as fm
import matplotlib.pyplot as plt
import matplotlib.ticker as mtick
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from finance_model import load_config, project, summary  # noqa: E402

DB = ROOT / "data" / "processed" / "analysis.duckdb"
OUT = ROOT / "charts"
OUT.mkdir(exist_ok=True)

# Reference palette (dataviz skill, validated for light surface)
BLUE = "#257de0"
ORANGE = "#f47230"
AQUA = "#00b894"
YELLOW = "#f2a600"
MAGENTA = "#ee7fac"
GREEN = "#0aac23"
RED = "#dc3c3d"
INK = "#191919"
MUTED = "#666666"
GRID = "#e7e7e7"
AXIS = "#c2c2c2"
SURFACE = "#ffffff"
BLUE_RAMP = ["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0f4a96"]

CJK_FONTS = ["Microsoft YaHei", "SimHei", "PingFang SC", "Noto Sans CJK SC",
             "WenQuanYi Zen Hei", "Arial Unicode MS"]
_available = {f.name for f in fm.fontManager.ttflist}
CJK_FONT = next((name for name in CJK_FONTS if name in _available), "DejaVu Sans")

plt.rcParams.update(
    {
        "font.sans-serif": [CJK_FONT, "DejaVu Sans"],
        "font.family": "sans-serif",
        "axes.unicode_minus": False,
        "figure.facecolor": SURFACE,
        "axes.facecolor": SURFACE,
        "savefig.facecolor": SURFACE,
        "text.color": INK,
        "axes.labelcolor": MUTED,
        "xtick.color": MUTED,
        "ytick.color": MUTED,
        "axes.edgecolor": AXIS,
        "axes.linewidth": 1.0,
        "grid.color": GRID,
        "grid.linewidth": 1.0,
        "grid.linestyle": "-",
        "text.parse_math": False,
    }
)


def con():
    return duckdb.connect(str(DB), read_only=True)


def style(ax, grid_axis="y"):
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color(AXIS)
    ax.spines["bottom"].set_color(AXIS)
    ax.grid(axis=grid_axis, color=GRID, linewidth=1)
    ax.set_axisbelow(True)
    ax.tick_params(length=0, labelsize=9)


def title(ax, main, sub=None):
    ax.set_title(main, loc="left", fontsize=17, fontweight="bold", pad=18 if sub else 12)
    if sub:
        ax.text(
            0,
            1.015,
            sub,
            transform=ax.transAxes,
            fontsize=10,
            color=MUTED,
            ha="left",
            va="bottom",
        )


def source(target, text, y=-0.18):
    """Place a source note below the plot; works with an Axes or a Figure."""
    if hasattr(target, "transAxes"):
        target.text(0.0, y, text, transform=target.transAxes, fontsize=8,
                    color="#8a8a8a", ha="left", va="top")
    else:
        target.text(0.01, y, text, fontsize=8, color="#8a8a8a", ha="left", va="top")


def save(fig, name):
    path = OUT / name
    fig.savefig(path, dpi=170, bbox_inches="tight", pad_inches=0.28)
    plt.close(fig)
    print("saved", path.relative_to(ROOT))


def kfmt(x, _pos=None):
    if abs(x) >= 1000:
        return f"${x/1000:.0f}K"
    return f"${x:.0f}"


# ---------------------------------------------------------------- 1. GMV trend
def chart_monthly():
    df = con().execute("SELECT * FROM monthly_gmv ORDER BY month").fetchdf()
    df["month"] = pd.to_datetime(df["month"])
    # Remove the two stub months at the boundary; the rest are complete months.
    df = df[(df["month"] >= "2017-01-01") & (df["month"] <= "2018-08-01")]

    fig, ax = plt.subplots(figsize=(12, 6.4), constrained_layout=True)
    ax.plot(df["month"], df["gmv_usd"], color=BLUE, linewidth=2.2, zorder=3)
    ax.fill_between(df["month"], df["gmv_usd"], color=BLUE, alpha=0.10, zorder=2)

    peak = df.loc[df["gmv_usd"].idxmax()]
    ax.scatter([peak["month"]], [peak["gmv_usd"]], s=64, color=BLUE, edgecolor=SURFACE, linewidth=2, zorder=4)
    ax.annotate(
        f"{peak['month']:%Y-%m}\n${peak['gmv_usd']/1000:.1f}K",
        xy=(peak["month"], peak["gmv_usd"]),
        xytext=(12, 18),
        textcoords="offset points",
        fontsize=9.5,
        color=INK,
        fontweight="bold",
    )

    ax.set_ylim(0, df["gmv_usd"].max() * 1.22)
    ax.yaxis.set_major_formatter(mtick.FuncFormatter(kfmt))
    ax.xaxis.set_major_locator(mdates.MonthLocator(interval=4))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))
    plt.setp(ax.get_xticklabels(), rotation=0, fontsize=8.5)
    ax.tick_params(axis="x", pad=8)
    style(ax)
    title(
        ax,
        "Olist 月度 GMV：2017 年 11 月大促后进入增长平台期",
        "真实订单口径 · BRL 按固定汇率折算 USD · 仅保留完整月份",
    )
    source(
        ax,
        "数据：Olist Brazilian E-Commerce Public Dataset（2017-01 至 2018-08）｜图：01_monthly_gmv.png",
        y=-0.14,
    )
    save(fig, "01_monthly_gmv.png")


# ------------------------------------------------------- 2. Platform median price
def chart_platform_price():
    df = con().execute(
        "SELECT platform, n_valid, median_price_usd, rating_coverage FROM platform_summary ORDER BY median_price_usd"
    ).fetchdf()

    fig, ax = plt.subplots(figsize=(11, 5.6), constrained_layout=True)
    bars = ax.barh(df["platform"], df["median_price_usd"], height=0.36, color=BLUE, zorder=3)
    for bar, (_, row) in zip(bars, df.iterrows()):
        ax.text(
            bar.get_width() + 0.55,
            bar.get_y() + bar.get_height() / 2,
            f"${row['median_price_usd']:.1f}",
            va="center",
            fontsize=10.5,
            fontweight="bold",
            color=INK,
        )
    ax.set_yticks(
        range(len(df)),
        [f"{r.platform}\n{int(r.n_valid):,} 条有效" for r in df.itertuples()],
        fontsize=9.5,
    )
    ax.set_xlim(0, 33)
    ax.xaxis.set_major_formatter(mtick.FuncFormatter(lambda x, _: f"${x:.0f}"))
    style(ax, grid_axis="x")
    title(
        ax,
        "平台价格中位数：Amazon 最高，Lazada 最低",
        "统一折算为 USD；仅统计通过价格与品类校验的商品",
    )
    source(
        ax,
        "样本：Olist 27,000 / Amazon 1,000 / Walmart 1,000 / Lazada 1,000 条｜图：02_platform_price.png",
        y=-0.15,
    )
    save(fig, "02_platform_price.png")


# ------------------------------------------------------------ 3. Category mix
def chart_categories():
    df = con().execute(
        "SELECT category_std, n_records, product_share FROM category_summary ORDER BY n_records DESC LIMIT 10"
    ).fetchdf()
    df = df.sort_values("product_share")

    colors = [BLUE if c != "其他" else "#c2c2c2" for c in df["category_std"]]
    fig, ax = plt.subplots(figsize=(11, 6.2), constrained_layout=True)
    bars = ax.barh(df["category_std"], df["product_share"] * 100, height=0.48, color=colors, zorder=3)
    for bar, share in zip(bars, df["product_share"]):
        ax.text(
            bar.get_width() + 0.35,
            bar.get_y() + bar.get_height() / 2,
            f"{share*100:.1f}%",
            va="center",
            fontsize=9.5,
            fontweight="bold",
            color=INK,
        )

    ax.set_xlim(0, 42)
    ax.xaxis.set_major_formatter(mtick.FuncFormatter(lambda x, _: f"{x:.0f}%"))
    style(ax, grid_axis="x")
    title(
        ax,
        "品类供给结构：家居生活独占三分之一",
        "按 30,000 条竞品记录的商品数占比；品类由原始类目统一映射",
    )
    source(
        ax,
        "注：「其他」包含 Olist 的 cool_stuff / unknown 等无法可靠归类的类目｜图：03_category_mix.png",
        y=-0.11,
    )
    save(fig, "03_category_mix.png")


# ------------------------------------------------------------ 4. Price bands
def chart_price_bands():
    df = con().execute("SELECT * FROM price_bands ORDER BY platform, band_order").fetchdf()
    order = ["Olist", "Amazon", "Walmart", "Lazada"]
    bands = ["< $10", "$10–30", "$30–100", "$100–300", "$300+"]
    pivot = (
        df.pivot_table(index="platform", columns="band", values="share", aggfunc="sum")
        .reindex(index=order, columns=bands)
        .fillna(0)
    )

    fig, ax = plt.subplots(figsize=(12, 5.6), constrained_layout=True)
    left = np.zeros(len(pivot))
    for i, band in enumerate(bands):
        vals = pivot[band].values * 100
        ax.barh(
            pivot.index,
            vals,
            left=left,
            height=0.42,
            color=BLUE_RAMP[i],
            edgecolor=SURFACE,
            linewidth=2,
            zorder=3,
        )
        for j, v in enumerate(vals):
            if v >= 8:
                ax.text(
                    left[j] + v / 2,
                    j,
                    f"{v:.0f}%",
                    ha="center",
                    va="center",
                    fontsize=8.5,
                    color="#0b0b0b" if i < 2 else "#ffffff",
                    fontweight="bold",
                )
        left += vals

    ax.set_xlim(0, 100)
    ax.xaxis.set_major_formatter(mtick.FuncFormatter(lambda x, _: f"{x:.0f}%"))
    style(ax, grid_axis="x")
    ax.legend(
        bands,
        loc="upper center",
        bbox_to_anchor=(0.5, -0.12),
        ncol=5,
        frameon=False,
        fontsize=9,
        handlelength=1.2,
        columnspacing=1.4,
    )
    title(
        ax,
        "价格带分布：Walmart 最集中在 $10–30，Lazada 高价长尾最厚",
        "各平台有效竞品的价格带占比；$ 为统一折算价",
    )
    source(
        ax,
        "价格带边界：10 / 30 / 100 / 300 USD；分段间留白 2px｜图：04_price_bands.png",
        y=-0.27,
    )
    save(fig, "04_price_bands.png")


# ------------------------------------------------------- 5. Price / rating / buzz
def chart_bubble():
    df = con().execute("SELECT * FROM scatter_points").fetchdf()
    df = df[
        (df["rating"].between(1, 5))
        & (df["price_usd"].between(1, 1000))
        & (df["review_count"] > 0)
    ].copy()
    df["size"] = np.sqrt(df["review_count"].clip(upper=5000)) * 4.6 + 12

    fig, ax = plt.subplots(figsize=(12, 6.8), constrained_layout=True)
    palette = {"交易型平台": BLUE, "货架型平台": ORANGE}
    for ptype, group in df.groupby("platform_type"):
        ax.scatter(
            group["price_usd"],
            group["rating"],
            s=group["size"],
            color=palette.get(ptype, MUTED),
            alpha=0.55,
            edgecolor=SURFACE,
            linewidth=1.1,
            label=ptype,
            zorder=3,
        )

    ax.set_xscale("log")
    ax.set_xlim(1, 1000)
    ax.set_ylim(0.8, 5.25)
    ax.xaxis.set_major_formatter(mtick.FuncFormatter(lambda x, _: f"${x:,.0f}"))
    ax.set_yticks([1, 2, 3, 4, 5])
    style(ax, grid_axis="y")

    ax.legend(
        loc="upper right",
        frameon=False,
        fontsize=9,
        markerscale=0.9,
        title="平台类型",
        title_fontsize=9,
    )
    title(
        ax,
        "价格—评分—热度：高评分竞品集中在 $10–30",
        "气泡大小 = 评论数（热度代理，非销量）；仅展示有评分的有效商品",
    )
    source(
        ax,
        "样本：5,000 条分层抽样竞品｜评论数跨平台不可直接比较，仅作热度参考｜图：05_price_rating.png",
        y=-0.14,
    )
    save(fig, "05_price_rating.png")


# ---------------------------------------------------------------- 6. Finance
def chart_finance():
    cfg = load_config()
    rows = project(cfg)
    s = summary(rows, cfg)
    df = pd.DataFrame(rows)

    fig, axes = plt.subplots(1, 2, figsize=(13, 6.2), constrained_layout=True)
    ax1, ax2 = axes

    x = np.arange(len(df))
    w = 0.34
    b1 = ax1.bar(x - w / 2, df["revenue"], width=w, color=BLUE, label="营收", zorder=3)
    b2 = ax1.bar(x + w / 2, df["gross_profit"], width=w, color=AQUA, label="毛利", zorder=3)
    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax1.text(bar.get_x() + bar.get_width() / 2, h + 18000, f"${h/1000:.0f}K",
                     ha="center", va="bottom", fontsize=8.5, color=INK)
    ax1.set_xticks(x, df["year"])
    ax1.set_ylim(0, max(df["revenue"]) * 1.22)
    ax1.yaxis.set_major_formatter(mtick.FuncFormatter(kfmt))
    style(ax1)
    ax1.legend(loc="upper left", frameon=False, fontsize=9)
    ax1.set_title("营收与毛利", loc="left", fontsize=12, fontweight="bold", color=INK)

    colors = [RED if v < 0 else GREEN for v in df["net_profit"]]
    ax2.bar(x, df["net_profit"], width=0.5, color=colors, zorder=3)
    ax2.plot(x, df["cumulative_net"], color=BLUE, linewidth=2.2, marker="o",
             markersize=8, markeredgecolor=SURFACE, markeredgewidth=2, label="累计净利", zorder=4)
    for xi, v in zip(x, df["net_profit"]):
        ax2.text(xi, v + (16000 if v >= 0 else -16000), f"${v/1000:.0f}K",
                 ha="center", va="bottom" if v >= 0 else "top", fontsize=8.5, color=INK)
    ax2.axhline(0, color=AXIS, linewidth=1)
    ax2.set_xticks(x, df["year"])
    ax2.set_ylim(
        min(df["cumulative_net"].min(), df["net_profit"].min()) * 1.35,
        max(df["cumulative_net"].max(), df["net_profit"].max()) * 1.28,
    )
    ax2.yaxis.set_major_formatter(mtick.FuncFormatter(kfmt))
    style(ax2)
    ax2.legend(loc="upper left", frameon=False, fontsize=9)
    ax2.set_title("净利与累计净利", loc="left", fontsize=12, fontweight="bold", color=INK)

    fig.suptitle(
        f"融资测算：第 {s['break_even_month']} 个月累计转正，建议融资 ${s['financing_ask']/1000:.0f}K",
        x=0.01,
        ha="left",
        fontsize=17,
        fontweight="bold",
        color=INK,
    )
    source(
        fig,
        f"经营假设：Y1 GMV ${cfg['year1_gmv']/1e6:.1f}M；抽佣 {cfg['take_rate']*100:.0f}%；"
        f"营销 {cfg['marketing_rate']*100:.0f}% of GMV；固定成本 ${cfg['fixed_cost_year1']/1000:.0f}K/年\n"
        f"GMV 为经营假设，不由公开竞品样本外推；模型参数见 config/finance.json｜图：06_finance.png",
        y=-0.09,
    )
    save(fig, "06_finance.png")


if __name__ == "__main__":
    chart_monthly()
    chart_platform_price()
    chart_categories()
    chart_price_bands()
    chart_bubble()
    chart_finance()
