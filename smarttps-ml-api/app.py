import json
import numpy as np
import pandas as pd
import requests
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

API_SMARTTPS = "https://smarttps-backend.aisyahnurulwafa2.workers.dev/api/riwayat-monitoring"
KAPASITAS_L = 8.19
TOL_MENIT = 3
LAGS = [15, 30, 60]

model = joblib.load("rf_smarttps.joblib")
with open("rf_smarttps_meta.json") as f:
    META = json.load(f)
FITUR = META["features"]

app = FastAPI(title="SmartTPS ML API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

def ambil_riwayat(tps_id):
    r = requests.get(
        API_SMARTTPS,
        params={"tps": tps_id, "limit": 100},
        timeout=30
    )
    r.raise_for_status()
    return r.json()

def seri_kompartemen(hasil, tps_id, kompartemen):
    if hasil.get("tps_id") != tps_id:
        return pd.DataFrame()

    rows = [
        {
            "waktu": x["waktu_pencatatan"],
            "persen": x.get("kompartemen", {}).get(kompartemen, {}).get("persentase")
        }
        for x in hasil.get("riwayat", [])
    ]

    df = pd.DataFrame(rows)

    if df.empty:
        return df

    df["waktu"] = pd.to_datetime(
        df["waktu"], utc=True, format="ISO8601"
    )

    return (
        df.dropna(subset=["persen"])
          .sort_values("waktu")
          .reset_index(drop=True)
    )

def nilai_pada(seri, t_target):
    beda = (seri["waktu"] - t_target).abs()
    i = beda.idxmin()
    if beda.loc[i] <= pd.Timedelta(minutes=TOL_MENIT):
        return float(seri.loc[i, "persen"])
    return None

def bentuk_fitur(seri, tps_id, kompartemen):
    t_now = seri["waktu"].iloc[-1]
    v_now = float(seri["persen"].iloc[-1])
    nilai = {"v_now": v_now}
    for lag in LAGS:
        v = nilai_pada(seri, t_now - pd.Timedelta(minutes=lag))
        if v is None:
            raise HTTPException(status_code=422,
                detail=f"Riwayat kurang untuk lag {lag} menit (butuh data 60 menit terakhir).")
        nilai[f"v_lag{lag}"] = v
    nilai["slope_60"] = (v_now - nilai["v_lag60"]) / 60.0
    jkt = t_now.tz_convert("Asia/Jakarta")
    nilai["hour_jkt"] = int(jkt.hour)
    nilai["is_weekend"] = int(jkt.dayofweek >= 5)
    nilai["tps_id_TPS-02"] = int(tps_id == "TPS-02")
    nilai["tps_id_TPS-03"] = int(tps_id == "TPS-03")
    nilai["kompartemen_basah"] = int(kompartemen == "basah")
    nilai["kompartemen_kering"] = int(kompartemen == "kering")
    X = pd.DataFrame([[nilai[f] for f in FITUR]], columns=FITUR)
    return X, t_now, v_now

@app.get("/")
def health():
    return {"status": "ok", "fitur": FITUR}

@app.get("/predict")
def predict(tps: str, kompartemen: str):
    if tps not in ("TPS-01", "TPS-02", "TPS-03"):
        raise HTTPException(status_code=400, detail="tps harus TPS-01, TPS-02, atau TPS-03.")
    if kompartemen not in ("basah", "kering"):
        raise HTTPException(status_code=400, detail="kompartemen harus basah atau kering.")
    hasil = ambil_riwayat(tps)
    seri = seri_kompartemen(hasil, tps, kompartemen)
    if seri.empty:
        raise HTTPException(status_code=404, detail="Data tidak ditemukan untuk TPS/kompartemen ini.")
    X, t_now, v_now = bentuk_fitur(seri, tps, kompartemen)
    pred = float(np.clip(model.predict(X)[0], 0, 100))
    return {
        "tps": tps,
        "kompartemen": kompartemen,
        "waktu_sekarang": t_now.isoformat(),
        "waktu_prediksi": (t_now + pd.Timedelta(minutes=60)).isoformat(),
        "v_now_persen": round(v_now, 2),
        "prediksi_persen": round(pred, 2),
        "prediksi_liter": round(pred / 100 * KAPASITAS_L, 3),
    }
