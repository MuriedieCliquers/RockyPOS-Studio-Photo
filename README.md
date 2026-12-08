# RockyPOS Studio — Migrasi Struktur Lama

## Yang dipertahankan
Frontend asli dari `EditPhoto_GuidedErase_REVISED` dipindahkan ke `public/`:
- `public/index.html`
- `public/css/style.css`
- `public/js/script.js`

Salinan kode asli disimpan di `legacy-reference/` untuk pembanding dan rollback. Desain editor, panel Auto/Manual/Hapus, canvas, navigasi, dan interaksi sentuh tetap menjadi fondasi.

## Struktur cloud
- `netlify/functions/sam-select.mjs`: kerangka endpoint SAM.
- `netlify/functions/remove-background.mjs`: kerangka endpoint penghapusan background.
- `netlify/functions/refine-background.mjs`: kerangka endpoint Smart Brush.
- `netlify.toml`: konfigurasi publish dan routing endpoint.

## Status jujur tahap ini
Ini adalah tahap migrasi struktur, **belum integrasi AI aktif**. Tiga Netlify Functions masih mengembalikan HTTP 501 sebagai penanda yang jelas. Backend Tornado/U2NETP lama tidak disertakan dalam deployment. Tombol preset Auto lama juga masih membutuhkan adapter cloud tersendiri.

## Lokal
Gunakan Node.js 22 dan Netlify CLI:
```bash
npm install
npm install -g netlify-cli
netlify dev
```
Pemeriksaan sintaks:
```bash
npm run check
```

## Secrets untuk tahap integrasi
Atur melalui Netlify Environment Variables, bukan JavaScript frontend:
- `MODEL_API_KEY`
- `WITHOUTBG_API_KEY`

## Tahapan selanjutnya
1. Integrasi SAM untuk pemilihan objek.
2. Sambungkan hasil mask ke withoutBG.
3. Integrasi Smart Brush Keep/Remove.
4. Uji hasil pada foto asli dan perangkat Android.

## Tahap integrasi SAM + withoutBG
- Mode **Pilih Objek AI**: ketuk titik pada objek; titik tambahan memperjelas area objek.
- Tombol **Titik Objek / Titik Tolak** mengubah label prompt positif/negatif.
- Endpoint `/api/sam-select` mengirim gambar dan titik ke SAM 3.1, lalu mengembalikan mask PNG transparan.
- Endpoint `/api/remove-background` mengirim foto dan mask sebagai `keep_mask` ke withoutBG.
- Mode **Coret Panduan** masih ditampilkan sebagai jalur kompatibilitas UI, tetapi endpoint guided-select lama belum dimigrasikan dan belum aktif di Netlify.
- Smart Brush Keep/Remove terpisah belum diimplementasikan pada tahap ini.

Pasang dependency:
```bash
npm install
```
Atur dua secret di Netlify:
- `MODEL_API_KEY`
- `WITHOUTBG_API_KEY`

Penting: fungsi cloud ini belum dapat diuji end-to-end tanpa API key aktif. Selain itu, pastikan kuota, harga, dan ketentuan pemrosesan foto kedua provider diperiksa sebelum penggunaan produksi.

### Catatan kompatibilitas
- `POST /api/sam-select` adalah endpoint SAM aktif secara kode.
- `POST /api/remove-background` adalah adapter withoutBG aktif secara kode.
- `POST /api/guided-select` sengaja memberi HTTP 501 karena algoritma Python/Tornado lama belum dipindahkan; gunakan mode SAM untuk tahap ini.
- `refine-background` tetap kerangka untuk tahap Smart Brush terpisah.
# RockyPOS-Studio-Photo
