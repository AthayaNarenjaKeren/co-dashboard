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

  function rataHarian(seri) {
    const grup = new Map();
    seri.waktu.forEach((w, i) => {
      const hari = w.slice(0, 10);
      if (!grup.has(hari)) grup.set(hari, { a: 0, p: 0, n: 0 });
      const g = grup.get(hari); g.a += seri.aktual[i]; g.p += seri.prediksi[i]; g.n += 1;
    });
    const hari = [...grup.keys()];
    return { waktu: hari, aktual: hari.map((h) => grup.get(h).a / grup.get(h).n), prediksi: hari.map((h) => grup.get(h).p / grup.get(h).n) };
  }

  function seriWaktu(id, seri, namaModel) {
    const el = document.getElementById(id);
    if (!el || !seri) return;
    const versi = { jam: seri, harian: rataHarian(seri) };
    const keterangan = { jam: 'per jam', harian: 'rata-rata harian' };
    let mode = 'harian';
    const chart = new Chart(el, {
      type: 'line',
      data: {
        labels: versi[mode].waktu,
        datasets: [
          { label: 'CO aktual (alat referensi)', data: versi[mode].aktual, borderColor: WARNA.aktual, backgroundColor: WARNA.aktual,
            borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0 },
          { label: 'Prediksi ' + namaModel, data: versi[mode].prediksi, borderColor: WARNA[namaModel], backgroundColor: WARNA[namaModel],
            borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0 },
        ],
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'start' },
          tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${angka(c.parsed.y)} mg/m³ (${keterangan[mode]})` } },
        },
        scales: {
          x: { grid: tanpaGrid, ticks: { maxTicksLimit: window.innerWidth < 600 ? 3 : 8, maxRotation: 0, callback(val) { return this.getLabelForValue(val).slice(0, 10); } } },
          y: { grid, border: { display: false }, beginAtZero: true, title: { display: true, text: 'CO (mg/m³)' } },
        },
      },
    });
    document.querySelectorAll('[data-resolusi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.resolusi;
        document.querySelectorAll('[data-resolusi]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        chart.data.labels = versi[mode].waktu;
        chart.data.datasets[0].data = versi[mode].aktual;
        chart.data.datasets[1].data = versi[mode].prediksi;
        const tipis = mode === 'jam' ? 1.25 : 2;
        chart.data.datasets.forEach((d) => { d.borderWidth = tipis; });
        chart.update();
      });
    });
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
