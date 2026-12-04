# 方法论

## 1. 业务问题与分析单位

**业务问题**：直播电商选品时，如何把散落在不同平台、口径不一的竞品数据，变成可比较的价格带、品类结构与融资假设？

**分析单位**：一条 `competitor_products` 记录 = 一个平台上的一个商品（Olist 为商品级订单聚合，其他平台为商品快照）。

选择商品级而不是订单级，是为了让 4 个平台的记录能放在同一张表里；代价是 Olist 的“销量”是订单件数汇总，而其他平台是快照字段，二者只在各自平台内比较。

---

## 2. 数据源与筛选

| 数据源 | 平台 | 原始规模 | 入样 | 类型 | 时间 |
|---|---|---:|---:|---|---|
| Olist Brazilian E-Commerce Public Dataset | Olist | 112,650 条订单商品；32,729 个有销量商品 | 27,000 个商品 | 真实交易 | 2016-09 至 2018-10 |
| Bright Data Amazon sample | Amazon | 1,000 条商品快照 | 1,000 | 货架快照 | 2023-08 前后 |
| Bright Data Walmart sample | Walmart | 1,000 条商品快照 | 1,000 | 货架快照 | 2024–2025 |
| Bright Data Lazada sample | Lazada | 1,000 条商品快照 | 1,000 | 货架快照 | 2024–2025 |
| **合计** |  |  | **30,000** |  |  |

### 2.1 为什么剔除 Shopee、SHEIN、Flipkart

不是所有公开数据都能支撑竞品分析。先做字段可用性筛查：

| 平台 | 关键字段检查 | 结论 |
|---|---|---|
| Shopee | `sold > 0`：0 / 1,000；`reviews > 0`：0 / 1,000 | 无法做销量/热度分析，剔除 |
| SHEIN | `rating > 0`：0 / 1,000；`reviews_count > 0`：0 / 1,000 | 无法做评分/热度分析，剔除 |
| Flipkart | 20,000 条中约 90.8% 为 “No rating available” | 评分覆盖过低，剔除 |

保留的标准：**有价格 + 至少一种可信的评价或销量字段**。这个筛选比“凑平台数量”更重要，也直接决定后面能不能诚实地算 GMV。

### 2.2 为什么 Olist 占 27,000 条

Olist 有 32,729 个有有效销量的商品。为了在 30,000 条总样本里保留足够的真实交易信号，取 27,000 个 Olist 商品；其余 3 个平台各取全部 1,000 条快照。Olist 的排序键是十六进制 `product_id`，字典序近似随机，且完全确定，重跑结果一致。

---

## 3. 清洗流程

SQL 分三层，全部在 [`sql/`](../sql/) 下：

### 3.1 装载（`01_staging.sql`）

所有 CSV 先读成 `VARCHAR`，不提前让 DuckDB 猜类型。这样可以保留原始脏值（引号、科学计数法、空字符串、`null` 文本），把转换失败显式暴露在下一层。

### 3.2 订单有效性

```sql
WHERE o.order_status NOT IN ('canceled', 'unavailable')
  AND TRY_CAST(i.price AS DOUBLE) > 0
```

Olist 从 112,650 条订单商品降到 112,101 条；覆盖 32,729 个商品。

### 3.3 商品级聚合

- `units_sold = COUNT(*)`（Olist 每条 order_item 为 1 件）；
- `gmv_brl = SUM(price)`；
- `avg_price_brl = AVG(price)`；
- `first_sale / last_sale = MIN/MAX(order_purchase_timestamp)`；
- 同一订单可能有多条评价：按 `review_creation_date` 取最新一条，避免评分被重复放大；
- 同一商品可能由多个卖家出售：取订单数最多的 `seller_id` 作为主卖家。

### 3.4 价格清洗与汇率

- 去掉引号、千分位逗号；
- 支持科学计数法（如 `1.795e+01`）；
- 0 价、负价、空值 → 缺失；
- 统一折算 USD，汇率固定在 [`data/external/fx_rates.csv`](../data/external/fx_rates.csv)：

| 币种 | 汇率（→USD） |
|---|---:|
| USD | 1.0000 |
| BRL | 0.1850 |
| INR | 0.0120 |
| GBP | 1.2700 |
| MYR | 0.2250 |
| IDR | 0.000063 |
| PHP | 0.0175 |
| SGD | 0.7450 |
| THB | 0.0290 |

汇率是固定假设，不是实时汇率；只用于横向比较。

### 3.5 品类映射

[`category_rules.csv`](../data/external/category_rules.csv) 维护 111 条“关键词 → 统一品类”的规则，按 `priority` 从小到大匹配：

- 例：`Clothing, Shoes & Jewelry` 同时命中 `clothing`（20）与 `jewelry`（30），取优先级更高的“服饰鞋包”；
- 例：`Tools & Home Improvement` 命中 `home`（40）与 `tools`（51），取“家居生活”；
- 匹配不到的归入“其他”。

最终 11 个品类：美妆个护、服饰鞋包、3C数码、家居生活、母婴玩具、运动户外、食品饮料、汽车用品、珠宝配饰、图书文娱、其他。

### 3.6 评分归一

- 0 分视为缺失（`NULL`），不把“没有评分”当成“差评”；
- Olist 使用订单评价分的均值；
- Amazon / Walmart / Lazada 使用商品评分字段；
- 记录 `rating_missing` 标记。

### 3.7 销量口径

这是整个项目最需要克制的地方。

| 平台 | 月销定义 | 依据 | 覆盖率 |
|---|---|---|---:|
| Olist | `units_sold / months_active` | 真实订单件数 ÷ 商品在架月数 | 100% |
| Lazada | `number_sold / 24` | 平台累计销量 ÷ 假设 24 个月在架期 | 79.5% |
| Amazon | `bought_past_month` | 仅使用平台直接给出的“过去一个月购买量” | 20.2% |
| Walmart | `NULL` | 无销量字段 | 0% |

其中：

```text
months_active = max(datediff(day, first_sale, 2018-10-17) / 30.44 + 1, 1)
```

**没有用评论数 ÷ 评论率去估算销量或 GMV。** 这类系数没有数据支撑，会把“评论多”误当成“卖得多”，也会让不同平台的 GMV 看起来可比，实际上是假精确。

### 3.8 质量标记

| 字段 | 含义 |
|---|---|
| `is_valid` | 价格在 $1–$5,000 且品类不为空 |
| `is_price_outlier` | 价格 < $1 或 > $5,000 |
| `rating_missing` | 无评分 |
| `sales_missing` | 无销量或销量 ≤ 0 |
| `is_estimated_sales` | 销量不是真实订单口径 |

30,000 条中 29,753 条通过校验；247 条被标记但不删除，保证审计可追溯。

---

## 4. 分析层（`03_analysis.sql`）

- `platform_summary`：平台样本量、有效量、中位价、平均评分、评分覆盖、销量覆盖、评论中位数；
- `category_summary`：品类商品数、占比、中位价、平均评分、GMV；
- `price_bands`：五档价格带（<$10 / $10–30 / $30–100 / $100–300 / $300+）；
- `monthly_gmv`：Olist 2017-01 至 2018-08 的月度 GMV、订单数、客单价；
- `seller_summary`：Olist 卖家 GMV 份额与累计份额（帕累托）；
- `finance_context`：客单价、价格中位数、最大品类与占比，作为融资模型的数据锚点；
- `data_quality`：各平台缺失与异常计数。

### 关键数字

- Olist 峰值：2017-11，GMV $185.7K；
- 平台中位价：Amazon $27.0 / Walmart $20.0 / Olist $14.6 / Lazada $14.0；
- 最大品类：家居生活 35.5%；
- 价格带：Walmart 55% 集中在 $10–30；Olist 35% 在 $10 以下；Lazada $300+ 占 18%；
- Olist 前 10 卖家仅占 13.2% GMV，市场高度分散。

---

## 5. 融资模型

模型在 [`scripts/finance_model.py`](../scripts/finance_model.py) 与 [`site/assets/finance.js`](../site/assets/finance.js) 中保持同一套公式；参数在 [`config/finance.json`](../config/finance.json)。

```text
revenue      = GMV × take_rate
cogs         = GMV × (creator_commission + fulfillment)
gross_profit = revenue − cogs
marketing    = GMV × marketing_rate
fixed_cost   = fixed_cost_y1 × (1 + fixed_cost_growth)^(year−1)
ebitda       = gross_profit − marketing − fixed_cost
tax          = max(ebitda, 0) × tax_rate
net_profit   = ebitda − tax
cumulative  += net_profit
```

基准假设：Y1 GMV $3.6M，Y2/Y3 增速 75%/50%，抽佣 18%，创作者佣金 3%，履约 2%，营销 7%，固定成本 $300K 且每年 +15%，税率 6%。

结果：第 28 个月累计转正，峰值资金缺口 $84K，建议融资 $300K（18 个月 runway）。

**边界**：GMV 是经营假设，不是从 30,000 条样本外推出来的。数据只提供 AOV、价格与品类结构作为定价锚点。

---

## 6. 可视化规范

- 配色：蓝 `#257de0`（主序列）、橙 `#f47230`、青 `#00b894`、黄 `#f2a600`；价格带使用单色蓝阶 `#84b9f3 → #0f4a96`；
- 细线条（2px）、浅色实线网格、无上/右边框；
- 直接标签只放在端点或关键值，不在每个点上堆数字；
- 堆叠分段之间用 2px 白色留白，而不是描边；
- 气泡大小 = 评论数（热度代理），不是销量；
- 双轴图一律不用；需要两个量纲时拆成两个面板（融资图就是左右两个面板）。

---

## 7. 限制

1. **时间不一致**：Olist 是 2016–2018，其他平台是不同时间快照。不能据此判断“今天哪个平台更大”。
2. **单位不一致**：交易型商品聚合 vs 货架快照；跨平台只比价格、品类、评分覆盖，不比 GMV。
3. **销量覆盖不均**：Walmart 为 0%，Amazon 20.2%；全样本 93.4% 的销量覆盖率主要来自 Olist。
4. **汇率固定**：不是实时汇率，也不是购买力平价。
5. **样本非全量**：30,000 条是清洗后的分析样本，不是平台全站商品。
6. **品类映射有主观性**：关键词规则能覆盖大部分类目，但边界类目（如“cool_stuff”）只能归入“其他”。
7. **融资模型是情景工具**：不是预测，也不构成投资建议。

---

## 8. 复现与校验

```bash
python scripts/download_data.py
python scripts/run_pipeline.py
```

`scripts/verify.py` 检查：

- 30,000 行竞品记录；
- 有效样本 ≥ 29,700；
- 4 个平台、11 个品类；
- 价格空值 ≤ 5；
- 6 张 PNG、3 个 HTML 页面；
- `dashboard.js` > 500KB；
- 文档与 SQL 文件存在。

所有随机性都来自确定性排序（`ORDER BY product_id` / `md5(record_id)`），重跑结果一致。
