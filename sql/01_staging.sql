-- 01_staging.sql
-- 只做“原样装载”：所有字段先读成 VARCHAR，清洗交给 02_clean.sql。
-- 这样可以把脏数据、类型转换失败和口径差异都留在 SQL 层显式处理。

CREATE OR REPLACE TABLE stg_olist_products AS
SELECT *
FROM read_csv_auto('data/raw/olist/olist_products_dataset.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_olist_items AS
SELECT *
FROM read_csv_auto('data/raw/olist/olist_order_items_dataset.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_olist_orders AS
SELECT *
FROM read_csv_auto('data/raw/olist/olist_orders_dataset.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_olist_reviews AS
SELECT *
FROM read_csv_auto('data/raw/olist/olist_order_reviews_dataset.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_olist_sellers AS
SELECT *
FROM read_csv_auto('data/raw/olist/olist_sellers_dataset.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_category_translation AS
SELECT *
FROM read_csv_auto('data/raw/olist/product_category_name_translation.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_amazon AS
SELECT timestamp, title, seller_name, brand, initial_price, final_price,
       currency, availability, reviews_count, categories, rating,
       date_first_available, bought_past_month, asin, url
FROM read_csv_auto('data/raw/marketplace/amazon-products.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_walmart AS
SELECT timestamp, product_name, brand, seller, final_price, initial_price,
       currency, rating, review_count, root_category_name, category_name,
       product_id, sku, url
FROM read_csv_auto('data/raw/marketplace/walmart-products.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_lazada AS
SELECT url, title, rating, reviews, initial_price, final_price, currency,
       seller_name, breadcrumb, brand, number_sold, gmv, sku
FROM read_csv_auto('data/raw/marketplace/lazada-products.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_fx_rates AS
SELECT *
FROM read_csv_auto('data/external/fx_rates.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);

CREATE OR REPLACE TABLE stg_category_rules AS
SELECT priority::INTEGER AS priority,
       lower(trim(keyword)) AS keyword,
       trim(category_std) AS category_std
FROM read_csv_auto('data/external/category_rules.csv',
                   HEADER = TRUE, ALL_VARCHAR = TRUE);
