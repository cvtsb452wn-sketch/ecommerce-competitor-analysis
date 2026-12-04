(function () {
  "use strict";
  const E = window.EC;
  if (!E || !E.D) return;
  const { D, C, $, fmtInt, fmtMoney, fmtPct, esc } = E;

  function setKpis() {
    E.setText("kpiRecords", fmtInt(D.kpis.total_records));
    E.setText("kpiPlatforms", fmtInt(D.kpis.platforms));
    E.setText("kpiCategories", fmtInt(D.kpis.categories));
    E.setText("kpiPrice", fmtMoney(D.kpis.median_price_usd, 2));
  }

  function renderGmv() {
    const chart = E.makeChart("gmvChart");
    if (!chart) return;
    const rows = D.monthly.filter((r) => r.month >= "2017-01" && r.month <= "2018-08");
    const labels = rows.map((r) => r.month);
    const values = rows.map((r) => r.gmv_usd);

    chart.setOption({
      textStyle: E.chartText(),
      animationDuration: 700,
      grid: { left: 54, right: 26, top: 34, bottom: 34 },
      tooltip: {
        ...E.TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: "#c2c2c2", width: 1 } },
        formatter: (params) => {
          const i = params[0].dataIndex;
          const r = rows[i];
          return E.tooltip(r.month, [
            ["GMV", fmtMoney(r.gmv_usd)],
            ["订单数", fmtInt(r.orders)],
            ["客单价", fmtMoney(r.aov_usd, 2)],
          ]);
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        boundaryGap: false,
        ...E.AXIS,
        axisLabel: { ...E.AXIS.axisLabel, interval: 1, fontSize: 10 },
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        min: 0,
        ...E.AXIS,
        axisLabel: {
          ...E.AXIS.axisLabel,
          formatter: (v) => (v >= 1000 ? "$" + v / 1000 + "K" : "$" + v),
        },
      },
      series: [
        {
          name: "GMV",
          type: "line",
          data: values,
          showSymbol: false,
          symbol: "circle",
          symbolSize: 7,
          lineStyle: { color: C.blue, width: 2 },
          itemStyle: { color: C.blue, borderColor: C.surface, borderWidth: 2 },
          areaStyle: { color: "rgba(37,125,224,0.10)" },
          emphasis: { focus: "series" },
          markPoint: {
            symbol: "circle",
            symbolSize: 10,
            itemStyle: { color: C.blue, borderColor: C.surface, borderWidth: 2 },
            label: {
              show: true,
              position: "top",
              distance: 10,
              color: C.ink,
              fontSize: 11,
              fontWeight: 700,
              formatter: (p) => "$" + Math.round(p.value / 1000) + "K",
            },
            data: [{ type: "max", name: "峰值" }],
          },
        },
      ],
    });

    const body = $("#gmvTable");
    if (body) {
      body.innerHTML = rows.map((r) =>
        `<tr><td>${esc(r.month)}</td><td class="num">${fmtMoney(r.gmv_usd)}</td>` +
        `<td class="num">${fmtInt(r.orders)}</td><td class="num">${fmtMoney(r.aov_usd, 2)}</td></tr>`
      ).join("");
    }
  }

  function renderPlatformPrice() {
    const chart = E.makeChart("priceChart");
    if (!chart) return;
    const rows = D.platforms.slice().sort((a, b) => a.median_price_usd - b.median_price_usd);
    const labels = rows.map((r) => r.platform + "\n" + fmtInt(r.n_valid) + " 条");

    chart.setOption({
      textStyle: E.chartText(),
      animationDuration: 650,
      grid: { left: 84, right: 46, top: 16, bottom: 22 },
      tooltip: {
        ...E.TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const r = rows[params[0].dataIndex];
          return E.tooltip(r.platform, [
            ["中位价", fmtMoney(r.median_price_usd, 2)],
            ["有效样本", fmtInt(r.n_valid)],
            ["评分覆盖", fmtPct(r.rating_coverage)],
          ]);
        },
      },
      xAxis: {
        type: "value",
        max: 32,
        ...E.AXIS,
        axisLabel: { ...E.AXIS.axisLabel, formatter: (v) => "$" + v },
      },
      yAxis: {
        type: "category",
        data: labels,
        ...E.AXIS,
        axisLabel: { ...E.AXIS.axisLabel, lineHeight: 16, fontSize: 10.5 },
        splitLine: { show: false },
      },
      series: [{
        type: "bar",
        data: rows.map((r) => r.median_price_usd),
        barWidth: 18,
        itemStyle: { color: C.blue, borderRadius: [0, 4, 4, 0] },
        label: {
          show: true,
          position: "right",
          color: C.ink,
          fontSize: 11,
          fontWeight: 700,
          formatter: (p) => "$" + Number(p.value).toFixed(1),
        },
      }],
    });

    const body = $("#priceTable");
    if (body) {
      body.innerHTML = D.platforms.slice().sort((a, b) => b.median_price_usd - a.median_price_usd)
        .map((r) => `<tr><td>${esc(r.platform)}<br><span class="muted" style="font-size:10px">${esc(r.platform_type)}</span></td>` +
          `<td class="num">${fmtInt(r.n_valid)}</td><td class="num">${fmtMoney(r.median_price_usd, 2)}</td>` +
          `<td class="num">${fmtPct(r.rating_coverage)}</td></tr>`).join("");
    }
  }

  function renderCategories() {
    const chart = E.makeChart("categoryChart");
    if (!chart) return;
    const rows = D.categories.slice(0, 10).slice().sort((a, b) => a.product_share - b.product_share);

    chart.setOption({
      textStyle: E.chartText(),
      animationDuration: 650,
      grid: { left: 78, right: 38, top: 16, bottom: 22 },
      tooltip: {
        ...E.TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const r = rows[params[0].dataIndex];
          return E.tooltip(r.category_std, [
            ["商品数", fmtInt(r.n_records)],
            ["占比", fmtPct(r.product_share)],
            ["中位价", fmtMoney(r.median_price_usd, 2)],
            ["平均评分", r.avg_rating ? r.avg_rating.toFixed(2) : "—"],
          ]);
        },
      },
      xAxis: {
        type: "value",
        max: 40,
        ...E.AXIS,
        axisLabel: { ...E.AXIS.axisLabel, formatter: "{value}%" },
      },
      yAxis: {
        type: "category",
        data: rows.map((r) => r.category_std),
        ...E.AXIS,
        splitLine: { show: false },
      },
      series: [{
        type: "bar",
        data: rows.map((r) => ({
          value: +(r.product_share * 100).toFixed(1),
          itemStyle: { color: r.category_std === "其他" ? "#c2c2c2" : C.blue, borderRadius: [0, 4, 4, 0] },
        })),
        barWidth: 15,
        label: {
          show: true,
          position: "right",
          color: C.ink,
          fontSize: 10,
          fontWeight: 700,
          formatter: (p) => p.value + "%",
        },
      }],
    });

    const body = $("#categoryTable");
    if (body) {
      body.innerHTML = D.categories.map((r) =>
        `<tr><td>${esc(r.category_std)}</td><td class="num">${fmtInt(r.n_records)}</td>` +
        `<td class="num">${fmtPct(r.product_share)}</td><td class="num">${fmtMoney(r.median_price_usd, 2)}</td></tr>`
      ).join("");
    }
  }

  function renderBandTable() {
    const body = $("#bandTable");
    if (!body) return;
    const order = { Olist: 0, Amazon: 1, Walmart: 2, Lazada: 3 };
    body.innerHTML = D.price_bands.slice()
      .sort((a, b) => (order[a.platform] - order[b.platform]) || (a.band_order - b.band_order))
      .map((r) => `<tr><td>${esc(r.platform)}</td><td>${esc(r.band)}</td>` +
        `<td class="num">${fmtInt(r.n)}</td><td class="num">${fmtPct(r.share)}</td></tr>`).join("");
  }

  function renderQuality() {
    const body = $("#qualityTable");
    if (!body) return;
    body.innerHTML = D.quality.map((r) =>
      `<tr><td>${esc(r.platform)}</td><td class="num">${fmtInt(r.n_records)}</td>` +
      `<td class="num">${fmtInt(r.rating_missing)}</td><td class="num">${fmtInt(r.sales_missing)}</td>` +
      `<td class="num">${fmtInt(r.price_outliers)}</td></tr>`
    ).join("");
  }

  setKpis();
  renderGmv();
  renderPlatformPrice();
  renderCategories();
  E.renderBandChart("bandChart");
  renderBandTable();
  renderQuality();
})();
