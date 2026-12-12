# Dashboard Prediksi Konsentrasi CO

Aplikasi Flask untuk proyek *Prediksi Konsentrasi Karbon Monoksida (CO) Menggunakan Random Forest Regression pada Air Quality Dataset*.
Aplikasi ini **tidak melatih model**. Model dan imputer dimuat dari file hasil export notebook Colab, sehingga hasil prediksinya sama dengan hasil di laporan.

Halaman:
- **Dashboard**: grafik CO aktual vs prediksi pada data testing, perbandingan MAE/RMSE/R² tiga model, feature importance, ringkasan data, dan rata-rata CO per jam.
- **Prediksi**: form input 5 respons sensor, suhu, RH, AH, dan waktu. Ada tombol untuk mengisi form dari data testing supaya hasil bisa dibandingkan dengan nilai alat referensi.
- **Tentang model**: tabel evaluasi lengkap, alur preprocessing, dan keterbatasan.

## Langkah 1: Export model dari Colab

1. Buka notebook `UAS_ML_FloraVidelia.ipynb`, lalu pilih **Runtime > Run all**.
2. Tambahkan sel baru di **paling bawah** notebook, tempel isi `colab_export_cell.py`, lalu jalankan.
3. Pastikan outputnya menampilkan `hasil muat ulang identik: True` untuk ketiga model dan imputer.
4. Catat tiga baris versi yang dicetak (`scikit-learn==...`, `numpy==...`, `pandas==...`).
5. File `co_model_export.zip` akan terunduh otomatis.

## Langkah 2: Pasang file export

Ekstrak `co_model_export.zip`, lalu:
- salin isi folder `models/` ke folder `models/` aplikasi ini,
- salin isi folder `data/` ke folder `data/` aplikasi ini.

Buka `requirements.txt` dan ganti baris `scikit-learn`, `numpy`, `pandas` dengan tiga baris versi dari Langkah 1.
Ini penting: file `.joblib` bisa gagal dimuat atau memberi hasil berbeda jika versinya tidak sama dengan Colab.

## Langkah 3: Jalankan di komputer sendiri

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
flask --app app run --debug
```

Buka http://127.0.0.1:5000. Cek juga http://127.0.0.1:5000/health, hasilnya harus `"ok": true`.

Uji yang disarankan sebelum deploy:
1. Di halaman Prediksi, pilih **Isi dari data testing** lalu **Hitung prediksi**. Nilai Gradient Boosting harus sama dengan kolom `pred_gb` di `data/test_predictions.csv` untuk jam yang sama.
2. Kosongkan satu kolom sensor: hasil harus menampilkan keterangan "Diisi dengan median training".
3. Isi nilai sensor yang sangat besar (misalnya 5000): harus muncul peringatan di luar rentang training.

## Langkah 4: Deploy

Struktur ini siap untuk platform yang menjalankan aplikasi Python dengan perintah start `gunicorn app:app`
(misalnya Render, Railway, PythonAnywhere, atau Hugging Face Spaces dengan Docker). Ketentuan paket gratis tiap platform bisa berubah, jadi cek halaman resminya.

Langkah umum:
1. Buat repositori GitHub dan push seluruh folder ini, **termasuk** `models/` dan `data/`.
   Jika `model_rf.joblib` lebih dari 100 MB, GitHub akan menolaknya. Dalam kasus itu, gunakan Git LFS.
2. Di platform hosting, buat Web Service dari repositori tersebut.
   - Build command: `pip install -r requirements.txt`
   - Start command: `gunicorn app:app`
   - Atur versi Python sama dengan Colab (lihat dengan `!python --version` di Colab).
3. Setelah deploy selesai, buka `/health` di URL aplikasi untuk memastikan model termuat.
4. Link aplikasi itulah yang dikumpulkan. Paket gratis biasanya membuat aplikasi "tidur" jika lama tidak diakses, jadi buka link beberapa menit sebelum presentasi.

## Struktur folder

```
app.py                  aplikasi Flask (memuat model sekali saat start)
colab_export_cell.py    sel export untuk ditempel di akhir notebook
requirements.txt
Procfile                perintah start untuk hosting
models/                 model_gb/rf/lr.joblib, imputer.joblib, metadata.json
data/                   test_predictions.csv
templates/              halaman HTML (Jinja)
static/                 style.css, charts.js, prediksi.js, vendor/chart.umd.min.js
```

## Konsistensi dengan notebook

| Notebook | Aplikasi |
|---|---|
| Sel 17: `replace(-200, np.nan)` | Input −200 atau kosong menjadi NaN |
| Sel 23: `dt.hour`, `dt.dayofweek` (Senin = 0), `dt.month` | Fitur Jam, Hari, Bulan dibuat dengan cara yang sama |
| Sel 24: urutan `fitur_akhir` | Kolom disusun dari `metadata.json["fitur"]` |
| Sel 24: `imputer.fit_transform` pada training | Aplikasi hanya memanggil `imputer.transform`, median tidak dihitung ulang |
| Sel 28: model terlatih | Dimuat dari `.joblib`, tidak dilatih ulang |

Endpoint JSON tersedia di `POST /api/prediksi`, misalnya:
`{"datetime": "2005-03-01T08:00", "PT08.S1(CO)": 1200, "PT08.S2(NMHC)": 950, "PT08.S3(NOx)": 800, "PT08.S4(NO2)": 1500, "PT08.S5(O3)": 1100, "T": 12.5, "RH": 55, "AH": 0.8}`

Chart.js 4.4.1 (lisensi MIT) disertakan di `static/vendor/`.
