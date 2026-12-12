# =====================================================================
# SEL EXPORT MODEL - tempel di PALING BAWAH notebook UAS_ML_FloraVidelia
# (setelah sel visualisasi evaluasi). Jalankan setelah "Run all".
# Sel ini TIDAK melatih ulang model: ia hanya menyimpan model, imputer,
# dan ringkasan hasil yang sudah ada di memori Colab.
# =====================================================================
import os, json, shutil, joblib, sklearn
import numpy as np
import pandas as pd

# --- 1. Pemeriksaan: pastikan yang disimpan adalah versi 11 fitur ---------
assert len(fitur_akhir) == 11, "fitur_akhir harus berisi 11 fitur"
assert imputer.n_features_in_ == 11, "imputer bukan imputer 11 fitur (jalankan ulang sel imputasi ulang)"
assert list(X_train.columns) == fitur_akhir

os.makedirs("export/models", exist_ok=True)
os.makedirs("export/data", exist_ok=True)

# --- 2. Simpan model & imputer ---------------------------------------------
nama_file = {
    "Gradient Boosting": "model_gb.joblib",
    "Random Forest": "model_rf.joblib",
    "Linear Regression": "model_lr.joblib",
}
for nama, file in nama_file.items():
    joblib.dump(trained_models[nama], f"export/models/{file}", compress=3)
joblib.dump(imputer, "export/models/imputer.joblib")

# --- 3. Metadata untuk dashboard -------------------------------------------
eval_sorted = df_evaluasi.sort_values("R2 Score", ascending=False)
model_terbaik = eval_sorted.iloc[0]["Model"]

raw_train = train_data[fitur]          # nilai mentah (sebelum imputasi)
importance = {
    nama: dict(zip(fitur_akhir, map(float, trained_models[nama].feature_importances_)))
    for nama in ["Random Forest", "Gradient Boosting"]
}
co_per_jam = (df_model.assign(Jam=df_model["Datetime"].dt.hour)
              .groupby("Jam")[target].mean().round(3))

metadata = {
    "fitur": fitur_akhir,
    "fitur_sensor": fitur,
    "target": target,
    "model_terbaik": model_terbaik,
    "file_model": nama_file,
    "metrik": [
        {"model": r["Model"], "mae": float(r["MAE"]), "rmse": float(r["RMSE"]), "r2": float(r["R2 Score"])}
        for _, r in df_evaluasi.iterrows()
    ],
    "rentang_fitur": {c: [float(raw_train[c].min()), float(raw_train[c].max())] for c in fitur},
    "median_imputasi": dict(zip(fitur_akhir, map(float, imputer.statistics_))),
    "feature_importance": importance,
    "co_per_jam": {int(k): float(v) for k, v in co_per_jam.items()},
    "dataset": {
        "baris_awal": int(len(df)),
        "kolom_awal": int(df.shape[1] - 1),        # tanpa kolom Datetime buatan
        "baris_co_valid": int(len(df_model)),
        "baris_train": int(len(train_data)),
        "baris_test": int(len(test_data)),
        "periode_data": [str(df["Datetime"].min()), str(df["Datetime"].max())],
        "periode_train": [str(train_data["Datetime"].min()), str(train_data["Datetime"].max())],
        "periode_test": [str(test_data["Datetime"].min()), str(test_data["Datetime"].max())],
        "co_mean": float(df_model[target].mean()),
        "co_median": float(df_model[target].median()),
        "co_min": float(df_model[target].min()),
        "co_max": float(df_model[target].max()),
    },
    "versi": {"sklearn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__},
}
with open("export/models/metadata.json", "w") as f:
    json.dump(metadata, f, indent=2)

# --- 4. Data testing + prediksi (untuk grafik & tombol contoh) -------------
hasil_test = test_data[["Datetime"] + fitur].copy()     # fitur mentah, NaN dibiarkan
hasil_test["CO_aktual"] = y_test.values
for nama, kolom in [("Gradient Boosting", "pred_gb"), ("Random Forest", "pred_rf"), ("Linear Regression", "pred_lr")]:
    hasil_test[kolom] = predictions[nama]
hasil_test.to_csv("export/data/test_predictions.csv", index=False)

# --- 5. Uji konsistensi: model yang dimuat ulang harus identik -------------
for nama, file in nama_file.items():
    m = joblib.load(f"export/models/{file}")
    sama = np.allclose(m.predict(X_test), predictions[nama])
    print(f"{nama:18s} hasil muat ulang identik: {sama}")
imp = joblib.load("export/models/imputer.joblib")
X_cek = pd.DataFrame(imp.transform(test_data[fitur_akhir]), columns=fitur_akhir, index=test_data.index)
print("Imputer muat ulang identik:", np.allclose(X_cek.values, X_test.values))
print("Model terbaik:", model_terbaik)
print("\nSalin 3 baris ini ke requirements.txt (menggantikan baris yang sama):")
print(f"scikit-learn=={sklearn.__version__}")
print(f"numpy=={np.__version__}")
print(f"pandas=={pd.__version__}")

# --- 6. Zip lalu unduh -------------------------------------------------------
shutil.make_archive("co_model_export", "zip", "export")
for f in sorted(os.listdir("export/models")):
    print(f, round(os.path.getsize(f"export/models/{f}") / 1e6, 2), "MB")
from google.colab import files
files.download("co_model_export.zip")
