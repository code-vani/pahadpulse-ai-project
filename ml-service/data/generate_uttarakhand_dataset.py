"""
Generates a clearly labeled SAMPLE Uttarakhand agricultural, market, weather,
and tourism dataset for development and ML pipeline training.
Never represents synthetic records as verified government mandi feeds.
"""
import os
import numpy as np
import pandas as pd

DISTRICTS = [
    "Dehradun", "Nainital", "Almora", "Chamoli", "Pauri Garhwal",
    "Uttarkashi", "Tehri Garhwal", "Rudraprayag", "Pithoragarh",
    "Bageshwar", "Champawat", "Haridwar"
]

PRODUCTS = {
    "Himalayan Apple": {"base_price": 115.0, "base_demand": 78.0, "peak_months": [8, 9, 10]},
    "Raw Forest Honey": {"base_price": 540.0, "base_demand": 64.0, "peak_months": [11, 12, 1, 5]},
    "Mandua (Finger Millet)": {"base_price": 58.0, "base_demand": 71.0, "peak_months": [10, 11, 12, 1]},
    "Pahadi Rajma": {"base_price": 155.0, "base_demand": 74.0, "peak_months": [9, 10, 11]},
    "Kumaoni Turmeric": {"base_price": 210.0, "base_demand": 59.0, "peak_months": [1, 2, 3, 11]},
    "Rhododendron (Buransh) Squash": {"base_price": 280.0, "base_demand": 55.0, "peak_months": [4, 5, 6]},
    "Himalayan Kiwi": {"base_price": 195.0, "base_demand": 62.0, "peak_months": [10, 11, 12]},
    "Red Mountain Rice": {"base_price": 132.0, "base_demand": 68.0, "peak_months": [10, 11, 12]},
}

FESTIVAL_MONTHS = {4, 5, 10, 11}  # Char Dham opening, Diwali/Dussehra harvest peak


def generate_dataset(output_path: str = "data/uttarakhand_sample_market_data.csv") -> pd.DataFrame:
    rng = np.random.default_rng(42)
    dates = pd.date_range(start="2024-01-01", end="2026-06-30", freq="W")
    rows = []

    for dt in dates:
        month = dt.month
        season = (
            "Winter" if month in (12, 1, 2)
            else "Spring" if month in (3, 4)
            else "Summer" if month in (5, 6)
            else "Monsoon" if month in (7, 8, 9)
            else "Autumn"
        )
        festival_flag = 1 if month in FESTIVAL_MONTHS else 0

        for d_idx, district in enumerate(DISTRICTS):
            tourism_base = 82 if district in ("Nainital", "Dehradun", "Haridwar", "Chamoli") else 52
            tourism_idx = float(np.clip(
                tourism_base + (18 if month in (4, 5, 6, 10) else -10 if month in (7, 8) else 0) + rng.normal(0, 4),
                15, 100
            ))
            temp_c = float(18 + 8 * np.sin((month - 3) * np.pi / 6) - (d_idx % 4) * 1.6 + rng.normal(0, 1.5))
            rainfall_mm = float(max(0, (190 if month in (7, 8) else 25) + rng.normal(0, 15)))

            for product, meta in PRODUCTS.items():
                is_peak = 1 if month in meta["peak_months"] else 0
                demand = meta["base_demand"] * (1.18 if is_peak else 0.94) + 0.22 * tourism_idx + 6.5 * festival_flag + rng.normal(0, 4.2)
                price = meta["base_price"] * (1.12 if not is_peak else 0.97) + 0.14 * demand + rng.normal(0, 5.5)

                # Inject ~2.5% realistic market anomalies for Isolation Forest training
                if rng.random() < 0.025:
                    price *= rng.choice([0.68, 1.38])
                    demand *= rng.choice([0.62, 1.45])

                yield_qtl_ha = max(4.0, 22.0 + 0.03 * rainfall_mm - 0.12 * abs(temp_c - 18.0) + rng.normal(0, 1.8))

                rows.append({
                    "date": dt.strftime("%Y-%m-%d"),
                    "district": district,
                    "product": product,
                    "month": month,
                    "season": season,
                    "festival_flag": festival_flag,
                    "tourism_index": round(tourism_idx, 2),
                    "temp_c": round(temp_c, 2),
                    "rainfall_mm": round(rainfall_mm, 2),
                    "soil_ph": round(float(rng.uniform(5.8, 7.1)), 2),
                    "demand_index": round(float(max(10.0, demand)), 2),
                    "price_per_kg": round(float(max(15.0, price)), 2),
                    "yield_qtl_ha": round(float(yield_qtl_ha), 2),
                    "is_sample_dataset": True,
                })

    df = pd.DataFrame(rows)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    df.to_csv(output_path, index=False)
    print(f"Generated sample dataset with {len(df)} rows at {output_path}")
    return df


if __name__ == "__main__":
    generate_dataset()
