-- 02_clean.sql
-- 目标：把 4 个平台、5 种口径的原始记录，统一成 30,000 条商品级竞品表。
-- 关键动作：订单有效性过滤、价格解析、币种换算、品类映射、评分/销量口径统一、质量标记。

-- ---------- Olist：先聚合到商品级 ----------
CREATE OR REPLACE TABLE olist_items_valid AS
SELECT
    i.order_id,
    i.product_id,
    i.seller_id,
    TRY_CAST(i.price AS DOUBLE)         AS price_brl,
    TRY_CAST(i.freight_value AS DOUBLE) AS freight_brl,
    TRY_CAST(o.order_purchase_timestamp AS TIMESTAMP) AS purchased_at
FROM stg_olist_items i
JOIN stg_olist_orders o USING (order_id)
WHERE o.order_status NOT IN ('canceled', 'unavailable')
  AND TRY_CAST(i.price AS DOUBLE) > 0;

-- 同一订单可能有多条评价，只取最新一条，避免商品评分被重复放大
CREATE OR REPLACE TABLE olist_reviews_latest AS
SELECT order_id, review_score
FROM (
    SELECT
        order_id,
        TRY_CAST(review_score AS DOUBLE) AS review_score,
        ROW_NUMBER() OVER (
            PARTITION BY order_id
            ORDER BY TRY_CAST(review_creation_date AS TIMESTAMP) DESC
        ) AS rn
    FROM stg_olist_reviews
) t
WHERE rn = 1 AND review_score IS NOT NULL;

CREATE OR REPLACE TABLE olist_seller_counts AS
SELECT product_id, seller_id, COUNT(*) AS n_items
FROM olist_items_valid
GROUP BY 1, 2;

CREATE OR REPLACE TABLE olist_seller_mode AS
SELECT product_id, seller_id
FROM (
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY product_id
               ORDER BY n_items DESC, seller_id
           ) AS rn
    FROM olist_seller_counts
) t
WHERE rn = 1;

CREATE OR REPLACE TABLE olist_product_agg AS
WITH p AS (
    SELECT
        pr.product_id,
        COALESCE(t.product_category_name_english,
                 pr.product_category_name,
                 'unknown') AS category_raw,
        TRY_CAST(pr.product_photos_qty AS INTEGER) AS product_photos_qty,
        TRY_CAST(pr.product_weight_g AS DOUBLE)     AS product_weight_g
    FROM stg_olist_products pr
    LEFT JOIN stg_category_translation t
           ON pr.product_category_name = t.product_category_name
),
a AS (
    SELECT
        product_id,
        COUNT(*)              AS units_sold,
        SUM(price_brl)        AS gmv_brl,
        AVG(price_brl)        AS avg_price_brl,
        AVG(freight_brl)      AS avg_freight_brl,
        MIN(purchased_at)     AS first_sale,
        MAX(purchased_at)     AS last_sale,
        COUNT(DISTINCT order_id) AS n_orders
    FROM olist_items_valid
    GROUP BY 1
),
r AS (
    SELECT
        i.product_id,
        AVG(rv.review_score) AS rating,
        COUNT(*)             AS review_count
    FROM olist_items_valid i
    JOIN olist_reviews_latest rv USING (order_id)
    GROUP BY 1
)
SELECT
    a.product_id,
    p.category_raw,
    sm.seller_id,
    a.units_sold,
    a.gmv_brl,
    a.avg_price_brl,
    a.avg_freight_brl,
    a.first_sale,
    a.last_sale,
    a.n_orders,
    p.product_photos_qty,
    p.product_weight_g,
    r.rating,
    COALESCE(r.review_count, 0) AS review_count,
    ROUND(
        a.units_sold::DOUBLE
        / GREATEST(DATEDIFF('day', a.first_sale, TIMESTAMP '2018-10-17') / 30.44 + 1, 1),
        2
    ) AS sales_monthly
FROM a
JOIN p USING (product_id)
LEFT JOIN olist_seller_mode sm USING (product_id)
LEFT JOIN r USING (product_id);

-- 固定随机种子式抽样：product_id 为十六进制哈希，按字典序取前 27,000 条
CREATE OR REPLACE TABLE olist_sample AS
SELECT *
FROM olist_product_agg
ORDER BY product_id
LIMIT 27000;

-- ---------- 统一四平台字段 ----------
CREATE OR REPLACE TABLE unified_raw AS
WITH olist AS (
    SELECT
        'Olist'::VARCHAR                 AS platform,
        '交易型平台'::VARCHAR            AS platform_type,
        product_id::VARCHAR              AS product_id,
        (COALESCE(NULLIF(category_raw, 'unknown'), '未分类')
            || ' #' || substr(product_id, 1, 8))::VARCHAR AS product_name,
        category_raw::VARCHAR            AS category_raw,
        NULL::VARCHAR                    AS brand,
        seller_id::VARCHAR               AS seller_name,
        'BRL'::VARCHAR                   AS currency,
        avg_price_brl::DOUBLE            AS price_local,
        NULL::DOUBLE                     AS list_price_local,
        rating::DOUBLE                   AS rating,
        review_count::BIGINT             AS review_count,
        units_sold::BIGINT               AS units_sold_lifetime,
        sales_monthly::DOUBLE            AS sales_monthly_raw,
        'actual_orders'::VARCHAR         AS sales_basis,
        first_sale::TIMESTAMP            AS first_sale,
        last_sale::TIMESTAMP             AS last_sale
    FROM olist_sample
),
amazon AS (
    SELECT
        'Amazon'::VARCHAR                AS platform,
        '货架型平台'::VARCHAR            AS platform_type,
        COALESCE(NULLIF(asin, ''), md5(url))::VARCHAR AS product_id,
        left(title, 160)::VARCHAR        AS product_name,
        json_extract_string(categories, '$[0]')::VARCHAR AS category_raw,
        brand::VARCHAR                   AS brand,
        seller_name::VARCHAR             AS seller_name,
        upper(trim(currency))::VARCHAR   AS currency,
        TRY_CAST(replace(replace(trim(final_price), '"', ''), ',', '') AS DOUBLE) AS price_local,
        NULLIF(TRY_CAST(replace(replace(trim(initial_price), '"', ''), ',', '') AS DOUBLE), 0) AS list_price_local,
        NULLIF(TRY_CAST(rating AS DOUBLE), 0) AS rating,
        TRY_CAST(reviews_count AS BIGINT) AS review_count,
        NULL::BIGINT                     AS units_sold_lifetime,
        NULLIF(TRY_CAST(bought_past_month AS DOUBLE), 0)::DOUBLE AS sales_monthly_raw,
        CASE WHEN TRY_CAST(bought_past_month AS DOUBLE) > 0
             THEN 'bought_past_month' ELSE 'no_sales_data' END::VARCHAR AS sales_basis,
        NULL::TIMESTAMP                  AS first_sale,
        NULL::TIMESTAMP                  AS last_sale
    FROM stg_amazon
),
walmart AS (
    SELECT
        'Walmart'::VARCHAR               AS platform,
        '货架型平台'::VARCHAR            AS platform_type,
        COALESCE(NULLIF(product_id, ''), NULLIF(sku, ''), md5(url))::VARCHAR AS product_id,
        left(product_name, 160)::VARCHAR AS product_name,
        root_category_name::VARCHAR      AS category_raw,
        brand::VARCHAR                   AS brand,
        seller::VARCHAR                  AS seller_name,
        upper(trim(currency))::VARCHAR   AS currency,
        TRY_CAST(final_price AS DOUBLE)  AS price_local,
        NULLIF(TRY_CAST(initial_price AS DOUBLE), 0) AS list_price_local,
        NULLIF(TRY_CAST(rating AS DOUBLE), 0) AS rating,
        TRY_CAST(review_count AS BIGINT) AS review_count,
        NULL::BIGINT                     AS units_sold_lifetime,
        NULL::DOUBLE                     AS sales_monthly_raw,
        'no_sales_data'::VARCHAR          AS sales_basis,
        NULL::TIMESTAMP                  AS first_sale,
        NULL::TIMESTAMP                  AS last_sale
    FROM stg_walmart
),
lazada AS (
    SELECT
        'Lazada'::VARCHAR                AS platform,
        '货架型平台'::VARCHAR            AS platform_type,
        COALESCE(NULLIF(sku, ''), md5(url))::VARCHAR AS product_id,
        left(title, 160)::VARCHAR        AS product_name,
        json_extract_string(breadcrumb, '$[0]')::VARCHAR AS category_raw,
        brand::VARCHAR                   AS brand,
        seller_name::VARCHAR             AS seller_name,
        upper(trim(currency))::VARCHAR   AS currency,
        TRY_CAST(final_price AS DOUBLE)  AS price_local,
        NULLIF(TRY_CAST(initial_price AS DOUBLE), 0) AS list_price_local,
        NULLIF(TRY_CAST(rating AS DOUBLE), 0) AS rating,
        TRY_CAST(reviews AS BIGINT)      AS review_count,
        TRY_CAST(number_sold AS BIGINT)  AS units_sold_lifetime,
        LEAST(COALESCE(TRY_CAST(number_sold AS DOUBLE), 0) / 24.0, 100000)::DOUBLE AS sales_monthly_raw,
        'platform_sold'::VARCHAR         AS sales_basis,
        NULL::TIMESTAMP                  AS first_sale,
        NULL::TIMESTAMP                  AS last_sale
    FROM stg_lazada
)
SELECT * FROM olist
UNION ALL SELECT * FROM amazon
UNION ALL SELECT * FROM walmart
UNION ALL SELECT * FROM lazada;

-- 同平台同商品去重，避免平台内重复铺货把样本量做大
CREATE OR REPLACE TABLE unified_dedup AS
SELECT * EXCLUDE (rn)
FROM (
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY platform, product_id
               ORDER BY product_name
           ) AS rn
    FROM unified_raw
) t
WHERE rn = 1;

-- 品类映射：按 keyword 优先级匹配；匹配不到统一归入“其他”
CREATE OR REPLACE TABLE unified_mapped AS
SELECT
    u.*,
    COALESCE(m.category_std, '其他') AS category_std
FROM unified_dedup u
LEFT JOIN (
    SELECT record_key, category_std
    FROM (
        SELECT
            u2.platform || '|' || u2.product_id AS record_key,
            r.category_std,
            ROW_NUMBER() OVER (
                PARTITION BY u2.platform, u2.product_id
                ORDER BY r.priority
            ) AS rn
        FROM unified_dedup u2
        JOIN stg_category_rules r
          ON strpos(lower(COALESCE(u2.category_raw, '')), r.keyword) > 0
    ) t
    WHERE rn = 1
) m
  ON u.platform || '|' || u.product_id = m.record_key;

-- ---------- 最终 30,000 条竞品表 ----------
CREATE OR REPLACE TABLE competitor_products AS
SELECT
    'CP-' || lpad(CAST(ROW_NUMBER() OVER (ORDER BY u.platform, u.product_id) AS VARCHAR), 5, '0') AS record_id,
    u.platform,
    u.platform_type,
    u.product_id,
    u.product_name,
    u.category_raw,
    u.category_std,
    u.brand,
    u.seller_name,
    COALESCE(NULLIF(u.brand, ''), NULLIF(u.seller_name, ''), u.platform) AS competitor_name,
    u.currency,
    ROUND(u.price_local, 2) AS price_local,
    ROUND(u.list_price_local, 2) AS list_price_local,
    ROUND(u.price_local * TRY_CAST(fx.rate_to_usd AS DOUBLE), 2) AS price_usd,
    ROUND(
        CASE WHEN u.list_price_local > u.price_local
             THEN 1 - u.price_local / u.list_price_local END,
        3
    ) AS discount_pct,
    ROUND(u.rating, 2) AS rating,
    u.review_count,
    u.units_sold_lifetime,
    ROUND(u.sales_monthly_raw, 2) AS sales_monthly_est,
    u.sales_basis,
    ROUND(u.price_local * TRY_CAST(fx.rate_to_usd AS DOUBLE) * u.sales_monthly_raw, 2) AS gmv_monthly_usd,
    u.first_sale,
    u.last_sale,
    CASE WHEN u.sales_basis = 'actual_orders' THEN 0 ELSE 1 END AS is_estimated_sales,
    CASE WHEN u.rating IS NULL THEN 1 ELSE 0 END AS rating_missing,
    CASE WHEN u.sales_monthly_raw IS NULL OR u.sales_monthly_raw <= 0 THEN 1 ELSE 0 END AS sales_missing,
    CASE WHEN u.price_local * TRY_CAST(fx.rate_to_usd AS DOUBLE) < 1
           OR u.price_local * TRY_CAST(fx.rate_to_usd AS DOUBLE) > 5000
         THEN 1 ELSE 0 END AS is_price_outlier,
    CASE WHEN u.price_local * TRY_CAST(fx.rate_to_usd AS DOUBLE) BETWEEN 1 AND 5000
              AND u.category_std IS NOT NULL
         THEN 1 ELSE 0 END AS is_valid
FROM unified_mapped u
LEFT JOIN stg_fx_rates fx
       ON upper(trim(fx.currency)) = u.currency;
