/* Grafik dashboard - Chart.js 4. Warna mengikuti entitas (model/aktual), bukan peringkat. */
(function () {
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  const WARNA = {
    'Gradient Boosting': v('--s-gb'),
    'Random Forest': v('--s-rf'),
    'Linear Regression': v('--s-lr'),
    aktual: v('--s-aktual'),
  };
  const URUTAN_MODEL = ['Gradient Boosting', 'Random Forest', 'Linear Regression'];
  const LABEL_FITUR = {
    'PT08.S1(CO)': 'Sensor S1 (CO)', 'PT08.S2(NMHC)': 'Sensor S2 (NMHC)', 'PT08.S3(NOx)': 'Sensor S3 (NOx)',
    'PT08.S4(NO2)': 'Sensor S4 (NO2)', 'PT08.S5(O3)': 'Sensor S5 (O3)', T: 'Suhu', RH: 'Kelembapan relatif',
    AH: 'Kelembapan absolut', Jam: 'Jam', Hari: 'Hari', Bulan: 'Bulan',
  };
  const angka = (x, d = 2) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);

  Chart.defaults.locale = 'id-ID';
  Chart.defaults.font.family = '"IBM Plex Sans", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = v('--ink-2');
  Chart.defaults.borderColor = v('--rule');
  Chart.defaults.animation = false;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.plugins.tooltip.backgroundColor = v('--ink');
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 6;
  Chart.defaults.plugins.legend.labels.boxWidth = 12;
  Chart.defaults.plugins.legend.labels.boxHeight = 12;
  Chart.defaults.plugins.legend.labels.useBorderRadius = true;
  Chart.defaults.plugins.legend.labels.borderRadius = 3;

  const grid = { color: v('--rule'), drawTicks: false };
  const tanpaGrid = { display: false };

  const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus',
    'September', 'Oktober', 'November', 'Desember'];
  const JAM = Array.from({ length: 24 }, (_, j) => String(j).padStart(2, '0'));

  function tanggalPanjang(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d));
    return `${NAMA_HARI[t.getUTCDay()]}, ${d} ${NAMA_BULAN[m - 1]} ${y}`;
  }

  function tanggalPendek(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d));
    return `${NAMA_HARI[t.getUTCDay()].slice(0, 3)}, ${d} ${NAMA_BULAN[m - 1].slice(0, 3)} ${y}`;
  }

  // Kelompokkan data per tanggal: rata-rata harian + isi 24 jam (null bila jam itu tidak ada datanya)
  function kelompokHari(seri) {
    const peta = new Map();
    seri.waktu.forEach((w, i) => {
      const hari = w.slice(0, 10);
      const jam = Number(w.slice(11, 13));
      if (!peta.has(hari)) peta.set(hari, { aktual: Array(24).fill(null), prediksi: Array(24).fill(null) });
      const h = peta.get(hari);
      h.aktual[jam] = seri.aktual[i];
      h.prediksi[jam] = seri.prediksi[i];
    });
    return peta;
  }

  function rataRata(arr) {
    const v = arr.filter((x) => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }

  function seriWaktu(id, seri, namaModel) {
    const el = document.getElementById(id);
    if (!el || !seri) return;
    const perHari = kelompokHari(seri);
    const daftarHari = [...perHari.keys()];
    const harian = {
      label: daftarHari,
      aktual: daftarHari.map((h) => rataRata(perHari.get(h).aktual)),
      prediksi: daftarHari.map((h) => rataRata(perHari.get(h).prediksi)),
    };

    const nav = document.getElementById('navigasi-hari');
    const pilih = document.getElementById('pilih-hari');
    const sebelum = document.getElementById('hari-sebelum');
    const berikut = document.getElementById('hari-berikut');
    const ringkasan = document.getElementById('ringkasan-hari');
    daftarHari.forEach((h) => {
      const n = perHari.get(h).aktual.filter((x) => x !== null).length;
      pilih.add(new Option(tanggalPanjang(h) + (n < 24 ? ` (${n} jam)` : ''), h));
    });
    // hari awal: hari pertama yang datanya lengkap 24 jam
    let hariAktif = daftarHari.find((h) => perHari.get(h).aktual.every((x) => x !== null)) || daftarHari[0];
    let mode = 'harian';

    const chart = new Chart(el, {
      type: 'line',
      data: {
        labels: harian.label,
        datasets: [
          { label: 'CO aktual (alat referensi)', data: harian.aktual, borderColor: WARNA.aktual, backgroundColor: WARNA.aktual,
            borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0, spanGaps: false },
          { label: 'Prediksi ' + namaModel, data: harian.prediksi, borderColor: WARNA[namaModel], backgroundColor: WARNA[namaModel],
            borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0, spanGaps: false },
        ],
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'start' },
          tooltip: {
            callbacks: {
              title: (c) => (mode === 'jam' ? `${tanggalPanjang(hariAktif)}, pukul ${c[0].label}.00`
                : `${tanggalPanjang(c[0].label)} (rata-rata harian)`),
              label: (c) => ` ${c.dataset.label}: ${c.parsed.y === null ? 'tidak ada data' : angka(c.parsed.y) + ' mg/m³'}`,
            },
          },
        },
        scales: {
          x: { grid: tanpaGrid, title: { display: false, text: 'Jam' },
            ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: window.innerWidth < 600 ? 4 : 8,
              callback(val) { const l = this.getLabelForValue(val); return mode === 'jam' ? l + '.00' : l.slice(0, 10); } } },
          y: { grid, border: { display: false }, beginAtZero: true, title: { display: true, text: 'CO (mg/m³)' } },
        },
      },
    });

    const isiTabel = document.getElementById('isi-tabel');
    const judulTabel = document.getElementById('judul-tabel');
    const kolomWaktu = document.getElementById('kolom-waktu');

    function isiTabelDetail(label, aktual, prediksi, judul, namaKolom) {
      if (!isiTabel) return;
      judulTabel.textContent = judul;
      kolomWaktu.textContent = namaKolom;
      const selisih = aktual.map((a, i) => (a === null || prediksi[i] === null ? null : prediksi[i] - a));
      const maks = Math.max(...selisih.filter((x) => x !== null).map(Math.abs), 0.01);
      isiTabel.innerHTML = label.map((l, i) => {
        if (aktual[i] === null) {
          return `<tr class="baris-kosong"><td>${l}</td><td class="num">–</td><td class="num">–</td><td class="num">tidak ada data</td><td class="kolom-bar"></td></tr>`;
        }
        const d = selisih[i];
        const tanda = d > 0 ? '+' : d < 0 ? '−' : '';
        return `<tr><td>${l}</td><td class="num">${angka(aktual[i])}</td><td class="num">${angka(prediksi[i])}</td>` +
          `<td class="num">${tanda}${angka(Math.abs(d))}</td>` +
          `<td class="kolom-bar"><div class="bar-selisih" style="width:${(Math.abs(d) / maks) * 100}%"></div></td></tr>`;
      }).join('');
    }

    function tampilkanHari() {
      const h = perHari.get(hariAktif);
      chart.data.labels = JAM;
      chart.data.datasets[0].data = h.aktual;
      chart.data.datasets[1].data = h.prediksi;
      chart.data.datasets.forEach((d) => { d.pointRadius = 3; d.borderWidth = 2; });
      chart.options.scales.x.title.display = true;
      chart.options.scales.x.ticks.maxTicksLimit = window.innerWidth < 600 ? 7 : 12;
      chart.update();

      pilih.value = hariAktif;
      const idx = daftarHari.indexOf(hariAktif);
      sebelum.disabled = idx <= 0;
      berikut.disabled = idx >= daftarHari.length - 1;

      const pasangan = h.aktual.map((a, j) => [a, h.prediksi[j]]).filter(([a]) => a !== null);
      const mae = pasangan.reduce((t, [a, p]) => t + Math.abs(a - p), 0) / pasangan.length;
      let puncak = 0;
      h.aktual.forEach((a, j) => { if (a !== null && (h.aktual[puncak] === null || a > h.aktual[puncak])) puncak = j; });
      ringkasan.innerHTML =
        `<div><dt>Jam tersedia</dt><dd>${pasangan.length} dari 24</dd></div>` +
        `<div><dt>Rata-rata aktual</dt><dd>${angka(rataRata(h.aktual))} mg/m³</dd></div>` +
        `<div><dt>Rata-rata prediksi</dt><dd>${angka(rataRata(h.prediksi))} mg/m³</dd></div>` +
        `<div><dt>MAE hari ini</dt><dd>${angka(mae)} mg/m³</dd></div>` +
        `<div><dt>Puncak aktual</dt><dd>pukul ${JAM[puncak]}.00</dd></div>`;
      isiTabelDetail(JAM.map((j) => j + '.00'), h.aktual, h.prediksi,
        `Lihat angka per jam untuk ${tanggalPanjang(hariAktif)}`, 'Jam');
    }

    function tampilkanHarian() {
      chart.data.labels = harian.label;
      chart.data.datasets[0].data = harian.aktual;
      chart.data.datasets[1].data = harian.prediksi;
      chart.data.datasets.forEach((d) => { d.pointRadius = 0; d.borderWidth = 2; });
      chart.options.scales.x.title.display = false;
      chart.options.scales.x.ticks.maxTicksLimit = window.innerWidth < 600 ? 4 : 8;
      chart.update();
      isiTabelDetail(harian.label.map(tanggalPendek), harian.aktual, harian.prediksi,
        `Lihat angka rata-rata per hari (${harian.label.length} hari)`, 'Tanggal');
    }

    document.querySelectorAll('[data-resolusi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.resolusi;
        document.querySelectorAll('[data-resolusi]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        nav.hidden = mode !== 'jam';
        if (mode === 'jam') tampilkanHari(); else tampilkanHarian();
      });
    });
    tampilkanHarian();
    pilih.addEventListener('change', () => { hariAktif = pilih.value; tampilkanHari(); });
    sebelum.addEventListener('click', () => { hariAktif = daftarHari[daftarHari.indexOf(hariAktif) - 1]; tampilkanHari(); });
    berikut.addEventListener('click', () => { hariAktif = daftarHari[daftarHari.indexOf(hariAktif) + 1]; tampilkanHari(); });
  }

  function batangMetrik(id, metrik, kunci, desimal) {
    const el = document.getElementById(id);
    if (!el) return;
    const urut = URUTAN_MODEL.map((n) => metrik.find((m) => m.model === n)).filter(Boolean);
    new Chart(el, {
      type: 'bar',
      data: {
        labels: urut.map((m) => m.model),
        datasets: [{ data: urut.map((m) => m[kunci]), backgroundColor: urut.map((m) => WARNA[m.model]),
          borderRadius: 4, borderSkipped: 'start', barPercentage: 0.7, categoryPercentage: 0.9 }],
      },
      options: {
        indexAxis: 'y',
        plugins: { legend: { display: false },
          tooltip: { callbacks: { title: (c) => urut[c[0].dataIndex].model, label: (c) => ' ' + angka(c.parsed.x, desimal) } } },
        scales: {
          x: { beginAtZero: true, grid, border: { display: false }, ticks: { maxTicksLimit: 6 } },
          y: { grid: tanpaGrid, afterFit: (a) => { a.width = 130; } },
        },
      },
    });
  }

  function importance(id, imp) {
    const el = document.getElementById(id);
    if (!el || !imp) return;
    const acuan = imp['Gradient Boosting'] || Object.values(imp)[0];
    const fitur = Object.keys(acuan).sort((a, b) => acuan[b] - acuan[a]);
    const model = ['Gradient Boosting', 'Random Forest'].filter((m) => imp[m]);
    new Chart(el, {
      type: 'bar',
      data: {
        labels: fitur.map((f) => LABEL_FITUR[f] || f),
        datasets: model.map((m) => ({ label: m, data: fitur.map((f) => imp[m][f]), backgroundColor: WARNA[m],
          borderColor: v('--surface'), borderWidth: { top: 1, bottom: 1 }, borderRadius: 4, borderSkipped: 'start',
          barPercentage: 0.9, categoryPercentage: 0.75 })),
      },
      options: {
        indexAxis: 'y',
        interaction: { mode: 'index', axis: 'y', intersect: false },
        plugins: { legend: { position: 'top', align: 'start' },
          tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${angka(c.parsed.x * 100, 1)}%` } } },
        scales: {
          x: { beginAtZero: true, grid, border: { display: false }, ticks: { callback: (x) => angka(x * 100, 0) + '%' } },
          y: { grid: tanpaGrid },
        },
      },
    });
  }

  function perJam(id, data) {
    const el = document.getElementById(id);
    if (!el || !data) return;
    const jam = Object.keys(data).map(Number).sort((a, b) => a - b);
    new Chart(el, {
      type: 'bar',
      data: {
        labels: jam.map((j) => String(j).padStart(2, '0')),
        datasets: [{ label: 'Rata-rata CO', data: jam.map((j) => data[j]), backgroundColor: WARNA.aktual,
          borderRadius: 4, borderSkipped: 'start', barPercentage: 0.8, categoryPercentage: 0.9 }],
      },
      options: {
        plugins: { legend: { display: false },
          tooltip: { callbacks: { title: (c) => 'Pukul ' + c[0].label + '.00', label: (c) => ` ${angka(c.parsed.y)} mg/m³` } } },
        scales: {
          x: { grid: tanpaGrid, title: { display: true, text: 'Jam' } },
          y: { beginAtZero: true, grid, border: { display: false }, title: { display: true, text: 'CO (mg/m³)' } },
        },
      },
    });
  }

  window.GrafikCO = {
    dashboard(d) {
      seriWaktu('grafik-seri', d.seri, d.terbaik);
      batangMetrik('grafik-mae', d.metrik, 'mae', 3);
      batangMetrik('grafik-rmse', d.metrik, 'rmse', 3);
      batangMetrik('grafik-r2', d.metrik, 'r2', 3);
      importance('grafik-fitur', d.importance);
      perJam('grafik-jam', d.co_per_jam);
    },
  };
})();
