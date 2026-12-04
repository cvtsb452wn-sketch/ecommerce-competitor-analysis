/* Shared helpers for the three static pages. Data is inlined by data/dashboard.js. */
(function () {
  "use strict";

  const D = window.DASHBOARD;
  const C = {
    blue: "#257de0",
    orange: "#f47230",
    aqua: "#00b894",
    yellow: "#f2a600",
    ink: "#191919",
    muted: "#666666",
    grid: "#e7e7e7",
    axis: "#c2c2c2",
    surface: "#ffffff",
    ramp: ["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0f4a96"],
  };

  const FONT = '"Segoe UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
  const PLATFORMS = ["Olist", "Amazon", "Walmart", "Lazada"];
  const BANDS = ["< $10", "$10–30", "$30–100", "$100–300", "$300+"];

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function fmtInt(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    return Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 });
  }

  function fmtMoney(v, digits) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const d = digits === undefined ? 0 : digits;
    return "$" + Number(v).toLocaleString("en-US", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function fmtCompactMoney(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    const sign = n < 0 ? "-" : "";
    const a = Math.abs(n);
    if (a >= 1e6) return sign + "$" + (a / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return sign + "$" + (a / 1e3).toFixed(0) + "K";
    return sign + "$" + a.toFixed(0);
  }

  function fmtPct(v, digits) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const d = digits === undefined ? 1 : digits;
    return (Number(v) * 100).toFixed(d) + "%";
  }

  function median(values) {
    const a = values.filter((v) => v !== null && v !== undefined && !Number.isNaN(Number(v))).map(Number);
    if (!a.length) return null;
    a.sort((x, y) => x - y);
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function short(s, n) {
    const t = String(s || "");
    return t.length > n ? t.slice(0, n - 1) + "…" : t;
  }

  function bandOf(price) {
    if (price < 10) return BANDS[0];
    if (price < 30) return BANDS[1];
    if (price < 100) return BANDS[2];
    if (price < 300) return BANDS[3];
    return BANDS[4];
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function makeChart(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    const c = echarts.init(el, null, { renderer: "canvas" });
    if (window.ResizeObserver) {
      new ResizeObserver(() => c.resize()).observe(el);
    } else {
      window.addEventListener("resize", () => c.resize());
    }
    return c;
  }

  const AXIS = {
    axisLine: { lineStyle: { color: C.axis } },
    axisTick: { show: false },
    axisLabel: { color: C.muted, fontSize: 11, fontFamily: FONT },
    splitLine: { lineStyle: { color: C.grid, width: 1, type: "solid" } },
  };

  const TOOLTIP = {
    backgroundColor: "#191919",
    borderWidth: 0,
    padding: [10, 12],
    textStyle: { color: "#ffffff", fontSize: 12, fontFamily: FONT },
    extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);",
  };

  function tooltip(title, lines) {
    return (
      '<div style="font-weight:700;margin-bottom:6px">' + esc(title) + "</div>" +
      lines.map((l) => '<div style="display:flex;gap:16px;justify-content:space-between;line-height:1.65">' +
        "<span style='color:#bdbdbd'>" + esc(l[0]) + "</span><span>" + l[1] + "</span></div>").join("")
    );
  }

  function chartText() {
    return { fontFamily: FONT };
  }

  function renderBandChart(id) {
    const chart = makeChart(id);
    if (!chart || !D) return null;

    const map = {};
    D.price_bands.forEach((r) => {
      map[r.platform] = map[r.platform] || {};
      map[r.platform][r.band] = r.share;
    });

    const series = BANDS.map((band, i) => ({
      name: band,
      type: "bar",
      stack: "total",
      barWidth: 20,
      itemStyle: {
        color: C.ramp[i],
        borderColor: C.surface,
        borderWidth: 2,
        borderRadius: 2,
      },
      label: {
        show: true,
        color: i < 2 ? "#0b0b0b" : "#ffffff",
        fontSize: 10,
        fontWeight: 700,
        formatter: (p) => (p.value >= 8 ? Math.round(p.value) + "%" : ""),
      },
      emphasis: { focus: "series" },
      data: PLATFORMS.map((p) => ((map[p] && map[p][band]) || 0) * 100),
    }));

    chart.setOption({
      textStyle: chartText(),
      animationDuration: 650,
      grid: { left: 64, right: 24, top: 16, bottom: 58 },
      tooltip: {
        ...TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const platform = params[0].axisValue;
          return tooltip(platform, params.map((p) => [
            p.seriesName,
            Number(p.value).toFixed(1) + "%",
          ]));
        },
      },
      legend: {
        bottom: 0,
        left: "center",
        itemWidth: 10,
        itemHeight: 10,
        icon: "roundRect",
        textStyle: { color: C.muted, fontSize: 10.5, fontFamily: FONT },
      },
      xAxis: {
        type: "value",
        min: 0,
        max: 100,
        ...AXIS,
        axisLabel: { ...AXIS.axisLabel, formatter: "{value}%" },
        splitLine: { ...AXIS.splitLine },
      },
      yAxis: {
        type: "category",
        data: PLATFORMS,
        ...AXIS,
        splitLine: { show: false },
      },
      series,
    });
    return chart;
  }

  function renderSellerChart(id) {
    const chart = makeChart(id);
    if (!chart || !D) return null;

    const rows = D.sellers.slice(0, 10);
    const labels = rows.map((r) => "卖家 " + r.seller_id.slice(0, 6));
    const share = rows.map((r) => +(r.gmv_share * 100).toFixed(2));
    const cum = rows.map((r) => +(r.cumulative_share * 100).toFixed(2));

    chart.setOption({
      textStyle: chartText(),
      animationDuration: 650,
      grid: { left: 84, right: 38, top: 36, bottom: 30 },
      tooltip: {
        ...TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const i = params[0].dataIndex;
          return tooltip("卖家 " + rows[i].seller_id.slice(0, 10), [
            ["GMV 份额", share[i].toFixed(2) + "%"],
            ["累计份额", cum[i].toFixed(2) + "%"],
            ["商品数", fmtInt(rows[i].n_products)],
            ["平均评分", rows[i].avg_rating ? rows[i].avg_rating.toFixed(2) : "—"],
          ]);
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { color: C.muted, fontSize: 10.5, fontFamily: FONT },
      },
      xAxis: {
        type: "category",
        data: labels,
        ...AXIS,
        axisLabel: { ...AXIS.axisLabel, interval: 0, rotate: 0, fontSize: 9.5 },
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        ...AXIS,
        axisLabel: { ...AXIS.axisLabel, formatter: "{value}%" },
      },
      series: [
        {
          name: "GMV 份额",
          type: "bar",
          data: share,
          barWidth: 16,
          itemStyle: { color: C.blue, borderRadius: [3, 3, 0, 0] },
          label: { show: true, position: "top", color: C.muted, fontSize: 8.5, formatter: "{c}%" },
        },
        {
          name: "累计份额",
          type: "line",
          data: cum,
          smooth: false,
          symbol: "circle",
          symbolSize: 7,
          lineStyle: { color: C.orange, width: 2 },
          itemStyle: { color: C.orange, borderColor: C.surface, borderWidth: 2 },
        },
      ],
    });
    return chart;
  }

  function downloadJSON(filename, payload) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function initNav() {
    const path = window.location.pathname.split("/").pop() || "index.html";
    $$(".nav a").forEach((a) => {
      a.classList.toggle("active", a.getAttribute("href") === path);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initNav();
    if (!D) {
      const main = $("main");
      if (main) main.insertAdjacentHTML("afterbegin",
        '<div class="card" style="margin:24px 0">数据未加载：请先运行 <span class="mono">python scripts/export_dashboard.py</span>。</div>');
    }
  });

  window.EC = {
    D, C, FONT, PLATFORMS, BANDS, $, $$,
    fmtInt, fmtMoney, fmtCompactMoney, fmtPct, median, esc, short, bandOf, setText,
    makeChart, AXIS, TOOLTIP, tooltip, chartText, renderBandChart, renderSellerChart, downloadJSON,
  };
})();
