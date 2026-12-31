<a id="top"></a>

# Kebijakan Keamanan

<div align="center">

[![EN](assets/badge-lang-en.svg)](SECURITY.md)
[![ID](assets/badge-lang-id.svg)](SECURITY.id.md)

</div>

<img src="assets/readme-signal.svg" alt="" width="100%">

## Cakupan dan versi yang didukung

Periksa [`package.json`](../package.json) untuk versi paket saat ini. Repositori ini tidak menerbitkan matriks versi yang didukung atau jaminan backport. Jangan mengasumsikan rilis yang lebih lama menerima security fixes; tinjau catatan rilis dan perbaikan untuk versi yang Anda operasikan.

Workflow rilis saat ini dapat menandai suffix versi seperti `-rc.2` sebagai prereleases. Sebuah rilis atau hasil CI bukan, dengan sendirinya, jaminan kesiapan produksi atau keamanan.

## Melaporkan kerentanan

Jangan melaporkan security vulnerabilities melalui public GitHub issues atau pull requests.

Email [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com?subject=Security%20Vulnerability%20Report) dengan:

- Versi Liora dan commit yang terpengaruh, jika diketahui.
- Versi Node.js dan sistem operasi.
- Komponen yang terpengaruh dan deskripsi masalah yang jelas.
- Langkah reproduksi serta perilaku yang diharapkan versus aktual.
- Potensi dampak dan preconditions apa pun.
- Proof of concept hanya saat dapat dibagikan dengan aman.

Hapus passwords, pairing codes, session data, private messages, tokens, dan secrets lainnya dari laporan. Gunakan controlled test account dan jangan menguji sistem yang bukan milik Anda atau yang tidak memiliki izin untuk diuji.

Repositori tidak menjamin acknowledgment, patch, atau disclosure timeline yang tetap. Koordinasikan disclosure secara pribadi dengan maintainer dan ikuti instruksinya.

## Area yang sensitif terhadap keamanan

| Area | Mengapa penting |
| --- | --- |
| `src/lib/owner.js` dan permission checks | Owner dapat memanggil command dengan akses host yang substantial. |
| `owner-eval`, `owner-exec`, dan `owner-file` | Fitur ini dapat mengeksekusi kode, menjalankan shell commands, atau mengakses file. |
| `src/lib/fetch.js` | Penanganan outbound URL mencakup SSRF protections; callers harus mempertahankannya. |
| `src/database/session.db` dan `src/database/store.db` | Authentication dan message data bersifat sensitif dan tidak boleh di-commit atau diekspos. |
| Plugin loader dan plugins | Plugin berjalan dengan hak istimewa proses bot dan tidak di-sandbox. |
| Downloader dan uploader helpers | Layanan pihak ketiga dapat menerima konten dan memiliki ketersediaan serta retensi yang independen. |
| Fitur panggilan eksperimental | Penanganan dan recording panggilan memerlukan tinjauan akun dan consent yang hati-hati. |

Perubahan pada authorization, owner identity matching, evaluasi/shell/file access, penanganan panggilan, credential storage, atau database migrations memerlukan tinjauan manusia eksplisit.

## Checklist keamanan operasional

Sebelum deployment:

- [ ] Gunakan versi Node.js yang kompatibel dan committed lockfile.
- [ ] Tinjau `.env` dan ganti example credentials atau pairing codes.
- [ ] Batasi `OWNERS` kepada orang tepercaya.
- [ ] Tinjau setiap plugin yang terpasang dan nonaktifkan fitur yang tidak diperlukan.
- [ ] Jalankan Liora sebagai dedicated non-root user saat platform mengizinkan.
- [ ] Lindungi `.env`, `src/database/`, backups, dan logs dengan permissions yang sesuai.
- [ ] Pastikan hanya satu instance Liora yang menggunakan authentication atau store database tertentu.
- [ ] Tinjau CI security jobs repositori dan security advisories yang tersedia.

Setelah deployment:

- [ ] Verifikasi pairing dan owner-only access pada controlled account.
- [ ] Tinjau logs tanpa mengekspos private message content atau credentials.
- [ ] Uji backups dan restore procedures tanpa melemahkan permissions.
- [ ] Periksa kembali third-party upload/download behavior dan external data exposure.

## Keterbatasan yang diketahui

- Liora menggunakan pustaka klien WhatsApp tidak resmi, bukan official WhatsApp Business Platform API. Account restriction tetap mungkin terjadi.
- Plugin tidak diisolasi dari host. Owner commands dapat memiliki full process privileges.
- `node:sqlite` databases adalah file lokal; repositori tidak mengklaim encryption at rest atau backup retention policy tertentu.
- Provider upload dan downloader eksternal memiliki kebijakan privasi, ketersediaan, dan retensi masing-masing.
- `safeFetch` mengurangi risiko SSRF tertentu tetapi tidak membuat setiap third-party response atau destination dapat dipercaya.
- Pengujian otomatis menggunakan simulated WhatsApp interactions; pengujian tersebut tidak membuktikan live-account compatibility.

## Referensi

- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [GitHub Security Advisories](https://docs.github.com/en/code-security/security-advisories)
- [Baileys repository](https://github.com/WhiskeySockets/Baileys)

## Kontak

Laporan keamanan: [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com).

Jangan buka issue publik untuk vulnerability. Sertakan hanya informasi yang aman dibagikan dan ikuti coordinated-disclosure instructions maintainer.

<p align="center">
  <a href="#top"><img src="assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="SECURITY.md"><img src="assets/badge-lang-en.svg" alt="English"></a>
  <a href="SECURITY.id.md"><img src="assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
