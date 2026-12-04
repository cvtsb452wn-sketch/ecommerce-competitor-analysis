-- 03_analysis.sql
-- 面向图表与网页的汇总层。所有比例都基于 is_valid=1 的记录；
-- 销量/GMV 只在“有真实销量口径”的平台之间比较，避免把评论数代理当成 GMV。

CREATE OR REPLACE TABLE platform_summary AS
SELECT
    platform,
    platform_type,
    COUNT(*) AS n_records,
    SUM(is_valid) AS n_valid,
    ROUND(median(price_usd) FILTER (WHERE is_valid = 1), 2) AS median_price_usd,
    ROUND(avg(rating) FILTER (WHERE rating IS NOT NULL AND is_valid = 1), 2) AS avg_rating,
    ROUND(avg(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END)
          FILTER (WHERE is_valid = 1), 3) AS rating_coverage,
    ROUND(avg(CASE WHEN sales_monthly_est > 0 THEN 1 ELSE 0 END)
          FILTER (WHERE is_valid = 1), 3) AS sales_coverage,
    ROUND(median(review_count) FILTER (WHERE is_valid = 1), 0) AS median_reviews,
    ROUND(sum(gmv_monthly_usd) FILTER (WHERE is_valid = 1), 2) AS gmv_monthly_usd
FROM competitor_products
GROUP BY 1, 2
ORDER BY n_records DESC;

CREATE OR REPLACE TABLE category_summary AS
WITH base AS (
    SELECT
        category_std,
        COUNT(*) AS n_records,
        SUM(is_valid) AS n_valid,
        median(price_usd) FILTER (WHERE is_valid = 1) AS median_price_usd,
        avg(rating) FILTER (WHERE rating IS NOT NULL AND is_valid = 1) AS avg_rating,
        sum(gmv_monthly_usd) FILTER (WHERE is_valid = 1) AS gmv_monthly_usd
    FROM competitor_products
    GROUP BY 1
)
SELECT
    category_std,
    n_records,
    n_valid,
    ROUND(n_records::DOUBLE / SUM(n_records) OVER (), 3) AS product_share,
    ROUND(median_price_usd, 2) AS median_price_usd,
    ROUND(avg_rating, 2) AS avg_rating,
    ROUND(gmv_monthly_usd, 2) AS gmv_monthly_usd,
    ROUND(COALESCE(gmv_monthly_usd, 0) / NULLIF(SUM(gmv_monthly_usd) OVER (), 0), 3) AS gmv_share
FROM base
ORDER BY n_records DESC;

CREATE OR REPLACE TABLE price_bands AS
WITH b AS (
    SELECT
        platform,
        CASE
            WHEN price_usd < 10  THEN '< $10'
            WHEN price_usd < 30  THEN '$10–30'
            WHEN price_usd < 100 THEN '$30–100'
            WHEN price_usd < 300 THEN '$100–300'
            ELSE '$300+'
        END AS band,
        CASE
            WHEN price_usd < 10  THEN 1
            WHEN price_usd < 30  THEN 2
            WHEN price_usd < 100 THEN 3
            WHEN price_usd < 300 THEN 4
            ELSE 5
        END AS band_order
    FROM competitor_products
    WHERE is_valid = 1
)
SELECT
    platform,
    band,
    band_order,
    COUNT(*) AS n,
    ROUND(COUNT(*)::DOUBLE / SUM(COUNT(*)) OVER (PARTITION BY platform), 3) AS share
FROM b
GROUP BY 1, 2, 3
ORDER BY platform, band_order;

CREATE OR REPLACE TABLE monthly_gmv AS
SELECT
    date_trunc('month', i.purchased_at) AS month,
    ROUND(SUM(i.price_brl * TRY_CAST(fx.rate_to_usd AS DOUBLE)), 0) AS gmv_usd,
    COUNT(DISTINCT i.order_id) AS orders,
    COUNT(*) AS items,
    ROUND(SUM(i.price_brl * TRY_CAST(fx.rate_to_usd AS DOUBLE))
          / NULLIF(COUNT(DISTINCT i.order_id), 0), 2) AS aov_usd
FROM olist_items_valid i
CROSS JOIN (SELECT rate_to_usd FROM stg_fx_rates WHERE currency = 'BRL') fx
WHERE i.purchased_at >= TIMESTAMP '2017-01-01'
  AND i.purchased_at <  TIMESTAMP '2018-09-01'
GROUP BY 1
ORDER BY 1;

CREATE OR REPLACE TABLE top_competitors AS
SELECT
    competitor_name,
    platform,
    COUNT(*) AS n_products,
    ROUND(SUM(gmv_monthly_usd), 2) AS gmv_monthly_usd,
    ROUND(avg(rating) FILTER (WHERE rating IS NOT NULL), 2) AS avg_rating
FROM competitor_products
WHERE is_valid = 1
GROUP BY 1, 2
HAVING SUM(gmv_monthly_usd) IS NOT NULL
ORDER BY gmv_monthly_usd DESC
LIMIT 15;

CREATE OR REPLACE TABLE kpis AS
SELECT
    COUNT(*) AS total_records,
    COUNT(DISTINCT platform) AS platforms,
    COUNT(DISTINCT category_std) AS categories,
    SUM(is_valid) AS valid_records,
    ROUND(median(price_usd) FILTER (WHERE is_valid = 1), 2) AS median_price_usd,
    ROUND(avg(rating) FILTER (WHERE rating IS NOT NULL AND is_valid = 1), 2) AS avg_rating,
    ROUND(avg(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END)
          FILTER (WHERE is_valid = 1), 3) AS rating_coverage,
    ROUND(avg(CASE WHEN sales_monthly_est > 0 THEN 1 ELSE 0 END)
          FILTER (WHERE is_valid = 1), 3) AS sales_coverage,
    ROUND(sum(gmv_monthly_usd) FILTER (WHERE is_valid = 1), 0) AS gmv_monthly_usd
FROM competitor_products;

CREATE OR REPLACE TABLE finance_context AS
WITH order_value AS (
    SELECT order_id, SUM(price_brl + freight_brl) AS v_brl
    FROM olist_items_valid
    GROUP BY 1
),
fx AS (
    SELECT TRY_CAST(rate_to_usd AS DOUBLE) AS brl
    FROM stg_fx_rates
    WHERE currency = 'BRL'
)
SELECT
    ROUND(median(v_brl) * (SELECT brl FROM fx), 2) AS median_order_value_usd,
    ROUND(avg(v_brl) * (SELECT brl FROM fx), 2) AS avg_order_value_usd,
    COUNT(*) AS n_orders,
    (SELECT ROUND(median(price_usd), 2) FROM competitor_products WHERE is_valid = 1) AS median_item_price_usd,
    (SELECT category_std FROM category_summary ORDER BY n_records DESC LIMIT 1) AS top_category,
    (SELECT product_share FROM category_summary ORDER BY n_records DESC LIMIT 1) AS top_category_share
FROM order_value;

CREATE OR REPLACE TABLE data_quality AS
SELECT
    platform,
    COUNT(*) AS n_records,
    SUM(rating_missing) AS rating_missing,
    SUM(sales_missing) AS sales_missing,
    SUM(is_price_outlier) AS price_outliers,
    SUM(CASE WHEN category_std = '其他' THEN 1 ELSE 0 END) AS other_category,
    SUM(is_estimated_sales) AS estimated_sales
FROM competitor_products
GROUP BY 1
ORDER BY n_records DESC;

CREATE OR REPLACE TABLE scatter_points AS
SELECT
    record_id,
    platform,
    platform_type,
    category_std,
    ROUND(price_usd, 2) AS price_usd,
    ROUND(rating, 2) AS rating,
    review_count,
    ROUND(sales_monthly_est, 2) AS sales_monthly_est,
    ROUND(gmv_monthly_usd, 2) AS gmv_monthly_usd,
    left(product_name, 80) AS product_name
FROM competitor_products
WHERE is_valid = 1
  AND rating IS NOT NULL
  AND review_count > 0
ORDER BY md5(record_id)
LIMIT 5000;

CREATE OR REPLACE TABLE top_table AS
SELECT
    record_id,
    platform,
    category_std,
    left(product_name, 60) AS product_name,
    ROUND(price_usd, 2) AS price_usd,
    ROUND(rating, 2) AS rating,
    review_count,
    ROUND(sales_monthly_est, 2) AS sales_monthly_est,
    ROUND(gmv_monthly_usd, 2) AS gmv_monthly_usd
FROM competitor_products
WHERE is_valid = 1
ORDER BY review_count DESC
LIMIT 200;

-- Olist 卖家集中度：用真实订单 GMV 做帕累托，不和货架平台的口径混算
CREATE OR REPLACE TABLE seller_summary AS
WITH fx AS (
    SELECT TRY_CAST(rate_to_usd AS DOUBLE) AS brl
    FROM stg_fx_rates
    WHERE currency = 'BRL'
),
s AS (
    SELECT
        seller_id,
        COUNT(*) AS n_products,
        SUM(gmv_brl * fx.brl) AS gmv_usd,
        AVG(rating) AS avg_rating
    FROM olist_sample
    CROSS JOIN fx
    GROUP BY 1
)
SELECT
    seller_id,
    n_products,
    ROUND(gmv_usd, 2) AS gmv_usd,
    ROUND(gmv_usd / SUM(gmv_usd) OVER (), 4) AS gmv_share,
    ROUND(SUM(gmv_usd) OVER (ORDER BY gmv_usd DESC) / SUM(gmv_usd) OVER (), 4) AS cumulative_share,
    ROUND(avg_rating, 2) AS avg_rating
FROM s
ORDER BY gmv_usd DESC;
