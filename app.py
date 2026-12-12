"""
Dashboard Prediksi Konsentrasi CO - Air Quality Dataset (UCI)
Flora Videlia S - Individual Project Machine Learning

Aplikasi ini TIDAK melatih model. Model, imputer, dan metadata dimuat sekali
saat aplikasi dijalankan dari folder models/ (hasil sel export di Colab).
Preprocessing input meniru notebook:
  -200 -> NaN (sel 17), Jam/Hari/Bulan dari Datetime (sel 23),
  urutan 11 fitur = fitur_akhir, imputasi median memakai imputer.transform (sel 24).
"""
import json
import math
import random
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template, request

BASE = Path(__file__).resolve().parent
MODEL_DIR = BASE / "models"
DATA_DIR = BASE / "data"

# File statis ada di public/static: Vercel menyajikan folder public/ lewat CDN,
# dan Flask lokal menyajikannya dari folder yang sama di URL /static.
app = Flask(__name__, static_folder=str(BASE / "public" / "static"), static_url_path="/static")

LABEL_FITUR = {
    "PT08.S1(CO)": ("Sensor S1 (CO)", "respons sensor"),
    "PT08.S2(NMHC)": ("Sensor S2 (NMHC)", "respons sensor"),
    "PT08.S3(NOx)": ("Sensor S3 (NOx)", "respons sensor"),
    "PT08.S4(NO2)": ("Sensor S4 (NO2)", "respons sensor"),
    "PT08.S5(O3)": ("Sensor S5 (O3)", "respons sensor"),
    "T": ("Suhu", "°C"),
    "RH": ("Kelembapan relatif", "%"),
    "AH": ("Kelembapan absolut", "AH"),
}
NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
              "Agustus", "September", "Oktober", "November", "Desember"]
NAMA_HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
KODE_MODEL = {"Gradient Boosting": "gb", "Random Forest": "rf", "Linear Regression": "lr"}


# ---------------------------------------------------------------- pemuatan
def muat_artefak():
    """Memuat model, imputer, metadata, dan data testing satu kali."""
    wajib = [MODEL_DIR / "metadata.json", MODEL_DIR / "imputer.joblib"]
    hilang = [p.name for p in wajib if not p.exists()]
    if hilang:
        return None, hilang
    meta = json.loads((MODEL_DIR / "metadata.json").read_text())
    models = {}
    for nama, file in meta["file_model"].items():
        path = MODEL_DIR / file
        if path.exists():
            models[nama] = joblib.load(path)
        else:
            hilang.append(file)
    if meta["model_terbaik"] not in models:
        return None, hilang
    test_path = DATA_DIR / "test_predictions.csv"
    test_df = pd.read_csv(test_path, parse_dates=["Datetime"]) if test_path.exists() else None
    return {
        "meta": meta,
        "imputer": joblib.load(MODEL_DIR / "imputer.joblib"),
        "models": models,
        "test": test_df,
    }, hilang


ART, FILE_HILANG = muat_artefak()


# ------------------------------------------------------------ preprocessing
def ke_angka(nilai):
    if nilai is None:
        return np.nan
    teks = str(nilai).strip().replace(",", ".")
    if teks == "":
        return np.nan
    try:
        x = float(teks)
    except ValueError:
        raise ValueError(f"'{nilai}' bukan angka")
    if not math.isfinite(x):
        raise ValueError(f"'{nilai}' bukan angka")
    return x


def siapkan_input(data):
    """Mengubah input mentah menjadi 1 baris fitur yang sama dengan X_test di notebook."""
    meta = ART["meta"]
    fitur_sensor = meta["fitur_sensor"]

    try:
        waktu = pd.to_datetime(data.get("datetime"))
    except (ValueError, TypeError):
        waktu = pd.NaT
    if pd.isna(waktu):
        raise ValueError("Isi tanggal dan jam pengukuran.")

    baris, salah = {}, []
    for c in fitur_sensor:
        try:
            baris[c] = ke_angka(data.get(c))
        except ValueError:
            salah.append(LABEL_FITUR[c][0])
    if salah:
        raise ValueError("Nilai berikut harus berupa angka: " + ", ".join(salah) + ".")

    # -200 adalah penanda data hilang pada dataset asli (sel 17)
    baris = {c: (np.nan if v == -200 else v) for c, v in baris.items()}
    kosong = [c for c in fitur_sensor if pd.isna(baris[c])]
    if len(kosong) == len(fitur_sensor):
        raise ValueError("Isi minimal satu nilai sensor. Jika semua kosong, model hanya menebak dari median.")

    # fitur waktu (sel 23): dayofweek -> Senin = 0
    baris.update(Jam=waktu.hour, Hari=waktu.dayofweek, Bulan=waktu.month)

    X = pd.DataFrame([baris], columns=meta["fitur"], dtype=float)
    X = pd.DataFrame(ART["imputer"].transform(X), columns=meta["fitur"])  # transform, bukan fit

    peringatan = []
    for c in fitur_sensor:
        v = baris[c]
        lo, hi = meta["rentang_fitur"][c]
        if not pd.isna(v) and (v < lo or v > hi):
            peringatan.append(
                f"{LABEL_FITUR[c][0]} = {fmt(v, 2)} berada di luar rentang data training "
                f"({fmt(lo, 2)} sampai {fmt(hi, 2)}). Model berbasis pohon tidak dapat "
                f"memprediksi di luar pola yang pernah dipelajari, jadi hasilnya kurang dapat diandalkan."
            )
    bulan_train = bulan_di_training(meta)
    if bulan_train is not None and waktu.month not in bulan_train:
        peringatan.append(
            f"Bulan {NAMA_BULAN[waktu.month - 1]} tidak ada di data training, sehingga fitur Bulan belum pernah dipelajari untuk bulan ini."
        )
    info_waktu = {"jam": waktu.hour, "hari": NAMA_HARI[waktu.dayofweek], "bulan": waktu.month}
    diisi = [{"fitur": LABEL_FITUR[c][0], "median": meta["median_imputasi"][c]} for c in kosong]
    return X, peringatan, diisi, info_waktu


def bulan_di_training(meta):
    awal, akhir = meta["dataset"]["periode_train"]
    rng = pd.period_range(pd.Timestamp(awal).to_period("M"), pd.Timestamp(akhir).to_period("M"), freq="M")
    return {p.month for p in rng}


def prediksi(data):
    X, peringatan, diisi, info_waktu = siapkan_input(data)
    meta = ART["meta"]
    urutan = [meta["model_terbaik"]] + [m for m in ART["models"] if m != meta["model_terbaik"]]
    hasil = []
    for nama in urutan:
        y = float(ART["models"][nama].predict(X)[0])
        hasil.append({"model": nama, "kode": KODE_MODEL.get(nama, "x"), "co": max(y, 0.0), "mentah": y,
                      "terbaik": nama == meta["model_terbaik"]})
    return {"hasil": hasil, "peringatan": peringatan, "diisi": diisi, "waktu": info_waktu}


# ------------------------------------------------------------------ helper
def fmt(x, d=2):
    """Format angka gaya Indonesia: 1.234,56"""
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return "–"
    s = f"{x:,.{d}f}"
    return s.replace(",", "§").replace(".", ",").replace("§", ".")


def fmt_tanggal(ts):
    t = pd.Timestamp(ts)
    return f"{t.day} {NAMA_BULAN[t.month - 1]} {t.year}"


def tampil_input(nilai):
    """Nilai di form ditampilkan maksimal 2 desimal; nilai asli disimpan di data-asli."""
    teks = "" if nilai is None else str(nilai)
    try:
        x = float(teks.replace(",", "."))
    except ValueError:
        return teks
    bulat = f"{x:.2f}".rstrip("0").rstrip(".")
    return bulat if len(teks) > len(bulat) else teks


app.jinja_env.filters["angka"] = fmt
app.jinja_env.filters["tampil"] = tampil_input
app.jinja_env.filters["tanggal"] = fmt_tanggal


@app.context_processor
def konteks_umum():
    return {"label_fitur": LABEL_FITUR, "kode_model": KODE_MODEL}


def butuh_artefak(fn):
    from functools import wraps

    @wraps(fn)
    def bungkus(*a, **kw):
        if ART is None:
            return render_template("setup.html", hilang=FILE_HILANG), 503
        return fn(*a, **kw)
    return bungkus


def data_grafik():
    meta = ART["meta"]
    test = ART["test"]
    g = {"metrik": meta["metrik"], "co_per_jam": meta["co_per_jam"],
         "importance": meta["feature_importance"], "terbaik": meta["model_terbaik"]}
    if test is not None:
        kode = KODE_MODEL[meta["model_terbaik"]]
        g["seri"] = {
            "waktu": test["Datetime"].dt.strftime("%Y-%m-%d %H:%M").tolist(),
            "aktual": test["CO_aktual"].round(3).tolist(),
            "prediksi": test[f"pred_{kode}"].round(3).tolist(),
        }
    return g


# ------------------------------------------------------------------ routes
@app.route("/")
@butuh_artefak
def dashboard():
    meta = ART["meta"]
    terbaik = next(m for m in meta["metrik"] if m["model"] == meta["model_terbaik"])
    metrik_urut = sorted(meta["metrik"], key=lambda m: -m["r2"])
    return render_template("dashboard.html", meta=meta, terbaik=terbaik,
                           metrik_urut=metrik_urut, grafik=data_grafik(), halaman="dashboard")


@app.route("/prediksi", methods=["GET", "POST"])
@butuh_artefak
def halaman_prediksi():
    meta = ART["meta"]
    nilai = dict(request.form) if request.method == "POST" else {}
    hasil, galat = None, None
    if request.method == "POST":
        try:
            hasil = prediksi(request.form)
        except ValueError as e:
            galat = str(e)
        if hasil and request.form.get("co_aktual"):
            try:
                hasil["aktual"] = float(request.form["co_aktual"])
            except ValueError:
                pass
    return render_template("prediksi.html", meta=meta, nilai=nilai, hasil=hasil, galat=galat,
                           ada_contoh=ART["test"] is not None, halaman="prediksi")


@app.route("/model")
@butuh_artefak
def halaman_model():
    meta = ART["meta"]
    metrik_urut = sorted(meta["metrik"], key=lambda m: -m["r2"])
    tidak_ada = [NAMA_BULAN[b - 1] for b in range(1, 13) if b not in bulan_di_training(meta)]
    return render_template("model.html", meta=meta, metrik_urut=metrik_urut,
                           bulan_tidak_ada=tidak_ada, halaman="model")


@app.route("/api/contoh")
@butuh_artefak
def api_contoh():
    """Satu baris acak dari data testing (nilai mentah, NaN dikirim sebagai kosong)."""
    test = ART["test"]
    if test is None:
        return jsonify({"error": "data/test_predictions.csv tidak ditemukan"}), 404
    r = test.iloc[random.randrange(len(test))]
    out = {c: (None if pd.isna(r[c]) else float(r[c])) for c in ART["meta"]["fitur_sensor"]}
    out["datetime"] = r["Datetime"].strftime("%Y-%m-%dT%H:%M")
    out["co_aktual"] = float(r["CO_aktual"])
    return jsonify(out)


@app.route("/api/prediksi", methods=["POST"])
@butuh_artefak
def api_prediksi():
    data = request.get_json(silent=True) or {}
    try:
        return jsonify(prediksi(data))
    except ValueError as e:
        return jsonify({"error": str(e)}), 400


@app.route("/health")
def health():
    return jsonify({"ok": ART is not None, "file_hilang": FILE_HILANG})


if __name__ == "__main__":
    app.run(debug=True)
