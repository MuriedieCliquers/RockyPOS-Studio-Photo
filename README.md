# 📸 RockyPOS Studio Foto

Aplikasi edit foto berbasis web yang ringan dan responsif, dirancang khusus untuk perangkat mobile. Dilengkapi dengan teknologi **AI Background Remover** (berbasis MediaPipe) yang mampu memisahkan objek utama dari latar belakang secara otomatis dengan presisi tinggi.

🚀 **Live Demo:** [https://muriediecliquers.github.io/RockyPOS-Studio-Photo/](https://muriediecliquers.github.io/RockyPOS-Studio-Photo/)

---

## ✨ Fitur Utama

- **🤖 Auto Remove Background (MagicTouch + Hair Refinement)**: Menghapus latar belakang foto secara otomatis menggunakan model AI MediaPipe Interactive Segmenter, dipadukan dengan pendeteksi rambut (Hair Segmenter) untuk hasil potongan yang lebih rapi.
- **✂️ Smart Brush Selection**: Koreksi manual hasil AI menggunakan kuas *Keep* (pertahankan) dan *Remove* (hapus).
- **🎛️ Penyesuaian Manual**: Slider untuk mengatur Kecerahan (Brightness), Kontras, dan Saturasi.
- **✨ Menu Auto (Instant Edit)**: Preset filter instan seperti Beauty Natural, Mode Mata Nyata, dan Koreksi Lampu.
- **🔄 Kontrol Dasar**: Fitur Putar (Rotate), Cermin (Mirror), dan perbandingan foto Asli (Compare).
- **💾 Ekspor PNG Transparan**: Simpan hasil foto dengan latar belakang transparan (format PNG).
- **📱 Desain Mobile-First**: UI/UX menggunakan tema gelap (Dark Mode) dan efek *Glassmorphism* yang modern.

---

## 🛠️ Teknologi yang Digunakan

- **HTML5 & Vanilla JavaScript** (ES6+)
- **CSS3** (Custom Properties, Flexbox, Glassmorphism)
- **MediaPipe Tasks Vision** (Interactive Segmenter & Image Segmenter)
- **Canvas API** (Manipulasi gambar & masker)
- **GitHub Pages** (Hosting & Deployment)

---

## 🚀 Cara Menggunakan (Lokal)

Jika ingin menjalankan proyek ini di komputer atau HP Anda (via Termux):

1. **Clone repositori ini:**
   ```bash
   git clone https://github.com/MuriedieCliquers/RockyPOS-Studio-Photo.git
   cd RockyPOS-Studio-Photo

🚀 **Live Demo (GitHub Pages):** [https://muriediecliquers.github.io/RockyPOS-Studio-Photo/](https://muriediecliquers.github.io/RockyPOS-Studio-Photo/)
🌐 **Live Demo (Netlify):** [https://rocky-patrick.netlify.app](https://rocky-patrick.netlify.app)



---

## 📱 Panduan Build ke APK (Untuk Developer)

Aplikasi ini adalah *web app* murni yang bisa dibungkus menjadi APK Android menggunakan **Capacitor**. Ikuti langkah berikut:

### Persyaratan
- **Node.js** (v20+)
- **Android Studio** (dengan Android SDK)

### Langkah-langkah

1. **Clone repositori ini:**
   ```bash
   git clone https://github.com/MuriedieCliquers/RockyPOS-Studio-Photo.git
   cd RockyPOS-Studio-Photo

npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android

npx cap init "RockyPOS Studio" "com.rockypos.studio" --web-dir="."

npx cap add android

npx cap sync

npx cap open android
