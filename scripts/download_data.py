"""Download the public raw data used by the pipeline.

No Kaggle credentials are required for the public Olist download.
Usage:
    python scripts/download_data.py --check
    python scripts/download_data.py
"""
from __future__ import annotations

import argparse
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW_OLIST = ROOT / "data" / "raw" / "olist"
RAW_MARKET = ROOT / "data" / "raw" / "marketplace"

OLIST_URL = "https://www.kaggle.com/api/v1/datasets/download/olistbr/brazilian-ecommerce"
OLIST_FILES = [
    "olist_products_dataset.csv",
    "olist_order_items_dataset.csv",
    "olist_orders_dataset.csv",
    "olist_order_reviews_dataset.csv",
    "olist_sellers_dataset.csv",
    "product_category_name_translation.csv",
]
MARKET_FILES = {
    "amazon-products.csv": "https://cdn.jsdelivr.net/gh/bright-cn/eCommerce-dataset-samples@main/amazon-products.csv",
    "walmart-products.csv": "https://cdn.jsdelivr.net/gh/bright-cn/eCommerce-dataset-samples@main/walmart-products.csv",
    "lazada-products.csv": "https://cdn.jsdelivr.net/gh/bright-cn/eCommerce-dataset-samples@main/lazada-products.csv",
}
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; ecommerce-competitor-portfolio/1.0)"}


def expected_files() -> list[Path]:
    return [RAW_OLIST / name for name in OLIST_FILES] + [RAW_MARKET / name for name in MARKET_FILES]


def check() -> bool:
    missing = [p for p in expected_files() if not p.exists()]
    for p in expected_files():
        print(("OK   " if p.exists() else "MISS ") + str(p.relative_to(ROOT)))
    return not missing


def fetch(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    print(f"downloading {url}\n  -> {dest.relative_to(ROOT)}")
    req = Request(url, headers=HEADERS)
    with urlopen(req, timeout=180) as response, tmp.open("wb") as fh:
        while True:
            chunk = response.read(1024 * 256)
            if not chunk:
                break
            fh.write(chunk)
    tmp.replace(dest)


def download_olist() -> None:
    if all((RAW_OLIST / name).exists() for name in OLIST_FILES):
        print("Olist files already present, skipping.")
        return
    zip_path = RAW_OLIST / "olist.zip"
    if not zip_path.exists():
        fetch(OLIST_URL, zip_path)
    with zipfile.ZipFile(zip_path) as archive:
        for name in OLIST_FILES:
            print("extracting", name)
            archive.extract(name, RAW_OLIST)
    zip_path.unlink(missing_ok=True)


def download_marketplace() -> None:
    for name, url in MARKET_FILES.items():
        dest = RAW_MARKET / name
        if dest.exists():
            print(f"{name} already present, skipping.")
            continue
        fetch(url, dest)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="only verify that files exist")
    args = parser.parse_args()
    if args.check:
        raise SystemExit(0 if check() else 1)

    download_olist()
    download_marketplace()
    print("\nDone. Data licenses: Olist CC BY-NC-SA 4.0; marketplace samples from Bright Data public demos.")
    print("Use for non-commercial portfolio work and verify platform terms before redistribution.")


if __name__ == "__main__":
    main()
