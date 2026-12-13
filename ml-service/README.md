# PahadPulse AI 2.0 — Python FastAPI ML Service

This directory contains the standalone Python Machine Learning microservice implementing all 5 forecasting, anomaly detection, and seasonal decomposition models using **Pandas, NumPy, Scikit-learn, XGBoost, Prophet, and SHAP**.

## Models Implemented
1. **Demand Forecasting**: XGBoost Regressor + Random Forest Regressor + Prophet (7, 15, 30-day horizons)
2. **Market Price Prediction**: XGBoost Regressor + Random Forest Regressor with selling window identification
3. **Crop Yield Prediction**: Random Forest + XGBoost with rainfall, temperature, soil pH features and SHAP factor attribution
4. **Market Anomaly Detection**: Isolation Forest on price-demand residuals
5. **Seasonal Trend Analysis**: Prophet decomposition + seasonal XGBoost features (tourism & festival multipliers)

## Local Setup & Training
```bash
cd ml-service
source .venv/bin/activate
pip install -r requirements.txt
python pipelines/train_all.py
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

`pipelines/train_all.py` audits `data/PahadPulse_Uttarakhand_Experimental_3000.csv`, separates `REAL_SOURCE_RECORD` rows from `SYNTHETIC_AUGMENTATION` rows, excludes synthetic records from validation/evaluation, checks per-model target and historical depth sufficiency, and marks any model without sufficient genuine data as `BLOCKED_INSUFFICIENT_DATA`.

## Cloud Run Deployment & Web Bridge Setup
1. Build and deploy `ml-service/` to Google Cloud Run (listens on `$PORT`, default `8000`):
   ```bash
   cd ml-service
   gcloud run deploy pahadpulse-ml-service --source . --region asia-south1 --allow-unauthenticated
   ```
2. Copy the deployed Cloud Run HTTPS service URL and set `ML_SERVICE_URL` in the PahadPulse web application environment secrets (e.g., `ML_SERVICE_URL=https://pahadpulse-ml-service-xxxx.run.app`).
3. For local development, set `ML_SERVICE_URL=http://127.0.0.1:8000`.
