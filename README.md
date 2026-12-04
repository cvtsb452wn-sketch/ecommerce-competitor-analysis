# 电商竞品分析与直播选品测算

> 30,000 条多平台竞品数据，用 **DuckDB SQL** 完成清洗与口径统一，用 **matplotlib** 输出 6 张图表，再用一个 **离线可打开的 3 页静态站点** 做竞品筛选与融资测算。

![市场总览](docs/screenshot-index.png)

**在线 Demo**：https://cvtsb452wn-sketch.github.io/ecommerce-competitor-analysis/

**本地 Demo**：[`site/index.html`](site/index.html) · **方法论**：[`docs/methodology.md`](docs/methodology.md) · **数据字典**：[`docs/data_dictionary.md`](docs/data_dictionary.md)

**页面截图**：[竞品对比](docs/screenshot-competitors.png) · [融资测算](docs/screenshot-finance.png)

---

## 这个项目回答什么

直播电商选品常见的问题是：竞品数据散落在不同平台，价格、评分、销量口径各不相同，最后只能凭感觉定价。

这个项目把 4 个平台的商品数据统一成 **一张商品级竞品表**，回答三个问题：

1. 市场在什么价格带竞争？哪个价格带还有空位？
2. 哪些品类供给拥挤、哪些品类评分与价格不匹配？
3. 如果按这套定价与品类假设启动直播业务，三年需要多少钱、什么时候累计转正？

---

## 核心结果

| 指标 | 结果 |
|---|---|
| 清洗后竞品记录 | **30,000** 条 |
| 通过价格与品类校验 | **29,753** 条（99.2%） |
| 覆盖平台 | **4** 个：Olist / Amazon / Walmart / Lazada |
| 统一品类 | **11** 个 |
| 价格中位数 | **$14.99** |
| 平均评分 | **4.11 / 5** |
| 评分覆盖率 | **98.8%** |

**三个可直接用于选品的结论**

- **家居生活是最大供给池**：35.5% 的竞品集中在家居生活，中位价 $15.03，接近全样本中位数。供给密度高、价格透明，适合做直播间引流款与比价锚点。
- **$10–30 是共识价格带，$100–300 是空位**：Walmart 55% 的竞品落在 $10–30；Olist 41%、Amazon 42%。但 Amazon 仍有 10% 在 $100–300，高客单需要品牌与内容能力，不是简单低价内卷。
- **Olist 卖家高度分散**：前 10 卖家只占 13.2% 的 GMV，头部卖家份额 1.63%。这意味着选品机会不依赖少数大卖家，新进入者仍有空间。

**融资测算基准情景**

| 项目 | Y1 | Y2 | Y3 |
|---|---:|---:|---:|
| GMV（经营假设） | $3.60M | $6.30M | $9.45M |
| 营收（抽佣 18%） | $648K | $1.13M | $1.70M |
| 毛利 | $468K | $819K | $1.23M |
| 净利 | **-$84K** | **$31K** | **$160K** |
| 累计净利 | -$84K | -$53K | **$107K** |

建议融资 **$300K**，覆盖 18 个月 runway；按基准假设，累计净利在 **第 28 个月** 转正，峰值资金缺口 **$84K**。

---

## 数据来源与筛选

| 来源 | 平台 | 原始规模 | 进入最终样本 | 类型 |
|---|---|---:|---:|---|
| [Olist Brazilian E-Commerce Public Dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) | Olist | 112,650 条订单商品 / 32,729 个有销量商品 | **27,000** 个商品 | 真实交易 |
| [Amazon products sample](https://github.com/bright-cn/eCommerce-dataset-samples) | Amazon | 1,000 条商品快照 | **1,000** | 货架快照 |
| [Walmart products sample](https://github.com/bright-cn/eCommerce-dataset-samples) | Walmart | 1,000 条商品快照 | **1,000** | 货架快照 |
| [Lazada products sample](https://github.com/bright-cn/eCommerce-dataset-samples) | Lazada | 1,000 条商品快照 | **1,000** | 货架快照 |
|  | **合计** |  | **30,000** |  |

**为什么不是 5 个或 6 个平台？** 这不是“数据越多越好”，而是“可用字段优先”：

- Shopee 样本 1,000 条中，`sold > 0` 为 **0 条**，`reviews > 0` 为 **0 条**，无法支撑销量或热度分析；
- SHEIN 样本 1,000 条中，`rating > 0` 与 `reviews_count > 0` 均为 **0 条**；
- Flipkart 样本 20,000 条中约 **90.8%** 没有可用评分。

最终保留 4 个至少有价格 + 至少一种可信评价/销量字段的平台。这个筛选过程本身写进了 [`docs/methodology.md`](docs/methodology.md)。

> **注意**：Olist 是 2016–2018 年的历史交易数据，Amazon / Walmart / Lazada 是不同时间的商品快照。它们不是同一时点的市场份额，不能直接相加当“市场规模”。本项目用它做价格带、品类结构与选品假设，而不是做平台 GMV 排名。

---

## 快速开始

环境：Python 3.10+（开发环境 Python 3.14），Windows / macOS / Linux。

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt

# 1. 下载公开数据（Olist + 三个平台样本，约 70MB）
python scripts/download_data.py

# 2. 一条命令跑完 SQL -> CSV/JSON -> 6 张图 -> 校验
python scripts/run_pipeline.py

# 3. 直接打开静态 Demo（无需启动服务器）
# Windows
start site/index.html
# macOS
open site/index.html
```

也可以分步执行：

```bash
python scripts/build_database.py    # 建 DuckDB，执行 01/02/03 SQL
python scripts/export_dashboard.py  # 导出 CSV 与 site/data/dashboard.js
python scripts/make_charts.py       # 生成 charts/*.png
python scripts/verify.py            # 断言 30,000 行、图表与页面存在
```

如果只想检查数据是否已下载：

```bash
python scripts/download_data.py --check
```

---

## 目录结构

```text
.
├── config/
│   └── finance.json             # 融资模型参数（可调）
├── data/
│   ├── raw/                     # 原始 CSV（gitignore，不提交）
│   ├── external/
│   │   ├── fx_rates.csv         # 固定汇率假设
│   │   └── category_rules.csv   # 品类映射关键词 + 优先级
│   └── processed/
│       ├── analysis.duckdb      # DuckDB 数据库（gitignore）
│       ├── competitor_products.csv
│       ├── platform_summary.csv
│       ├── category_summary.csv
│       ├── price_bands.csv
│       └── data_quality.csv
├── sql/
│   ├── 01_staging.sql           # 原样装载，全部 VARCHAR
│   ├── 02_clean.sql             # 清洗、抽样、统一口径
│   └── 03_analysis.sql          # 汇总表、融资上下文、卖家集中度
├── scripts/
│   ├── download_data.py
│   ├── build_database.py
│   ├── export_dashboard.py
│   ├── make_charts.py
│   ├── finance_model.py
│   ├── run_pipeline.py
│   └── verify.py
├── charts/                      # 6 张 170 dpi PNG
├── site/                        # 3 页离线静态站点
│   ├── index.html               # 市场总览
│   ├── competitors.html         # 竞品对比
│   ├── finance.html             # 融资测算
│   ├── assets/                  # CSS / JS / 本地 ECharts
│   └── data/dashboard.js        # 内嵌数据，file:// 可直接打开
└── docs/
    ├── methodology.md
    ├── data_dictionary.md
    └── screenshot-*.png
```

---

## SQL 清洗做了什么

`01_staging.sql` 把所有 CSV 先读成 `VARCHAR`，不提前“猜类型”；真正的业务规则全部放在 `02_clean.sql`：

1. **订单有效性**：剔除 `canceled` / `unavailable`，Olist 从 112,650 条订单商品降到 112,101 条。
2. **商品级聚合**：按 `product_id` 汇总销量、GMV、均价、首末销售时间；同一订单多条评价只取最新一条；多卖家商品取订单数最多的卖家。
3. **价格清洗**：处理引号、千分位、科学计数法、0 价与缺失；统一用固定汇率折算 USD。
4. **品类映射**：用 `category_rules.csv` 的关键词 + 优先级，把 4 个平台的原始类目映射成 11 个统一品类。
5. **评分归一**：0 分视为缺失，不把“没有评分”当成“差评”。
6. **销量口径**：
   - Olist：真实订单件数 / 商品在架月数；
   - Lazada：`number_sold / 24`（按 24 个月在架期折算，标注为估算）；
   - Amazon：只使用 `bought_past_month`，没有该字段就留空；
   - Walmart：没有销量字段，全部留空。
7. **质量标记**：`is_valid`、`is_price_outlier`、`rating_missing`、`sales_missing`、`is_estimated_sales`，所有缺失都保留在表里，不用评论数硬凑 GMV。
8. **确定性抽样**：按十六进制 `product_id` 字典序取 Olist 前 27,000 条，保证每次重跑结果一致。

> 不用“评论数 ÷ 评论率”去估算 GMV，是因为这个系数没有数据支撑，会把“评论多”误当成“卖得多”。本项目只在平台提供销量字段时计算销量与 GMV。

---

## 6 张图表

| 文件 | 内容 | 口径 |
|---|---|---|
| `charts/01_monthly_gmv.png` | Olist 月度 GMV 趋势（2017-01 至 2018-08） | 真实订单，BRL→USD |
| `charts/02_platform_price.png` | 四平台价格中位数 | 有效竞品 |
| `charts/03_category_mix.png` | 11 个统一品类的供给结构 | 商品数占比 |
| `charts/04_price_bands.png` | 五档价格带的平台分布 | 100% 堆叠 |
| `charts/05_price_rating.png` | 价格—评分—热度气泡图 | 5,000 条分层抽样 |
| `charts/06_finance.png` | 三年营收、毛利、净利与累计净利 | 经营假设 |

图表使用统一配色与排版：细线条、浅网格、直接标签、2px 留白；完整规范见 [`docs/methodology.md`](docs/methodology.md#可视化规范)。

---

## 三个页面

| 页面 | 功能 |
|---|---|
| `site/index.html` | 市场总览：KPI、月度 GMV、平台价格、品类结构、价格带、数据质量 |
| `site/competitors.html` | 竞品对比：平台/品类/价格带筛选、气泡图、Top 20 清单、卖家集中度 |
| `site/finance.html` | 融资测算：6 个可调参数、保守/基准/进取情景、三年明细、下载假设 JSON |

站点完全离线：ECharts 已本地化，数据内嵌在 `site/data/dashboard.js`，直接双击 `index.html` 即可，不需要 `python -m http.server`。

---

## 融资模型

参数在 [`config/finance.json`](config/finance.json)，页面上的滑块会实时重算：

| 参数 | 基准值 | 说明 |
|---|---:|---|
| Y1 GMV | $3.6M | 经营假设，不由样本外推 |
| Y2 / Y3 增速 | 75% / 50% | 可调 |
| 平台抽佣率 | 18% | 直播服务商常见区间 15–25% |
| 创作者佣金 | 3% of GMV | 计入 COGS |
| 履约成本 | 2% of GMV | 计入 COGS |
| 营销费率 | 7% of GMV | 可调 |
| 年固定成本 | $300K | 团队、内容、后台；每年 +15% |
| 税率 | 6% | 仅对正 EBIT 计税 |

模型只做三件事：营收 = GMV × 抽佣；毛利 = 营收 − 创作者佣金 − 履约；净利 = 毛利 − 营销 − 固定成本 − 税。**GMV 是经营假设，不是对 30,000 条样本的外推。**

---

## 口径与限制

- **时间不一致**：Olist 为 2016-09 至 2018-10；其他平台为不同时间快照。跨平台比较只看价格、品类、评分覆盖，不做时点市场份额。
- **交易型 vs 货架型**：Olist 一条记录对应一个商品（订单聚合），Amazon / Walmart / Lazada 是商品快照；两者在“销量”上不可直接比较。
- **销量覆盖率不均**：Olist 100%、Lazada 79.5%、Amazon 20.2%、Walmart 0%。全样本 93.4% 的“销量覆盖率”主要被 Olist 拉高，不能理解为所有平台都有销量。
- **汇率是固定假设**：`data/external/fx_rates.csv` 使用 2026-12-04 的近似汇率，仅用于横向比较；不是实时汇率。
- **样本不是全量**：30,000 条是清洗后的分析样本，不是平台全量商品；结论用于方法演示与选品方向，不用于精确市场规模。
- **融资模型是情景工具**：所有经营参数可调，不构成投资建议。

---

## 数据许可

- 代码：MIT License（见 [`LICENSE`](LICENSE)）。
- Olist 数据：[CC BY-NC-SA 4.0](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)，仅限非商业使用并需署名。
- Amazon / Walmart / Lazada 样本来自 Bright Data 的公开样本仓库，仅用于学习与作品集展示；**公开发布或商业使用前请自行核对平台条款**。
- 本项目不重新分发原始数据；`data/raw/` 已在 `.gitignore` 中排除。

---

## 可复现性

- 固定抽样顺序（`ORDER BY product_id LIMIT 27000`），重跑结果一致；
- SQL 全部版本化，DuckDB 版本记录在 `requirements.txt`；
- `scripts/verify.py` 断言 30,000 行、有效样本 ≥29,700、4 平台、11 品类、6 张图、3 个页面；
- 图表与页面数据来自同一张 `competitor_products` 表，避免“图上是 A、网页是 B”。
