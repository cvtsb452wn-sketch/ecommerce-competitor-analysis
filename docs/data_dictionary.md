# 数据字典

## `competitor_products`（30,000 行）

| 字段 | 类型 | 说明 |
|---|---|---|
| `record_id` | VARCHAR | 主键，`CP-00001` 格式，按平台 + 商品 ID 确定性排序生成 |
| `platform` | VARCHAR | `Olist` / `Amazon` / `Walmart` / `Lazada` |
| `platform_type` | VARCHAR | `交易型平台`（Olist）或 `货架型平台`（其他） |
| `product_id` | VARCHAR | 平台内商品 ID；Olist 为 `product_id`，Amazon 为 ASIN（缺失时用 URL 的 MD5） |
| `product_name` | VARCHAR | 商品名；Olist 没有商品名，用“品类 #商品 ID 前 8 位”代替 |
| `category_raw` | VARCHAR | 原始类目。Olist 为英文翻译；Amazon 为类目 JSON 第一项；Walmart 为 `root_category_name`；Lazada 为 breadcrumb 第一项 |
| `category_std` | VARCHAR | 统一品类，11 类之一；无法匹配为“其他” |
| `brand` | VARCHAR | 品牌；Olist 无品牌字段，为 NULL |
| `seller_name` | VARCHAR | 卖家；Olist 为匿名 `seller_id`；其他平台为卖家名（部分被源数据掩码） |
| `competitor_name` | VARCHAR | `brand` → `seller_name` → 平台名的优先回退，用于竞品/品牌聚合 |
| `currency` | VARCHAR | 原始币种：USD / BRL / INR / GBP / MYR / IDR / PHP / SGD / THB |
| `price_local` | DOUBLE | 原始币种价格；Olist 为该商品订单均价 |
| `list_price_local` | DOUBLE | 原价/划线价；无则为 NULL |
| `price_usd` | DOUBLE | 折算 USD 价格；固定汇率见 `data/external/fx_rates.csv` |
| `discount_pct` | DOUBLE | `1 - price_local / list_price_local`，仅当原价 > 现价时有值 |
| `rating` | DOUBLE | 0–5 分；0 分视为缺失，已转为 NULL |
| `review_count` | BIGINT | Olist 为评价条数；其他平台为评论数 |
| `units_sold_lifetime` | BIGINT | 平台累计销量：Olist 订单件数 / Lazada `number_sold`；其他为 NULL |
| `sales_monthly_est` | DOUBLE | 估算月销：Olist 真实订单折算；Lazada `number_sold/24`；Amazon 仅 `bought_past_month`；Walmart 为 NULL |
| `sales_basis` | VARCHAR | `actual_orders` / `platform_sold` / `bought_past_month` / `no_sales_data` |
| `gmv_monthly_usd` | DOUBLE | `price_usd × sales_monthly_est`；无销量口径时为 NULL |
| `first_sale` | TIMESTAMP | Olist 该商品首次售出时间；其他平台为 NULL |
| `last_sale` | TIMESTAMP | Olist 该商品最后售出时间；其他平台为 NULL |
| `is_estimated_sales` | INTEGER | 1 = 销量不是真实订单口径 |
| `rating_missing` | INTEGER | 1 = 无评分 |
| `sales_missing` | INTEGER | 1 = 无销量或销量 ≤ 0 |
| `is_price_outlier` | INTEGER | 1 = 价格 < $1 或 > $5,000 |
| `is_valid` | INTEGER | 1 = 价格在 $1–$5,000 且品类非空；图表默认只用有效样本 |

### `sales_basis` 取值

| 值 | 含义 | 平台 |
|---|---|---|
| `actual_orders` | 真实订单件数 ÷ 商品在架月数 | Olist |
| `platform_sold` | 平台累计销量 ÷ 24 个月 | Lazada |
| `bought_past_month` | 平台直接给出的过去一个月购买量 | Amazon（204 条） |
| `no_sales_data` | 平台没有可用销量字段 | Amazon（796 条）、Walmart（1,000 条） |

## 汇总表

| 表 | 粒度 | 主要字段 |
|---|---|---|
| `platform_summary` | 平台 | `n_records`, `n_valid`, `median_price_usd`, `avg_rating`, `rating_coverage`, `sales_coverage`, `median_reviews` |
| `category_summary` | 统一品类 | `n_records`, `product_share`, `median_price_usd`, `avg_rating`, `gmv_monthly_usd`, `gmv_share` |
| `price_bands` | 平台 × 价格带 | `band`, `band_order`, `n`, `share` |
| `monthly_gmv` | 月 | `month`, `gmv_usd`, `orders`, `items`, `aov_usd` |
| `seller_summary` | Olist 卖家 | `n_products`, `gmv_usd`, `gmv_share`, `cumulative_share`, `avg_rating` |
| `data_quality` | 平台 | `rating_missing`, `sales_missing`, `price_outliers`, `other_category`, `estimated_sales` |
| `kpis` | 全样本 | `total_records`, `valid_records`, `median_price_usd`, `avg_rating`, `rating_coverage`, `sales_coverage` |
| `finance_context` | 全样本 | `median_order_value_usd`, `avg_order_value_usd`, `median_item_price_usd`, `top_category`, `top_category_share` |

## 统一品类

`美妆个护`、`服饰鞋包`、`3C数码`、`家居生活`、`母婴玩具`、`运动户外`、`食品饮料`、`汽车用品`、`珠宝配饰`、`图书文娱`、`其他`。

## 价格带

`< $10`、`$10–30`、`$30–100`、`$100–300`、`$300+`（USD）。

## 文件

- 明细：`data/processed/competitor_products.csv`
- 汇总：`data/processed/{platform_summary,category_summary,price_bands,data_quality}.csv`
- 站点数据：`site/data/dashboard.json` / `dashboard.js`
- 数据库：`data/processed/analysis.duckdb`（不提交，可重建）
