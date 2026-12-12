/* Tombol "Isi dari data testing", tampilan 2 desimal, dan "Kosongkan" di halaman prediksi.
   Nilai ditampilkan maksimal 2 angka di belakang koma, tetapi nilai asli disimpan di
   data-asli dan dikirim saat "Hitung prediksi", sehingga hasilnya identik dengan notebook.
   Jika kolom diketik ulang oleh pengguna, nilai asli dibuang dan ketikan pengguna yang dipakai. */
   (function () {
    const form = document.getElementById('form-prediksi');
    if (!form) return;
    const info = document.getElementById('info-contoh');
    const aktual = document.getElementById('co_aktual');
    const angka = (x, d) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
    const duaDesimal = (x) => String(Math.round(x * 100) / 100);
  
    function isiNilai(el, nilai) {
      if (nilai === null || nilai === undefined || nilai === '') {
        el.value = '';
        delete el.dataset.asli;
        return;
      }
      if (typeof nilai !== 'number') { el.value = nilai; delete el.dataset.asli; return; }
      const tampil = duaDesimal(nilai);
      el.value = tampil;
      if (tampil !== String(nilai)) el.dataset.asli = String(nilai);
      else delete el.dataset.asli;
    }
  
    // input manual: buang nilai asli kolom itu, dan nilai alat referensi tidak lagi dibandingkan
    form.addEventListener('input', (e) => {
      if (!e.isTrusted) return;
      if (e.target.dataset) delete e.target.dataset.asli;
      if (aktual.value) {
        aktual.value = '';
        info.textContent = 'Input diubah, jadi nilai alat referensi tidak lagi dibandingkan.';
      }
    });
  
    // saat dikirim, kolom yang belum diubah memakai nilai aslinya
    form.addEventListener('submit', () => {
      for (const el of form.querySelectorAll('input[data-asli]')) el.value = el.dataset.asli;
    });
  
    const tombolContoh = document.getElementById('isi-contoh');
    if (tombolContoh) {
      tombolContoh.addEventListener('click', async () => {
        tombolContoh.disabled = true;
        try {
          const r = await fetch('/api/contoh');
          if (!r.ok) throw new Error();
          const d = await r.json();
          for (const [nama, nilai] of Object.entries(d)) {
            const el = form.elements.namedItem(nama);
            if (!el || nama === 'co_aktual') continue;
            isiNilai(el, nilai);
            el.classList.remove('baru-diisi'); void el.offsetWidth; el.classList.add('baru-diisi');
            setTimeout(() => el.classList.remove('baru-diisi'), 900);
          }
          aktual.value = d.co_aktual;
          const kosong = Object.entries(d).filter(([, x]) => x === null).length;
          info.textContent = `Diambil dari data testing ${d.datetime.replace('T', ' ')}. Alat referensi mencatat ${angka(d.co_aktual, 1)} mg/m³.` +
            (kosong ? ` ${kosong} nilai sensor memang hilang di data asli dan akan diisi median.` : '');
        } catch {
          info.textContent = 'Contoh data testing tidak bisa dimuat. Isi form secara manual.';
        } finally {
          tombolContoh.disabled = false;
        }
      });
    }
  
    document.getElementById('kosongkan').addEventListener('click', (e) => {
      e.preventDefault();
      for (const el of form.querySelectorAll('input')) { el.value = ''; delete el.dataset.asli; }
      info.textContent = '';
    });
  })();
  