# RockyPOS Studio Foto — Manual Guided Erase

## Konsep fitur Hapus Background

Mode lama berupa ketuk objek (Object Selected) diganti dengan **Manual Guided Erase**.
Pengguna menggambar satu atau beberapa garis pada area background yang ingin dihapus.
Garis tersebut dikirim sebagai petunjuk AI, bukan langsung dijadikan area transparan.

## Alur kerja

1. Muat foto melalui **Add Image**.
2. Buka menu **Hapus**.
3. Atur ukuran garis.
4. Tarik garis pada area background yang ingin dihapus. Garis boleh dibuat lebih dari satu kali;
   seluruh coretan dipertahankan sampai tombol **Hapus Garis** ditekan.
5. Backend menjalankan U2NETP untuk estimasi foreground, lalu memakai garis sebagai seed
   background pada GrabCut dan menghaluskan hasilnya dengan guided filter.
6. Pratinjau mask ditampilkan. Jika hasil belum tepat, tambahkan garis petunjuk pada area
   background yang masih tertinggal, atau tekan **Hapus Garis** untuk mengulang.
7. Tekan **Proses Petunjuk AI** untuk menerapkan mask dan menghasilkan PNG transparan.

## Pembagian modul

- `static/index.html`: struktur panel Hapus, slider ukuran garis, tombol aksi.
- `static/css/style.css`: interaksi canvas sentuh dan tampilan petunjuk.
- `static/js/script.js`: input pointer/touch, gambar jalur, pengiriman FormData,
  pratinjau mask, dan penerapan hasil.
- `app_tornado.py`: endpoint `/api/guided-select`, inferensi U2NETP, GrabCut,
  guided filtering, serta ekspor PNG transparan.
- `models/u2netp.onnx`: model foreground U2NETP.

## Catatan penggunaan

- Coret background, bukan rambut/wajah/tubuh yang ingin dipertahankan.
- Garis yang lebih tebal memberi seed background lebih lebar; mulai dari ukuran sedang.
- Jika garis menyentuh objek utama, AI dapat salah menganggap bagian tersebut sebagai background.
- Hasil segmentasi tetap bergantung pada kontras foto, pola background, dan kualitas model.
- Jika background yang ingin dihapus tidak terhubung secara visual atau objek sangat rumit,
  tambahkan beberapa garis petunjuk pada setiap area background yang tertinggal.

## Endpoint

- `POST /api/guided-select`: menerima `file` dan `guide`, mengembalikan mask PNG grayscale
  (putih = foreground dipertahankan, hitam = background dihapus).
- `POST /api/remove-object`: menerima `file` dan `mask`, mengembalikan PNG RGBA transparan.

## Pemeriksaan statis

File Python diperiksa dengan `py_compile` dan JavaScript diperiksa dengan `node --check`.
Pengujian visual end-to-end tetap perlu dilakukan pada perangkat dengan foto asli karena
ketepatan segmentasi bergantung pada isi gambar.
