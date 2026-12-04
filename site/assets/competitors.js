(function () {
  "use strict";
  const E = window.EC;
  if (!E || !E.D) return;
  const { D, C, $, fmtInt, fmtMoney, fmtCompactMoney, fmtPct, median, esc, short, bandOf } = E;

  const state = { platform: "all", category: "all", band: "all" };
  const points = (D.scatter || []).slice(0, 2000);
  let bubble = null;

  function populate() {
    const p = $("#fPlatform");
    E.PLATFORMS.forEach((name) => {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      p.appendChild(opt);
    });

    const c = $("#fCategory");
    D.categories.forEach((row) => {
      const opt = document.createElement("option");
      opt.value = row.category_std;
      opt.textContent = row.category_std;
      c.appendChild(opt);
    });
  }

  function getFiltered() {
    return points.filter((row) =>
      (state.platform === "all" || row.platform === state.platform) &&
      (state.category === "all" || row.category_std === state.category) &&
      (state.band === "all" || bandOf(row.price_usd) === state.band)
    );
  }

  function renderKpis(rows) {
    E.setText("filteredCount", fmtInt(rows.length));
    E.setText("filteredMedian", fmtMoney(median(rows.map((r) => r.price_usd)), 2));
    const ratings = rows.map((r) => r.rating).filter((v) => v !== null && v !== undefined);
    E.setText("filteredRating", ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2) : "—");
    E.setText("filteredReviews", fmtInt(median(rows.map((r) => r.review_count))));
    const el = $("#filterCount");
    if (el) el.textContent = `筛选样本 ${fmtInt(points.length)} 条中的 ${fmtInt(rows.length)} 条`;
  }

  function renderBubble(rows) {
    if (!bubble) bubble = E.makeChart("bubbleChart");
    if (!bubble) return;

    if (!rows.length) {
      bubble.clear();
      bubble.setOption({
        graphic: {
          type: "text",
          left: "center",
          top: "middle",
          style: { text: "当前筛选无匹配竞品", fill: C.muted, font: "13px " + E.FONT },
        },
      });
      return;
    }

    const groups = [
      { name: "交易型平台", color: C.blue },
      { name: "货架型平台", color: C.orange },
    ];
    const series = groups.map((g) => {
      const subset = rows.filter((r) => r.platform_type === g.name);
      return {
        name: g.name,
        type: "scatter",
        data: subset.map((r) => ({
          value: [r.price_usd, r.rating, r.review_count],
          p: r,
        })),
        symbolSize: (val) => Math.max(5, Math.min(34, Math.sqrt(val[2]) * 0.85)),
        itemStyle: {
          color: g.color,
          opacity: 0.55,
          borderColor: C.surface,
          borderWidth: 1,
        },
        emphasis: { focus: "series", itemStyle: { opacity: 0.9 } },
      };
    });

    bubble.setOption({
      textStyle: E.chartText(),
      animationDuration: 500,
      grid: { left: 52, right: 24, top: 38, bottom: 42 },
      tooltip: {
        ...E.TOOLTIP,
        trigger: "item",
        formatter: (p) => {
          const d = p.data.p;
          return E.tooltip(short(d.product_name, 46), [
            ["平台", esc(d.platform)],
            ["品类", esc(d.category_std)],
            ["价格", fmtMoney(d.price_usd, 2)],
            ["评分", d.rating ? d.rating.toFixed(2) : "—"],
            ["评论数", fmtInt(d.review_count)],
            ["月销估算", d.sales_monthly_est > 0 ? fmtInt(d.sales_monthly_est) : "—"],
          ]);
        },
      },
      legend: {
        top: 0,
        right: 0,
        icon: "circle",
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: C.muted, fontSize: 10.5, fontFamily: E.FONT },
      },
      xAxis: {
        type: "log",
        logBase: 10,
        min: 1,
        max: 1000,
        name: "价格（USD，对数）",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: C.muted, fontSize: 10, fontFamily: E.FONT },
        ...E.AXIS,
        axisLabel: { ...E.AXIS.axisLabel, formatter: (v) => "$" + v },
        splitLine: { show: true, lineStyle: { color: C.grid } },
      },
      yAxis: {
        type: "value",
        min: 1,
        max: 5,
        interval: 1,
        name: "评分",
        nameTextStyle: { color: C.muted, fontSize: 10, fontFamily: E.FONT },
        ...E.AXIS,
      },
      series,
    }, true);
  }

  function platformClass(p) {
    return String(p || "").toLowerCase();
  }

  function renderTable(rows) {
    const body = $("#competitorTable");
    if (!body) return;
    const top = rows.slice().sort((a, b) => b.review_count - a.review_count).slice(0, 20);
    if (!top.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">当前筛选无匹配竞品</td></tr>';
      return;
    }
    body.innerHTML = top.map((r) =>
      `<tr>` +
      `<td title="${esc(r.product_name)}">${esc(short(r.product_name, 54))}</td>` +
      `<td><span class="pill ${platformClass(r.platform)}">${esc(r.platform)}</span></td>` +
      `<td class="muted">${esc(r.category_std)}</td>` +
      `<td class="num">${fmtMoney(r.price_usd, 2)}</td>` +
      `<td class="num">${r.rating ? r.rating.toFixed(2) : "—"}</td>` +
      `<td class="num">${fmtInt(r.review_count)}</td>` +
      `<td class="num">${r.sales_monthly_est > 0 ? fmtInt(r.sales_monthly_est) : "—"}</td>` +
      `</tr>`
    ).join("");
  }

  function renderBandTable() {
    const body = $("#bandTable2");
    if (!body) return;
    const order = { Olist: 0, Amazon: 1, Walmart: 2, Lazada: 3 };
    body.innerHTML = D.price_bands.slice()
      .sort((a, b) => (order[a.platform] - order[b.platform]) || (a.band_order - b.band_order))
      .map((r) => `<tr><td>${esc(r.platform)}</td><td>${esc(r.band)}</td>` +
        `<td class="num">${fmtInt(r.n)}</td><td class="num">${fmtPct(r.share)}</td></tr>`).join("");
  }

  function renderSellerTable() {
    const body = $("#sellerTable");
    if (!body) return;
    body.innerHTML = D.sellers.map((r) =>
      `<tr><td class="mono">${esc(r.seller_id.slice(0, 10))}…</td>` +
      `<td class="num">${fmtInt(r.n_products)}</td>` +
      `<td class="num">${fmtCompactMoney(r.gmv_usd)}</td>` +
      `<td class="num">${fmtPct(r.cumulative_share)}</td></tr>`
    ).join("");
  }

  function apply() {
    const rows = getFiltered();
    renderKpis(rows);
    renderBubble(rows);
    renderTable(rows);
  }

  function bind() {
    $("#fPlatform").addEventListener("change", (e) => { state.platform = e.target.value; apply(); });
    $("#fCategory").addEventListener("change", (e) => { state.category = e.target.value; apply(); });
    $("#fBand").addEventListener("change", (e) => { state.band = e.target.value; apply(); });
    $("#resetFilters").addEventListener("click", () => {
      state.platform = state.category = state.band = "all";
      $("#fPlatform").value = "all";
      $("#fCategory").value = "all";
      $("#fBand").value = "all";
      apply();
    });
  }

  populate();
  bind();
  E.renderBandChart("bandChart2");
  E.renderSellerChart("sellerChart");
  renderBandTable();
  renderSellerTable();
  apply();
})();
