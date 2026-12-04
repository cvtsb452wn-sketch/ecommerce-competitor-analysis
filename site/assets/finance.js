(function () {
  "use strict";
  const E = window.EC;
  if (!E || !E.D) return;
  const { D, C, $, $$, fmtInt, fmtMoney, fmtCompactMoney, fmtPct } = E;

  const base = D.finance.assumptions;
  const PRESETS = {
    conservative: { gmv: 3.0, take: 16, g2: 45, g3: 30, mk: 9, fixed: 320 },
    base: { gmv: 3.6, take: 18, g2: 75, g3: 50, mk: 7, fixed: 300 },
    aggressive: { gmv: 4.2, take: 20, g2: 95, g3: 65, mk: 6, fixed: 300 },
  };
  const ASK = base.financing_ask || 300000;
  const RUNWAY = base.runway_months || 18;

  let revChart = null;
  let netChart = null;
  let current = null;

  function pctLabel(v) {
    return (Math.round(v * 1000) / 10).toString().replace(/\.0$/, "") + "%";
  }

  function fmtSigned(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
  }

  function cfgFromControls() {
    return {
      year_labels: ["Y1", "Y2", "Y3"],
      year1_gmv: Number($("#sGmv").value) * 1e6,
      gmv_growth: [Number($("#sGrowth2").value) / 100, Number($("#sGrowth3").value) / 100],
      take_rate: Number($("#sTake").value) / 100,
      creator_commission_rate: 0.03,
      fulfillment_rate: 0.02,
      marketing_rate: Number($("#sMarketing").value) / 100,
      fixed_cost_year1: Number($("#sFixed").value) * 1000,
      fixed_cost_growth: 0.15,
      tax_rate: 0.06,
      financing_ask: ASK,
      runway_months: RUNWAY,
    };
  }

  function project(cfg) {
    let gmv = cfg.year1_gmv;
    let cumulative = 0;
    const rows = [];
    cfg.year_labels.forEach((label, i) => {
      if (i > 0) gmv *= 1 + cfg.gmv_growth[Math.min(i - 1, cfg.gmv_growth.length - 1)];
      const revenue = gmv * cfg.take_rate;
      const cogs = gmv * (cfg.creator_commission_rate + cfg.fulfillment_rate);
      const gross = revenue - cogs;
      const marketing = gmv * cfg.marketing_rate;
      const fixed = cfg.fixed_cost_year1 * Math.pow(1 + cfg.fixed_cost_growth, i);
      const ebitda = gross - marketing - fixed;
      const tax = Math.max(ebitda, 0) * cfg.tax_rate;
      const net = ebitda - tax;
      cumulative += net;
      rows.push({
        year: label,
        gmv,
        revenue,
        cogs,
        gross_profit: gross,
        marketing,
        fixed_cost: fixed,
        ebitda,
        tax,
        net_profit: net,
        cumulative_net: cumulative,
      });
    });
    return rows;
  }

  function breakEvenMonth(rows) {
    let month = 0;
    let previousCum = 0;
    for (const row of rows) {
      const monthly = row.net_profit / 12;
      for (let m = 1; m <= 12; m += 1) {
        month += 1;
        if (previousCum + monthly * m >= 0) return month;
      }
      previousCum = row.cumulative_net;
    }
    return null;
  }

  function summarise(rows) {
    const be = breakEvenMonth(rows);
    const minCum = Math.min(...rows.map((r) => r.cumulative_net), 0);
    return {
      financing_ask: ASK,
      runway_months: RUNWAY,
      break_even_month: be,
      max_funding_gap: Math.abs(minCum),
      year3_net_profit: rows[rows.length - 1].net_profit,
    };
  }

  function updateOutputs(cfg) {
    $("#oGmv").textContent = "$" + (cfg.year1_gmv / 1e6).toFixed(1) + "M";
    $("#oTake").textContent = Math.round(cfg.take_rate * 100) + "%";
    $("#oGrowth2").textContent = Math.round(cfg.gmv_growth[0] * 100) + "%";
    $("#oGrowth3").textContent = Math.round(cfg.gmv_growth[1] * 100) + "%";
    $("#oMarketing").textContent = pctLabel(cfg.marketing_rate);
    $("#oFixed").textContent = "$" + Math.round(cfg.fixed_cost_year1 / 1000) + "K";
  }

  function updateKpis(rows, sum) {
    E.setText("finAsk", fmtCompactMoney(ASK));
    E.setText("finBreakEven", sum.break_even_month ? "第 " + sum.break_even_month + " 个月" : "3 年内未转正");
    E.setText("finGap", fmtCompactMoney(sum.max_funding_gap));
    E.setText("finNetY3", fmtCompactMoney(sum.year3_net_profit));

    const callout = $("#financeCallout");
    if (callout) {
      const title = sum.break_even_month ? "第 " + sum.break_even_month + " 个月累计转正" : "3 年内未累计转正";
      const body = sum.break_even_month
        ? `峰值资金缺口 ${fmtCompactMoney(sum.max_funding_gap)}；建议融资 ${fmtCompactMoney(ASK)}，覆盖 ${RUNWAY} 个月 runway 与安全垫。`
        : `按当前参数，三年内仍未填平累计亏损；建议提高抽佣、降低固定成本或放缓扩张。`;
      callout.innerHTML = `<strong>${title}</strong><p>${body}</p>`;
    }
  }

  function renderRev(rows) {
    if (!revChart) revChart = E.makeChart("revChart");
    if (!revChart) return;
    revChart.setOption({
      textStyle: E.chartText(),
      animationDuration: 300,
      grid: { left: 54, right: 22, top: 38, bottom: 28 },
      tooltip: {
        ...E.TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const r = rows[params[0].dataIndex];
          return E.tooltip(r.year, [
            ["GMV", fmtSigned(r.gmv)],
            ["营收", fmtSigned(r.revenue)],
            ["毛利", fmtSigned(r.gross_profit)],
            ["毛利率", fmtPct(r.gross_profit / r.revenue)],
          ]);
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: C.muted, fontSize: 10.5, fontFamily: E.FONT },
      },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.year),
        ...E.AXIS,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        ...E.AXIS,
        axisLabel: {
          ...E.AXIS.axisLabel,
          formatter: (v) => (Math.abs(v) >= 1000 ? "$" + Math.round(v / 1000) + "K" : "$" + v),
        },
      },
      series: [
        {
          name: "营收",
          type: "bar",
          data: rows.map((r) => r.revenue),
          barWidth: 24,
          itemStyle: { color: C.blue, borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: "top",
            color: C.ink,
            fontSize: 9.5,
            fontWeight: 700,
            formatter: (p) => fmtCompactMoney(p.value),
          },
        },
        {
          name: "毛利",
          type: "bar",
          data: rows.map((r) => r.gross_profit),
          barWidth: 24,
          itemStyle: { color: C.aqua, borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: "top",
            color: C.ink,
            fontSize: 9.5,
            fontWeight: 700,
            formatter: (p) => fmtCompactMoney(p.value),
          },
        },
      ],
    }, true);
  }

  function renderNet(rows, sum) {
    if (!netChart) netChart = E.makeChart("netChart");
    if (!netChart) return;

    const negative = rows.map((r) => (r.net_profit < 0 ? r.net_profit : null));
    const positive = rows.map((r) => (r.net_profit >= 0 ? r.net_profit : null));

    netChart.setOption({
      textStyle: E.chartText(),
      animationDuration: 300,
      grid: { left: 58, right: 22, top: 38, bottom: 28 },
      tooltip: {
        ...E.TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const r = rows[params[0].dataIndex];
          return E.tooltip(r.year, [
            ["净利", fmtSigned(r.net_profit)],
            ["累计净利", fmtSigned(r.cumulative_net)],
            ["净利率", r.gmv ? fmtPct(r.net_profit / r.gmv, 2) : "—"],
          ]);
        },
      },
      legend: {
        top: 0,
        right: 0,
        data: ["亏损年", "盈利年", "累计净利"],
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: C.muted, fontSize: 10.5, fontFamily: E.FONT },
      },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.year),
        ...E.AXIS,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        ...E.AXIS,
        axisLabel: {
          ...E.AXIS.axisLabel,
          formatter: (v) => (Math.abs(v) >= 1000 ? "$" + Math.round(v / 1000) + "K" : "$" + v),
        },
      },
      series: [
        {
          name: "亏损年",
          type: "bar",
          stack: "net",
          data: negative,
          barWidth: 30,
          itemStyle: { color: C.red, borderRadius: [0, 0, 4, 4] },
          label: {
            show: true,
            position: "bottom",
            color: C.ink,
            fontSize: 9.5,
            fontWeight: 700,
            formatter: (p) => fmtCompactMoney(p.value),
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: C.axis, width: 1 },
            data: [{ yAxis: 0 }],
            label: { show: false },
          },
        },
        {
          name: "盈利年",
          type: "bar",
          stack: "net",
          data: positive,
          barWidth: 30,
          itemStyle: { color: C.green, borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: "top",
            color: C.ink,
            fontSize: 9.5,
            fontWeight: 700,
            formatter: (p) => fmtCompactMoney(p.value),
          },
        },
        {
          name: "累计净利",
          type: "line",
          data: rows.map((r) => r.cumulative_net),
          smooth: false,
          symbol: "circle",
          symbolSize: 8,
          lineStyle: { color: C.blue, width: 2 },
          itemStyle: { color: C.blue, borderColor: C.surface, borderWidth: 2 },
          label: {
            show: false,
          },
        },
      ],
    }, true);
  }

  function renderTable(rows) {
    const body = $("#projectionTable");
    if (!body) return;
    body.innerHTML = rows.map((r) =>
      `<tr>` +
      `<td>${r.year}</td>` +
      `<td class="num">${fmtCompactMoney(r.gmv)}</td>` +
      `<td class="num">${fmtCompactMoney(r.revenue)}</td>` +
      `<td class="num">${fmtCompactMoney(r.gross_profit)}</td>` +
      `<td class="num">${fmtCompactMoney(r.marketing)}</td>` +
      `<td class="num">${fmtCompactMoney(r.fixed_cost)}</td>` +
      `<td class="num">${fmtSigned(r.net_profit)}</td>` +
      `<td class="num">${fmtSigned(r.cumulative_net)}</td>` +
      `</tr>`
    ).join("");
  }

  function apply() {
    const cfg = cfgFromControls();
    const rows = project(cfg);
    const sum = summarise(rows);
    current = { cfg, rows, summary: sum };
    updateOutputs(cfg);
    updateKpis(rows, sum);
    renderRev(rows);
    renderNet(rows, sum);
    renderTable(rows);
  }

  function setScenario(name) {
    const p = PRESETS[name];
    if (!p) return;
    $("#sGmv").value = p.gmv;
    $("#sTake").value = p.take;
    $("#sGrowth2").value = p.g2;
    $("#sGrowth3").value = p.g3;
    $("#sMarketing").value = p.mk;
    $("#sFixed").value = p.fixed;
    $$(".scenario-row .btn").forEach((b) => b.classList.toggle("active", b.dataset.scenario === name));
    apply();
  }

  function bind() {
    $$(".scenario-row .btn").forEach((b) => {
      b.addEventListener("click", () => setScenario(b.dataset.scenario));
    });
    ["sGmv", "sTake", "sGrowth2", "sGrowth3", "sMarketing", "sFixed"].forEach((id) => {
      $(("#" + id)).addEventListener("input", () => {
        $$(".scenario-row .btn").forEach((b) => b.classList.remove("active"));
        apply();
      });
    });
    $("#downloadAssumptions").addEventListener("click", () => {
      if (!current) return;
      E.downloadJSON("finance-assumptions.json", {
        generated_from: "site/finance.html",
        assumptions: current.cfg,
        projection: current.rows,
        summary: current.summary,
        data_context: D.finance.context,
        note: "GMV 为经营假设，不由公开竞品样本外推。",
      });
    });
  }

  function renderContext() {
    const c = D.finance.context;
    if (!c) return;
    E.setText("ctxAov", fmtMoney(c.median_order_value_usd, 2));
    E.setText("ctxPrice", fmtMoney(c.median_item_price_usd, 2));
    E.setText("ctxCategory", c.top_category);
    E.setText("ctxShare", fmtPct(c.top_category_share));
    E.setText("ctxRatingCov", fmtPct(D.kpis.rating_coverage));
    E.setText("ctxSalesCov", fmtPct(D.kpis.sales_coverage));
  }

  // Initialise from the committed config, then let the controls drive.
  $("#sGmv").value = (base.year1_gmv / 1e6).toFixed(1);
  $("#sTake").value = Math.round(base.take_rate * 100);
  $("#sGrowth2").value = Math.round(base.gmv_growth[0] * 100);
  $("#sGrowth3").value = Math.round(base.gmv_growth[1] * 100);
  $("#sMarketing").value = base.marketing_rate * 100;
  $("#sFixed").value = Math.round(base.fixed_cost_year1 / 1000);

  bind();
  renderContext();
  apply();
})();
