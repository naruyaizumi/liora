<a id="top"></a>

# Piagam Proyek dan Standar Rekayasa

<div align="center">

[![EN](.github/assets/badge-lang-en.svg)](PROJECT.md)
[![ID](.github/assets/badge-lang-id.svg)](PROJECT.id.md)

</div>

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

## Tujuan

Dokumen ini mencatat identitas Liora, harapan rekayasa, dan batasan pengambilan keputusan. Dokumen ini adalah piagam proyek, bukan kebijakan tata kelola publik, komitmen rilis, atau pengganti instruksi tugas spesifik di [AGENTS.md](AGENTS.md) dan alur kerja kontributor di [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Identitas dan arah

Liora adalah framework automasi WhatsApp open-source berbasis plugin yang ditulis dengan JavaScript ES modules. Liora menggunakan Node.js dan Baileys, mengorganisasikan perintah di bawah `src/plugins/`, serta menyimpan autentikasi dan data pesan di basis data SQLite terpisah.

Proyek ini mengutamakan perangkat lunak yang dapat dipahami dan dioperasikan oleh satu maintainer: perilaku yang andal, batas modul yang jelas, penggunaan sumber daya yang terbatas, default yang sadar keamanan, dan perubahan bertahap. Liora bukan produk resmi WhatsApp dan tidak menggunakan API resmi WhatsApp Business Platform.

Pemilik proyek, Naruya Izumi, mengarahkan proyek ini. Kontributor dan AI agent melakukan pekerjaan yang ditugaskan melalui perubahan yang dapat ditinjau; partisipasi tidak memberikan mereka wewenang keputusan rilis, produksi, atau keamanan.

## Harapan arsitektur

- Pertahankan entry point dan tanggung jawab `src/main.js`, `src/handler.js`, serta modul di bawah `src/lib/core/`.
- Jaga socket, pesan, pemuatan plugin, dan store tetap terpisah. Jangan menggabungkannya menjadi satu lapisan framework tanpa kebutuhan yang terbukti.
- Muat plugin secara rekursif dari `src/plugins/` menggunakan kontrak ESM yang sudah ada. Pertahankan perilaku cleanup dan reload agar listener dan timer tidak menumpuk.
- Jaga basis data autentikasi Baileys tetap terpisah dari message store. File runtime berada di bawah `src/database/` dan tidak boleh di-commit.
- Hormati alias import di `package.json`: `#core/*` dipetakan ke `src/lib/core/*`, dan `#lib/*` dipetakan ke `src/lib/*`.
- Jaga `src` tetap independen dari tests dan tooling. Ikuti batas dependency-cruiser yang sudah ada.
- Pilih perubahan terkecil yang menyelesaikan masalah yang terbukti. Jangan menambahkan abstraksi, fitur, atau dependensi hanya agar codebase terlihat lebih besar.

## Pemeliharaan dan kualitas kode

- Gunakan ES modules, `async`/`await`, indentasi empat spasi, tanda kutip ganda, dan semicolon, mengikuti file di sekitarnya.
- Pertahankan header file yang sudah ada dan gunakan nama yang jelas serta spesifik. Modul core umumnya menggunakan nama lowercase yang ringkas; file plugin menggunakan `<kategori>-<nama>.js`.
- Baca modul dan pemanggilnya sebelum mengubahnya. Jaga satu perubahan logis per branch.
- Await atau return asynchronous replies dan sends. Tangani error saat konteks atau recovery memungkinkan; jangan menyembunyikan kegagalan dengan catch kosong atau menyesatkan.
- Jaga dokumentasi publik, tests, dan implementasi tetap sinkron saat perilaku atau antarmuka berubah.

## Pengembangan yang sadar keamanan

- Perlakukan pemeriksaan identitas owner dan admin sebagai kode keamanan kritis. Gunakan identitas sender yang disediakan server dan pemetaan LID/phone, bukan teks pesan atau display name sebagai bukti identitas.
- Jangan pernah mengekspos, commit, menyalin, atau menghapus `.env`, basis data autentikasi, file sesi, atau data pengguna. Laporkan dugaan eksposur segera.
- Validasi input eksternal dan gunakan operasi store dengan parameter. Jangan meneruskan input tidak tepercaya ke shell; gunakan array argumen saat proses harus dijalankan.
- Gunakan `safeFetch` untuk URL outbound yang tidak tepercaya dan pertahankan proteksi timeout, redirect, address, dan size.
- Ingat bahwa plugin tidak diisolasi dalam sandbox. Fitur evaluasi, shell, file, dan panggilan milik owner dapat berdampak pada host dan memerlukan tinjauan manusia eksplisit.
- Layanan unggahan dan pengunduhan eksternal adalah batasan kepercayaan. Jangan menyebutnya privat, terenkripsi, atau dijamin menyimpan data selama periode tertentu tanpa bukti.

## Disiplin performa dan sumber daya

- Batasi memori, queue, unduhan, file sementara, dan pekerjaan latar belakang. Stream media besar ke disk daripada melakukan buffering.
- Gunakan helper workspace dan job yang sudah ada untuk pekerjaan media, termasuk `runJob`, `withWorkspace`, dan `saveTo` jika sesuai.
- Ingat bahwa `node:sqlite` bersifat synchronous. Batch penulisan terkait dalam transaksi dan hindari query tanpa batas.
- Muat modul berat opsional saat dibutuhkan dan bersihkan timer, listener, proses, serta direktori sementara.
- Ukur sebelum mengoptimalkan. Laporkan command, environment, dan hasil; jangan membuat benchmark.

## Manajemen dependensi dan runtime

- Gunakan rentang Node.js di `package.json` serta versi pnpm dan lockfile yang tercatat di sana. Instalasi manual dan CI menggunakan `pnpm install --frozen-lockfile`.
- Proyek ini hanya menggunakan ESM. Verifikasi API Baileys dan pustaka lain terhadap paket serta type declaration yang terpasang sebelum menggunakannya.
- FFmpeg diperlukan untuk konversi media. Dependensi native mungkin memerlukan platform build tools; dokumentasikan persyaratan tersebut daripada mengasumsikan setiap host dapat menginstalnya.
- Menambah, menghapus, atau meng-upgrade dependensi memerlukan persetujuan manusia. Jangan mengubah versi atau lockfile sebagai bagian dari tugas yang tidak terkait.
- Pemasang dapat memilih package manager lain, tetapi lockfile pnpm yang di-commit tetap menjadi referensi pengembangan dan CI yang dapat direproduksi.

## Pengujian dan validasi

- Jalankan pemeriksaan yang sesuai dengan perubahan: `pnpm check`, `pnpm lint`, dan `pnpm test` adalah baseline; gunakan pemeriksaan konfigurasi lain saat area yang terpengaruh membutuhkannya.
- `pnpm check` adalah pemeriksaan sintaks, bukan pengganti behavioral tests. Gunakan Vitest unit, integration, dan regression tests sesuai kebutuhan.
- Gunakan direktori sementara dan basis data dengan interaksi WhatsApp yang di-stub. Label hasil sebagai simulasi atau live; jangan pernah menyajikan simulasi sebagai pengujian akun langsung.
- Tambahkan regression test untuk bug yang diperbaiki saat perilaku dapat diuji dengan aman. Untuk permissions, tutup kasus yang diizinkan dan ditolak.
- Jangan mengklaim kesiapan produksi, kompatibilitas WhatsApp langsung, keamanan, atau performa tanpa bukti pendukung.

## Kompatibilitas dan keandalan

- Pertahankan backward compatibility jika memungkinkan dan dokumentasikan breaking changes, langkah migrasi, serta dampak rollback.
- Jaga socket dan event listener tetap stabil across reconnects dan plugin reloads. Shutdown harus menguras pekerjaan dan membersihkan sumber daya.
- Pertahankan pemisahan dan permissions basis data autentikasi dan message store. Jangan melakukan migrasi atau operasi basis data destruktif tanpa persetujuan.
- Matriks Node.js 22, 24, dan 26 di CI mendeskripsikan validasi yang dikonfigurasi, bukan jaminan untuk setiap runtime atau platform.
- Versi paket saat ini adalah release candidate. Suffix rilis dan perilaku workflow harus dibaca dari konfigurasi aktual, bukan diasumsikan.

## Prinsip rilis dan pemeliharaan

- Jaga `main` tetap dapat ditinjau dan di-deploy. Persetujuan manusia diperlukan untuk merge, push ke `main`, tag, rilis, perubahan versi, dan deployment.
- Pertahankan entri changelog historis. Tambahkan perubahan yang terlihat oleh pengguna tanpa menulis ulang catatan lama agar sesuai dengan perilaku saat ini.
- Automasi rilis menjalankan verifikasi yang dikonfigurasi repositori dan membuat artefak rilis sesuai workflow. Automasi tidak menghapus tanggung jawab maintainer untuk meninjau hasil.
- Jangan membuat jendela dukungan, komitmen backport, janji kompatibilitas, atau jaminan pemeliharaan.

## Kepemilikan manusia dan pengembangan berbantuan AI

Manusia memiliki arsitektur, dependensi, rilis, operasi produksi, perubahan yang sensitif terhadap keamanan, dan penerimaan risiko. AI agent dapat menyelidiki, mengusulkan, mengimplementasikan perubahan yang ditugaskan, menjalankan pemeriksaan terisolasi, serta menyiapkan dokumentasi atau pull request dalam otorisasi tugas.

Agent harus meminta persetujuan sebelum tindakan dengan dampak irreversibel atau terlihat publik, termasuk pesan atau panggilan akun langsung, operasi kredensial atau basis data, perubahan dependensi, perubahan layanan produksi, dan postingan eksternal. Agent harus berhenti dan eskalasi saat persyaratan bertentangan atau bukti tidak mencukupi.

Instruksi spesifik agent dan referensi modular berada di [AGENTS.md](AGENTS.md) dan [`docs/agents/`](docs/agents/). Alur kerja kontributor publik terpisah di [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Kepemilikan dokumentasi

- `README.md` dan `docs/` berisi dokumentasi proyek dan teknis publik.
- `.github/` berisi file komunitas yang dikenali GitHub dan konfigurasi automasi repositori.
- `docs/agents/` berisi referensi operasional khusus agent; dokumen tersebut bukan kebijakan tata kelola publik.
- `CHANGELOG.md` dan `docs/changes/` adalah catatan historis, bukan referensi implementasi saat ini.

Perubahan dokumentasi harus menggambarkan perilaku yang dapat diverifikasi, mempertahankan sejarah yang berguna, dan menghindari duplikasi piagam, panduan kontributor, atau referensi agent.

<p align="center">
  <a href="#top"><img src=".github/assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="PROJECT.md"><img src=".github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="PROJECT.id.md"><img src=".github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src=".github/assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
