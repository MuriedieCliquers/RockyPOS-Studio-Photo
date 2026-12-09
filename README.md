cd ~/RockyPOS_Edit_Photo

cat > README.md <<'EOF'
<div align="center"> 
  <a href="https://git.io/typing-svg"> 
    <img src="https://readme-typing-svg.demolab.com?font=Poppins&weight=700&size=40&pause=1000&color=22D3EE&center=true&vCenter=true&width=600&lines=RockyPOS+Studio;AI+Photo+Editor;Hapus+Background+Otomatis" alt="Typing SVG" />
  </a> 
</div> 

<div align="center">
  <img src="https://img.shields.io/badge/Version-1.0.0-facc15?style=for-the-badge" alt="Version"/>
  <img src="https://img.shields.io/badge/Status-Active-22c55e?style=for-the-badge" alt="Status"/>
  <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License"/>
</div>

<div align="center">
  <img src="https://img.shields.io/github/followers/MuriedieCliquers?style=for-the-badge&label=Followers&color=22d3ee" alt="Followers"/>
  <img src="https://img.shields.io/github/stars/MuriedieCliquers/RockyPOS-Studio-Photo?style=for-the-badge&label=Stars&color=facc15" alt="Stars"/>
  <img src="https://img.shields.io/github/forks/MuriedieCliquers/RockyPOS-Studio-Photo?style=for-the-badge&label=Forks&color=10b981" alt="Forks"/>
</div>

---

## 🚀 Live Demo

Aplikasi ini sudah *live* dan siap digunakan langsung dari browser HP Anda (tanpa install):

<div align="center">
  <a href="https://muriediecliquers.github.io/RockyPOS-Studio-Photo/" target="_blank">
    <img src="https://img.shields.io/badge/🌐_Buka_RockyPOS_Studio-22d3ee?style=for-the-badge&logo=github" alt="GitHub Pages"/>
  </a>
  <a href="https://rocky-patrick.netlify.app" target="_blank">
    <img src="https://img.shields.io/badge/🌐_Mirror_Netlify-10b981?style=for-the-badge&logo=netlify" alt="Netlify"/>
  </a>
</div>

---

## ✨ Fitur Utama

| Fitur | Deskripsi |
| :--- | :--- |
| 🤖 **Auto Remove Background** | Hapus latar belakang foto secara instan dengan AI (MediaPipe MagicTouch). |
| ✂️ **Smart Brush Selection** | Koreksi manual menggunakan kuas *Keep* & *Remove*. |
| ✏️ **Coret Panduan** | Cukup coret objek, AI akan mencari outline-nya secara otomatis. |
| 🎨 **Quick FX** | Efek instan: Bingkai Polaroid, Cyberpunk, Cinema, dan Bokeh. |
| 🎛️ **Penyesuaian Manual** | Atur Kecerahan, Kontras, dan Saturasi warna dengan slider. |
| 💾 **Ekspor PNG Transparan** | Simpan hasil foto dengan latar belakang transparan. |
| 📱 **Mobile-First Design** | Tampilan modern dengan *Dark Mode* & *Glassmorphism*. |

---

## 🛠️ Teknologi yang Digunakan

<div align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5"/>
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3"/>
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript"/>
  <img src="https://img.shields.io/badge/MediaPipe-00A67E?style=for-the-badge&logo=google&logoColor=white" alt="MediaPipe"/>
</div>



## 🚀 Cara Menggunakan (Lokal)

Jika ingin menjalankan proyek ini di komputer atau HP Anda (via Termux):

1. **Clone repositori ini:**
   ```bash
   git clone https://github.com/MuriedieCliquers/RockyPOS-Studio-Photo.git
   cd RockyPOS-Studio-Photo
```

2. Jalankan Local Server:
   Karena aplikasi menggunakan ES Modules dan AI, Anda harus menjalankannya di server lokal (bukan file://).
   ```bash
   # Menggunakan Python
   python -m http.server 8080
   # Atau menggunakan Node.js
   npx serve . -l 8080
   ```
3. Buka di Browser:
   Akses http://localhost:8080 di browser Anda.

---

📱 Panduan Build ke APK (Untuk Developer)

Ingin menjalankan RockyPOS Studio sebagai aplikasi Android (APK)? Ikuti panduan berikut menggunakan Capacitor:

Persyaratan

· Node.js (v20+)
· Android Studio (dengan Android SDK)

Langkah-langkah

1. Clone repositori:
   ```bash
   git clone https://github.com/MuriedieCliquers/RockyPOS-Studio-Photo.git
   cd RockyPOS-Studio-Photo
   ```
2. Install dependencies Capacitor:
   ```bash
   npm init -y
   npm install @capacitor/core @capacitor/cli @capacitor/android
   ```
3. Inisialisasi Capacitor:
   ```bash
   npx cap init "RockyPOS Studio" "com.rockypos.studio" --web-dir="."
   ```
4. Tambahkan platform Android & Sinkronisasi:
   ```bash
   npx cap add android
   npx cap sync
   ```
5. Buka di Android Studio:
   ```bash
   npx cap open android
   ```
6. Build APK:
   Di Android Studio, pilih menu Build > Build Bundle(s) / APK(s) > Build APK(s). File APK akan tersedia di android/app/build/outputs/apk/debug/app-debug.apk.

---

🤝 Kontribusi & Dukungan

Kami sangat terbuka untuk kontribusi! Jika Anda menemukan bug atau ingin menambahkan fitur baru, silakan buat Issue atau Pull Request.

<div align="center">
  <a href="https://github.com/MuriedieCliquers">
    <img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub"/>
  </a>
  <a href="mailto:emailkamu@gmail.com">
    <img src="https://img.shields.io/badge/Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Email"/>
  </a>
</div>

---

📄 Lisensi

Proyek ini dilisensikan di bawah MIT License. Anda bebas menggunakan, memodifikasi, dan mendistribusikannya.

---

<div align="center">
  <b>Dibuat dengan ❤️ oleh <a href="https://github.com/MuriedieCliquers">MuriedieCliquers</a></b><br>
  <i>© 2026 RockyPOS Studio. All Rights Reserved.</i>
</div>
