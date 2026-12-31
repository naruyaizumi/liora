<a id="top"></a>

# Berkontribusi ke Liora

<div align="center">

[![EN](assets/badge-lang-en.svg)](CONTRIBUTING.md)
[![ID](assets/badge-lang-id.svg)](CONTRIBUTING.id.md)

</div>

<img src="assets/readme-signal.svg" alt="" width="100%">

Terima kasih telah berkontribusi ke Liora.

[PROJECT.md](../PROJECT.md) menjelaskan arah dan batasan keputusan proyek. [AGENTS.md](../AGENTS.md) adalah entry point authoritative untuk AI agents. Baca keduanya sebelum memulai.

## Kode Etik

Baca [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.id.md) sebelum berkontribusi. Laporkan conduct concerns ke [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Jangan gunakan public issues untuk private reports.

## Memulai

### Prasyarat

- Git.
- Node.js `>=22.24.0 <27`, sesuai `package.json`.
- pnpm `12.31.0`, sesuai `packageManager` di `package.json`.
- FFmpeg untuk media conversion dan related tests.
- Native build tools untuk dependencies dengan native binaries.
- JavaScript ES module dan WhatsApp/Baileys basics.

CI menggunakan Node.js 22, 24, dan 26 test matrix di Ubuntu. Versi Node.js dan operating system lain tidak diverifikasi oleh matriks tersebut.

### Fork dan clone

1. Fork repositori ke GitHub Anda.
2. Clone fork Anda dan tambahkan upstream remote:

    ```bash
    git clone https://github.com/YOUR-USERNAME/liora.git
    cd liora
    git remote add upstream https://github.com/naruyaizumi/liora.git
    ```

3. Buat task branch dari current upstream `main`:

    ```bash
    git fetch upstream
    git checkout -b your-task-branch upstream/main
    ```

AI agents yang bekerja di provided development environment harus mengikuti branch dan delivery instructions di [AGENTS.md](../AGENTS.md) daripada push langsung ke `main`.

## Setup pengembangan

### Instal dependensi

```bash
pnpm install --frozen-lockfile
```

`pnpm-lock.yaml` yang di-commit adalah canonical dependency lockfile. Jangan menambahkan npm atau Yarn lockfile atau mengubah dependency versions sebagai bagian dari perubahan yang tidak terkait.

### Konfigurasi dan jalankan

```bash
cp .env.example .env
```

Edit `.env` sebelum menjalankan. Setidaknya, tinjau `OWNERS`, `PAIRING_NUMBER`, dan `PAIRING_CODE`; ganti contoh pairing code dengan nilai Anda sendiri.

```bash
node --env-file=.env src/main.js
```

`pnpm start` menjalankan `node src/main.js`; perintah tersebut **tidak** memuat `.env` secara otomatis. Gunakan `node --env-file=.env src/main.js`, ekspor variabel di environment Anda, atau konfigurasi service manager untuk memuat file.

Pada koneksi pertama, Liora menampilkan QR code atau pairing code tergantung session dan browser configuration. Buka WhatsApp, buka **Linked devices**, dan ikuti metode penautan yang ditampilkan. Sesi yang sudah ada digunakan kembali; jangan hapus authentication database kecuali Anda memang ingin pairing ulang.

## Struktur proyek

```text
src/
├── main.js             # initialization and lifecycle
├── handler.js          # command parsing and permissions
├── config.js           # environment configuration and global helpers
├── lib/                # core, media, download, fetch, upload, owner, subcommand, and call helpers
└── plugins/            # recursively loaded command plugins
scripts/
├── ci/                 # syntax, formatting, and CI helpers
├── shell/              # automated installer modules
└── badge/              # token badge generation
tests/
├── unit/               # isolated unit tests
├── integration/        # integration tests with temporary databases
└── regression/         # regression tests
```

`src/database/` dibuat saat runtime untuk `session.db` dan `store.db`; direktori tersebut bukan tracked source code. Jangan commit `.env`, database, session files, logs, atau temporary files.

## Alur kontribusi

1. Periksa existing issues dan pilih satu logical change.
2. Baca affected source, tests, dan documentation sebelum mengedit.
3. Buat perubahan terkecil yang menyelesaikan masalah.
4. Tambahkan atau perbarui regression coverage saat perubahan dapat diuji dengan aman.
5. Perbarui dokumentasi dalam perubahan yang sama saat behavior atau interfaces berubah.
6. Jalankan relevant validation dan inspeksi complete diff.
7. Push task branch dan buka pull request dengan actual validation results.

Jangan revert atau reformat unrelated work. Stage files secara eksplisit daripada `git add .` saat generated artifacts hadir.

## Gaya kode dan formatting

Ikuti surrounding source style: ES modules, `async`/`await`, empat-spasi indentation, double quotes, dan semicolons. Pertahankan file headers yang sudah ada dan gunakan nama yang spesifik.

Gunakan repository's Prettier configuration untuk changed files:

```bash
pnpm exec prettier --write <changed-files>
pnpm exec prettier --check <changed-files>
```

Hindari menjalankan repository-wide formatter sebagai bagian dari focused change karena dapat mengubah unrelated files. CI memeriksa formatting untuk changed files menggunakan `scripts/ci/format.sh`.

## Panduan commit

Gunakan [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary` dengan concise imperative subject.

```text
<type>(<scope>): <subject>
```

Jenis umum meliputi `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, dan `chore`. Gunakan scope hanya saat berguna. Sertakan body atau footer untuk breaking changes, migration notes, atau issue references saat sesuai.

Sebelum commit, periksa `git status` dan staged diff. Pastikan tidak ada `.env`, database, session, log, coverage, atau temporary file yang di-stage.

## Proses pull request

1. Push task branch ke fork Anda.
2. Buka pull request terhadap `main` menggunakan [PULL_REQUEST_TEMPLATE.md](PULL_REQUEST_TEMPLATE.md).
3. Tautkan related issues dengan `Closes #<number>` saat perubahan tersebut menyelesaikan issue.
4. Cantumkan exact commands and results yang benar-benar dijalankan. Tandai unrun atau live checks secara eksplisit.
5. Tanggapi review feedback dengan focused commits dan perbarui dokumentasi saat diperlukan.

Maintainer meninjau dan merge perubahan. Jangan mengklaim maintainer review, live test, benchmark, atau production deployment terjadi kecuali benar-benar terjadi.

## Pengujian

Tests menggunakan Vitest dan diorganisasikan di bawah `tests/unit`, `tests/integration`, dan `tests/regression`. Jalankan pemeriksaan baseline:

```bash
pnpm check
pnpm lint
pnpm test
```

Pemeriksaan yang berguna meliputi:

```bash
pnpm test:unit
pnpm test:integration
pnpm test:regression
pnpm coverage
pnpm knip
pnpm deps:check
```

`pnpm check` memvalidasi JavaScript syntax saja. Gunakan direktori sementara dan databases dengan WhatsApp interactions yang di-stub. Jangan menguji file live `src/database/`. Pengujian live pada akun nyata memerlukan persetujuan maintainer dan harus menggunakan spare account.

Untuk perubahan media, jalankan relevant real FFmpeg test saat tersedia dan laporkan apakah benar-benar dijalankan. Untuk perubahan network atau upload, bedakan simulated tests dari tests terhadap third-party services.

## Dokumentasi

- Dokumentasi proyek publik berada di `README.md`, `PROJECT.md`, dan `docs/`.
- Panduan teknis berada di `docs/`.
- File komunitas yang dikenali GitHub tetap di `.github/`.
- Referensi operasional khusus agent tetap di `docs/agents/`.
- `CHANGELOG.md` dan `docs/changes/` adalah catatan historis; jangan menulis ulang entri lama untuk menyesuaikan current tree.
- Perbarui tautan yang terpengaruh saat files dipindahkan dan verifikasi commands, environment variables, dan code examples terhadap implementasi.

Jalankan pemeriksaan tautan dokumentasi yang dijelaskan di final validation report untuk perubahan Anda, dan gunakan Markdown formatting yang konsisten dengan dokumen di sekitarnya.

## Pertanyaan dan laporan keamanan

Gunakan [GitHub Issues](https://github.com/naruyaizumi/liora/issues) untuk permintaan fitur, bug, dan pertanyaan umum. Gunakan [template issue](../.github/ISSUE_TEMPLATE/) saat tersedia.

Laporkan vulnerabilities secara pribadi melalui [SECURITY.md](SECURITY.id.md). Jangan sertakan credentials, session data, atau private messages dalam issue.

## Lisensi

Kontribusi Anda dilisensikan di bawah [Apache License 2.0](../LICENSE). Anda mempertahankan hak cipta atas kontribusi Anda.

<p align="center">
  <a href="#top"><img src="assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="CONTRIBUTING.md"><img src="assets/badge-lang-en.svg" alt="English"></a>
  <a href="CONTRIBUTING.id.md"><img src="assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
