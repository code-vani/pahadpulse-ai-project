"""FastAPI Inference Service for PahadPulse AI 2.0."""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

import joblib
import numpy as np
import pandas as pd
import shap
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from pipelines.train_all import ARTIFACTS_DIR, DEFAULT_DATASET_PATH, train_all

app = FastAPI(title="PahadPulse AI 2.0 ML Service", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _registry_path() -> str:
    return os.path.join(ARTIFACTS_DIR, "model_registry.json")


def ensure_models() -> Dict[str, Any]:
    """Ensure model_registry.json exists by auditing/training ONLY on DEFAULT_DATASET_PATH (never auto-fabricating synthetic data)."""
    if not os.path.exists(_registry_path()):
        return train_all(DEFAULT_DATASET_PATH)
    with open(_registry_path()) as f:
        return json.load(f)


def _require_trained_model(registry: Dict[str, Any], model_key: str, required_files: List[str]) -> Dict[str, Any]:
    entry = registry.get("models", {}).get(model_key, {})
    artifacts_ready = all(os.path.exists(os.path.join(ARTIFACTS_DIR, f)) for f in required_files)
    if not entry.get("trained") or not artifacts_ready:
        raise HTTPException(
            status_code=503,
            detail={
                "status": entry.get("status", "BLOCKED_INSUFFICIENT_DATA"),
                "trained": False,
                "model": model_key,
                "reason": entry.get("reason") or "Model artifact unavailable due to insufficient genuine training data.",
                "missing_requirements": entry.get("missing_requirements", []),
                "usable_genuine_records": entry.get("usable_genuine_records", 0),
            },
        )
    return entry


class DemandRequest(BaseModel):
    product: str
    district: str
    horizon_days: int = Field(default=30, ge=7, le=90)
    tourism_index: float = Field(default=68.0, ge=0, le=100)
    temp_c: float = Field(default=19.0)
    rainfall_mm: float = Field(default=32.0)
    festival_flag: int = Field(default=0, ge=0, le=1)


class PriceRequest(BaseModel):
    product: str
    district: str
    horizon_days: int = Field(default=30, ge=7, le=90)
    tourism_index: float = Field(default=68.0, ge=0, le=100)


class YieldRequest(BaseModel):
    crop: str
    district: str
    rainfall_mm: float = Field(default=120.0, ge=0, le=2000)
    temp_c: float = Field(default=18.5, ge=-10, le=50)
    soil_ph: float = Field(default=6.4, ge=3.5, le=9.5)


class AnomalyObservation(BaseModel):
    date: str
    price_per_kg: float
    demand_index: float
    tourism_index: float = 65.0
    rainfall_mm: float = 30.0


class AnomalyRequest(BaseModel):
    product: str
    district: str
    observations: List[AnomalyObservation]


class SeasonalRequest(BaseModel):
    product: str
    district: str


@app.on_event("startup")
def startup_event():
    ensure_models()


@app.get("/health")
def health():
    registry = ensure_models()
    audit = registry.get("dataset_audit", {})
    models = registry.get("models", {})
    trained_models = [k for k, v in models.items() if v.get("trained")]
    blocked_models = [k for k, v in models.items() if v.get("status") == "BLOCKED_INSUFFICIENT_DATA"]
    return {
        "status": "ok",
        "service": "pahadpulse-ml-fastapi",
        "is_sample_dataset": bool(registry.get("is_sample_dataset", False)),
        "dataset_source": registry.get("dataset_source"),
        "genuine_records": audit.get("genuine_records", 0),
        "synthetic_records_excluded": audit.get("synthetic_records_excluded", 0),
        "trained_models": trained_models,
        "blocked_models": blocked_models,
    }


@app.get("/api/v1/models/metrics")
def get_metrics():
    return ensure_models()


@app.post("/api/v1/train")
def retrain():
    registry = train_all(DEFAULT_DATASET_PATH)
    return {"status": "evaluated", "registry": registry}


@app.post("/api/v1/predict/demand")
def predict_demand(req: DemandRequest):
    registry = ensure_models()
    _require_trained_model(registry, "demand_forecasting", ["demand_xgb.joblib", "demand_rf.joblib"])

    xgb = joblib.load(f"{ARTIFACTS_DIR}/demand_xgb.joblib")
    rf = joblib.load(f"{ARTIFACTS_DIR}/demand_rf.joblib")
    today = datetime.now(timezone.utc)
    points = []
    for day in range(1, req.horizon_days + 1, max(1, req.horizon_days // 15)):
        dt = today + timedelta(days=day)
        m = dt.month
        season = "Winter" if m in (12, 1, 2) else "Spring" if m in (3, 4) else "Summer" if m in (5, 6) else "Monsoon" if m in (7, 8, 9) else "Autumn"
        row = pd.DataFrame([{
            "month": m,
            "festival_flag": req.festival_flag,
            "tourism_index": req.tourism_index,
            "temp_c": req.temp_c,
            "rainfall_mm": req.rainfall_mm,
            "soil_ph": 6.4,
            "month_sin": float(np.sin(2 * np.pi * m / 12.0)),
            "month_cos": float(np.cos(2 * np.pi * m / 12.0)),
            "district": req.district,
            "product": req.product,
            "season": season,
        }])
        px = float(xgb.predict(row)[0])
        pr = float(rf.predict(row)[0])
        spread = abs(px - pr)
        points.append({
            "date": dt.strftime("%Y-%m-%d"),
            "xgboost_demand": round(px, 2),
            "rf_demand": round(pr, 2),
            "ensemble_demand": round((px + pr) / 2.0, 2),
            "lower_bound": round(min(px, pr) - spread * 0.5, 2),
            "upper_bound": round(max(px, pr) + spread * 0.5, 2),
        })
    return {
        "mode": "FASTAPI_ML_SERVICE",
        "is_sample_dataset": bool(registry.get("is_sample_dataset", False)),
        "product": req.product,
        "district": req.district,
        "forecast": points,
    }


@app.post("/api/v1/predict/price")
def predict_price(req: PriceRequest):
    registry = ensure_models()
    _require_trained_model(registry, "price_prediction", ["price_xgb.joblib", "price_rf.joblib"])

    xgb = joblib.load(f"{ARTIFACTS_DIR}/price_xgb.joblib")
    rf = joblib.load(f"{ARTIFACTS_DIR}/price_rf.joblib")
    today = datetime.now(timezone.utc)
    points = []
    for day in range(0, req.horizon_days + 1, max(1, req.horizon_days // 12)):
        dt = today + timedelta(days=day)
        m = dt.month
        season = "Winter" if m in (12, 1, 2) else "Spring" if m in (3, 4) else "Summer" if m in (5, 6) else "Monsoon" if m in (7, 8, 9) else "Autumn"
        row = pd.DataFrame([{
            "month": m,
            "festival_flag": 1 if m in (4, 5, 10, 11) else 0,
            "tourism_index": req.tourism_index,
            "temp_c": 18.0,
            "rainfall_mm": 35.0,
            "soil_ph": 6.4,
            "month_sin": float(np.sin(2 * np.pi * m / 12.0)),
            "month_cos": float(np.cos(2 * np.pi * m / 12.0)),
            "district": req.district,
            "product": req.product,
            "season": season,
        }])
        px = float(xgb.predict(row)[0])
        pr = float(rf.predict(row)[0])
        points.append({
            "date": dt.strftime("%Y-%m-%d"),
            "predicted_price": round((px + pr) / 2.0, 2),
            "xgb_price": round(px, 2),
            "rf_price": round(pr, 2),
        })
    peak_point = max(points, key=lambda p: p["predicted_price"])
    return {
        "mode": "FASTAPI_ML_SERVICE",
        "is_sample_dataset": bool(registry.get("is_sample_dataset", False)),
        "product": req.product,
        "district": req.district,
        "forecast": points,
        "best_selling_window": peak_point,
    }


@app.post("/api/v1/predict/yield")
def predict_yield(req: YieldRequest):
    registry = ensure_models()
    _require_trained_model(registry, "crop_yield_prediction", ["yield_rf.joblib", "yield_xgb.joblib"])

    rf = joblib.load(f"{ARTIFACTS_DIR}/yield_rf.joblib")
    xgb = joblib.load(f"{ARTIFACTS_DIR}/yield_xgb.joblib")
    m = datetime.now(timezone.utc).month
    season = "Winter" if m in (12, 1, 2) else "Spring" if m in (3, 4) else "Summer" if m in (5, 6) else "Monsoon" if m in (7, 8, 9) else "Autumn"
    row = pd.DataFrame([{
        "month": m,
        "festival_flag": 0,
        "tourism_index": 60.0,
        "temp_c": req.temp_c,
        "rainfall_mm": req.rainfall_mm,
        "soil_ph": req.soil_ph,
        "month_sin": float(np.sin(2 * np.pi * m / 12.0)),
        "month_cos": float(np.cos(2 * np.pi * m / 12.0)),
        "district": req.district,
        "product": req.crop,
        "season": season,
    }])
    rf_val = float(rf.predict(row)[0])
    xgb_val = float(xgb.predict(row)[0])
    est = (rf_val + xgb_val) / 2.0
    risk = "High" if (req.rainfall_mm > 350 or req.rainfall_mm < 15 or req.temp_c > 32) else "Moderate" if (req.soil_ph < 5.5 or req.soil_ph > 7.8) else "Low"

    row_transformed = xgb.named_steps["prep"].transform(row)
    if hasattr(row_transformed, "toarray"):
        row_transformed = row_transformed.toarray()
    explainer = shap.TreeExplainer(xgb.named_steps["model"])
    shap_row = explainer.shap_values(row_transformed)[0]
    feat_names = list(xgb.named_steps["prep"].get_feature_names_out())
    top_shap = sorted(zip(feat_names, shap_row), key=lambda x: abs(x[1]), reverse=True)[:5]

    return {
        "mode": "FASTAPI_ML_SERVICE",
        "is_sample_dataset": bool(registry.get("is_sample_dataset", False)),
        "crop": req.crop,
        "district": req.district,
        "estimated_yield_qtl_ha": round(est, 2),
        "rf_yield": round(rf_val, 2),
        "xgb_yield": round(xgb_val, 2),
        "production_risk": risk,
        "shap_attributions": [
            {"feature": n.replace("num__", "").replace("cat__", ""), "shap_value": round(float(v), 4)}
            for n, v in top_shap
        ],
    }


@app.post("/api/v1/detect/anomalies")
def detect_anomalies(req: AnomalyRequest):
    registry = ensure_models()
    _require_trained_model(registry, "anomaly_detection", ["anomaly_iforest.joblib"])

    if not req.observations:
        raise HTTPException(status_code=400, detail="observations must not be empty")
    iso = joblib.load(f"{ARTIFACTS_DIR}/anomaly_iforest.joblib")
    arr = np.array([[o.price_per_kg, o.demand_index, o.tourism_index, o.rainfall_mm] for o in req.observations])
    preds = iso.predict(arr)
    scores = iso.decision_function(arr)
    results = []
    for obs, pred, score in zip(req.observations, preds, scores):
        results.append({
            "date": obs.date,
            "price_per_kg": obs.price_per_kg,
            "demand_index": obs.demand_index,
            "is_anomaly": bool(pred == -1),
            "anomaly_score": round(float(score), 4),
        })
    return {
        "mode": "FASTAPI_ML_SERVICE",
        "is_sample_dataset": bool(registry.get("is_sample_dataset", False)),
        "product": req.product,
        "district": req.district,
        "anomaly_count": sum(1 for r in results if r["is_anomaly"]),
        "results": results,
    }


@app.post("/api/v1/analyze/seasonal")
def analyze_seasonal(req: SeasonalRequest):
    registry = ensure_models()
    _require_trained_model(registry, "seasonal_trend_analysis", ["seasonal_prophet.joblib", "seasonal_xgb.joblib"])

    seasonal_xgb = joblib.load(f"{ARTIFACTS_DIR}/seasonal_xgb.joblib")
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    series = []
    for idx, label in enumerate(months):
        m = idx + 1
        season = "Winter" if m in (12, 1, 2) else "Spring" if m in (3, 4) else "Summer" if m in (5, 6) else "Monsoon" if m in (7, 8, 9) else "Autumn"
        festival = 1 if m in (4, 5, 10, 11) else 0
        tourism = 80.0 if m in (4, 5, 6, 10) else 45.0 if m in (7, 8) else 65.0
        row = pd.DataFrame([{
            "month": m,
            "festival_flag": festival,
            "tourism_index": tourism,
            "temp_c": 18.0,
            "rainfall_mm": 120.0 if m in (7, 8) else 25.0,
            "soil_ph": 6.4,
            "month_sin": float(np.sin(2 * np.pi * m / 12.0)),
            "month_cos": float(np.cos(2 * np.pi * m / 12.0)),
            "district": req.district,
            "product": req.product,
            "season": season,
        }])
        pred_val = float(seasonal_xgb.predict(row)[0])
        series.append({
            "month": label,
            "monthNumber": m,
            "seasonalDemand": round(pred_val, 1),
            "seasonalPrice": round(pred_val, 1),
            "tourismIndex": tourism,
            "festivalWindow": bool(festival),
            "harvestWindow": m in (4, 5, 9, 10, 11),
        })
    return {
        "mode": "FASTAPI_ML_SERVICE",
        "is_sample_dataset": bool(registry.get("is_sample_dataset", False)),
        "product": req.product,
        "district": req.district,
        "series": series,
    }
