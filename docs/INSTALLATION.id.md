<a id="top"></a>

# Instalasi dan operasi

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](INSTALLATION.md)
[![ID](../.github/assets/badge-lang-id.svg)](INSTALLATION.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

Panduan ini menjelaskan jalur instalasi yang diimplementasikan oleh repositori saat ini. Panduan ini tidak menyatakan dukungan untuk platform atau deployment tools yang tidak dikonfigurasi di sini.

## Persyaratan

| Komponen | Persyaratan |
| --- | --- |
| Bun | `>=1.5.0`, dari `engines` dan `packageManager` di `package.json` |
| Git | Diperlukan untuk cloning dan pembaruan pemasang |
| FFmpeg | Diperlukan untuk fitur konversi media |
| Alat build native | Mungkin diperlukan oleh dependensi dengan binary native |
| Akun WhatsApp | Diperlukan untuk penggunaan langsung; gunakan akun yang Anda kontrol |

CI berjalan di Ubuntu dengan Bun 1.5.0. Sistem operasi dan rilis Bun lain tidak diverifikasi oleh job tersebut. Modul native dapat memerlukan Python, toolchain C/C++, atau paket platform spesifik; periksa output instalasi dependensi daripada mengasumsikan host sudah siap.

## Instalasi manual

### 1. Instal runtime dan package manager

Instal Bun 1.5.0 atau lebih baru yang memenuhi `engines.bun` dan field `packageManager` di `package.json`, menggunakan installer resmi, lalu verifikasi runtime yang aktif:

```bash
curl -fsSL https://bun.sh/install | bash
bun --version
```

Jika Anda menginstal bun secara langsung, gunakan versi yang tercatat di `package.json`, bukan rilis latest yang tidak terkait.

### 2. Clone dan instal dependensi

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
bun install --frozen-lockfile
```

`bun.lock` adalah lockfile dependensi yang di-commit. Jangan menggantinya dengan lockfile npm atau Yarn sebagai bagian dari instalasi rutin.

### 3. Buat file environment

```bash
cp .env.example .env
```

Edit `.env` dan tinjau setidaknya:

- `OWNERS`: orang yang diizinkan menggunakan perintah owner.
- `PAIRING_NUMBER`: nomor WhatsApp yang ditautkan saat pairing dengan kode.
- `PAIRING_CODE`: ganti nilai contoh dengan kode 8 karakter Anda sendiri, atau biarkan kosong untuk membuat satu kode.
- `SELF`: pilih apakah hanya owner yang boleh menggunakan perintah.

Jaga `.env` tetap privat. File tersebut di-git-ignore dan mungkin berisi konfigurasi akun.

### 4. Mulai Liora

```bash
bun apps/bot/src/main.ts
```

Script `start` di `apps/bot/package.json` menjalankan `bun src/main.ts`. Bun memuat `.env` secara otomatis dari working directory, jadi jalankan perintah di atas dari root repositori untuk memuat `.env` root. Alternatifnya, ekspor variabel ke process environment atau konfigurasi service manager untuk memuat `.env`.

## Konfigurasi

Template berkomentar lengkap tersedia di [`.env.example`](../.env.example). Bun memuat `.env` dari working directory proses secara otomatis; service manager juga dapat menyediakan variabel. Restart proses setelah mengubah konfigurasi.

### Pemuatan environment

- Foreground: `bun apps/bot/src/main.ts` dari root repositori — Bun memuat `.env` root secara otomatis.
- systemd: gunakan `EnvironmentFile=/absolute/path/to/.env` di unit.
- Script run dan service unit yang dibuat pemasang memuat file `.env` instalasi.
- Panel atau container harus meneruskan variabel secara eksplisit, mount file, atau mengatur working directory agar Bun dapat memuat `.env`.

### Referensi variabel

Pengaturan boolean menggunakan lowercase `true` atau `false` saat diharapkan oleh implementasi.

| Variabel | Bawaan atau contoh | Perilaku |
| --- | --- | --- |
| `OWNERS` | Kosong | Array JSON, nilai dipisahkan koma, atau satu owner. Nomor telepon sebaiknya menyertakan kode negara; JID WhatsApp dinormalisasi. Kosong menonaktifkan perintah owner. |
| `PAIRING_NUMBER` | Kosong | Nomor telepon tanpa `+` atau spasi, digunakan untuk pairing berbasis kode jika berlaku. |
| `PAIRING_CODE` | Contoh: `CUMICUMI` | Tepat 8 huruf/digit. Nilai kosong atau tidak valid membuat kode acak. Ganti nilai contoh. |
| `SELF` | `false` | `true` membatasi perintah kepada owner; pembatasan owner/admin tetap berlaku dalam mode publik. |
| `WATERMARK` | `Liora` | Teks yang digunakan dalam metadata notice. |
| `AUTHOR` | `Naruya Izumi` | Nilai author yang disimpan dalam konfigurasi global. |
| `STICKPACK` | `Liora` | Nama sticker pack default. |
| `STICKAUTH` | `© Naruya Izumi` | Nama author sticker default. |
| `THUMBNAIL_URL` | Contoh URL HTTPS | URL thumbnail HTTPS yang digunakan oleh notices; nilai invalid atau non-HTTPS akan fallback. |
| `AUTO_READ` | `true` | Menandai pesan masuk sebagai sudah dibaca saat diaktifkan. |
| `AUTO_READ_STATUS` | `false` | Mengontrol penanganan status read; bekerja dengan konfigurasi filtering pesan. |
| `AUTO_TYPING` | `true` | Menampilkan indikator typing saat perintah berjalan. |
| `MARK_ONLINE` | `false` | Diteruskan ke Baileys socket sebagai `markOnlineOnConnect`. |
| `BROWSER` | `safari` | `safari`, `chrome`, `macos`, atau `windows`; memilih identitas browser Baileys. Identitas desktop mengarah ke QR linking saat tidak ada sesi. |
| `SYNC_FULL_HISTORY` | `false` | Meminta sinkronisasi riwayat lengkap saat diaktifkan. |
| `IGNORE_NEWSLETTERS` | `false` | Mengabaikan newsletter/channel JIDs dalam konfigurasi socket. |
| `GROUP_HISTORY_IMPORT` | `false` | Mengaktifkan impor riwayat grup otomatis dalam konfigurasi socket. |
| `STORE_RETENTION_DAYS` | `14` | Usia yang digunakan oleh pruning message store; store juga memiliki batas baris. |
| `CALLS_ENABLED` | `false` | Memuat engine panggilan eksperimental saat startup saat `true`. |
| `CALL_INCOMING` | `ignore` | `ignore`, `reject`, `owner`, atau `accept`; penanganan panggilan bersifat eksperimental. |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, atau `silent`. |
| `LOG_PRETTY` | `true` | `true` untuk log yang mudah dibaca; `false` untuk output JSON. |
| `BAILEYS_LOG_LEVEL` | `silent` | Level log pustaka Baileys. |
| `COUNTRY_CODE` | Kosong | Kode negara dua huruf yang diteruskan ke Baileys saat ada; jika tidak ada, default pustaka digunakan. |
| `CATBOX_USERHASH` | Kosong | Hash akun Catbox opsional untuk unggahan; kosong menggunakan perilaku unggahan anonim. |
| `LIORA_TMP` | Kosong | Root sementara untuk media workspaces; system temp directory digunakan saat kosong. Direktori harus ada dan dapat ditulis. |

`LOG_COLORIZE`, `LOG_TIME_FORMAT`, dan `LOG_IGNORE` muncul di file contoh tetapi tidak dibaca oleh implementasi saat ini. Variabel tersebut tidak berpengaruh.

## Instalasi otomatis

Tinjau [`install.sh`](../install.sh) dan modul di [`apps/bot/scripts/shell/`](../apps/bot/scripts/shell/) sebelum menjalankan pemasang. Pemasang dapat menginstal paket sistem, clone dan memeriksa revisi, memasang dependensi, menulis `.env`, serta membuat service dan CLI. Beberapa langkah dapat mengubah host dan mungkin memerlukan hak istimewa yang ditinggikan.

```bash
# Satu baris dari jarak jauh
curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/install.sh | bash
```

Atau clone repositori dan jalankan secara lokal:

```bash
bash install.sh --help
bash install.sh --pm bun
```

Opsi meliputi `--dir`, `--version`, `--pm`, `--node`, `--backend`, `--tz`, dan `--skip-deps`. Pemasang dapat memilih npm, Yarn, bun, atau Bun, tetapi referensi pengembangan dan CI yang dapat direproduksi repositori adalah bun dengan `bun.lock`. Gunakan `--pm bun` saat Anda ingin mewajibkan pilihan tersebut.

Pemasang mendukung systemd, systemd-user, launchd, dan native supervisor saat detection mengizinkan. Native supervisor tidak setara dengan sistem systemd atau launchd service yang terintegrasi dengan boot; verifikasi perilaku restart dan login untuk host Anda.

### `bot` CLI

Saat pemasang membuat CLI, command umum adalah:

| Command | Tujuan |
| --- | --- |
| `bot start`, `bot stop`, `bot restart` | Mengontrol service yang terpasang. |
| `bot status` | Menampilkan status service. |
| `bot log` atau `bot tail 100` | Mengikuti atau memeriksa log. |
| `bot run` | Menjalankan dalam foreground untuk pairing dan debugging. |
| `bot config` | Mengedit `.env` instalasi dengan editor yang tersedia. |
| `bot doctor` atau `bot health` | Memeriksa environment yang terdeteksi dan kesehatan instalasi. |
| `bot update [ref]` | Memperbarui ke rilis, branch, atau commit menggunakan jalur update pemasang. |
| `bot backup` / `bot restore` | Membuat atau memulihkan backup instalasi. |

CLI dibuat oleh pemasang; CLI bukan package script yang tersedia setelah setiap manual clone.

## Operasi service

Unit systemd minimal yang ditulis manual dapat digunakan sebagai titik awal, tetapi pemasang membuat unit yang lebih terkonfigurasi. Sesuaikan user, paths, dan Bun executable untuk host Anda:

```ini
[Unit]
Description=Liora WhatsApp Bot
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/liora
EnvironmentFile=/path/to/liora/.env
ExecStart=/usr/bin/node /path/to/liora/apps/bot/src/main.ts
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Kemudian reload systemd dan mulai unit:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now liora
sudo systemctl status liora
sudo journalctl -u liora -f
```

Jangan menjalankan proses Liora kedua terhadap basis data autentikasi atau store yang sama saat service berjalan.

Repositori tidak menyediakan konfigurasi Docker, PM2, atau Pterodactyl yang dipelihara. Jika Anda menggunakan salah satu sistem tersebut, Anda harus menyediakan dan memverifikasi konfigurasi sendiri; contoh tidak disediakan oleh repositori ini.

## Pairing dan penggunaan pertama

Saat tidak ada sesi terdaftar, `apps/bot/src/main.ts` memilih metode penautan:

- Dengan `PAIRING_NUMBER` dan identitas browser non-Desktop, permintaan pairing code dibuat.
- Jika tidak, QR code ditampilkan.

Buka WhatsApp di ponsel Anda, buka **Linked devices**, dan ikuti metode yang ditampilkan. Sesi yang sudah ada digunakan kembali. Jangan hapus `apps/bot/src/database/session.db` kecuali Anda memang ingin unlink dan pairing ulang.

Instalasi yang di-upgrade dari layout pra-monorepo mungkin masih menyimpan basis data di `src/database/`; bot otomatis kembali ke lokasi tersebut jika `apps/bot/src/database/` tidak ada. Cadangkan dan pindahkan file tersebut sesuai kenyamanan Anda.

Setelah penautan, coba `.menu` atau `.help` dan `.ping`. Ketersediaan command bergantung pada plugin dan konfigurasi yang terpasang.

## Pemecahan masalah

| Masalah | Yang perlu diperiksa |
| --- | --- |
| `node: command not found` | Instal versi Bun yang kompatibel dan pastikan executable-nya ada di `PATH`. |
| `bun: command not found` | Instal atau aktifkan bun 1.5.0, atau gunakan deteksi package manager pemasang. |
| Perubahan `.env` tidak berpengaruh | Gunakan `node --env-file=.env apps/bot/src/main.ts` atau konfigurasi service/environment untuk memuat file. |
| Tidak ada QR atau pairing code | Periksa sesi yang sudah ada, `PAIRING_NUMBER`, identitas browser, dan log startup. |
| Command media gagal | Jalankan `ffmpeg -version` sebagai user yang sama yang menjalankan Liora. |
| Instalasi modul native gagal | Instal platform build tools yang diperlukan dan coba `bun install --frozen-lockfile` lagi. |
| Basis data terkunci | Hentikan instance duplikat menggunakan basis data yang sama. Jangan hapus file WAL/SHM saat Liora berjalan. |
| Autentikasi gagal | Tinjau metode penautan dan log. Menghapus basis data autentikasi mengharuskan pairing ulang. |
| Diperlukan log lebih banyak | Atur `LOG_LEVEL=debug` atau `BAILEYS_LOG_LEVEL=debug`; redact data privat sebelum membagikan output. |

## Tanggung jawab operasional

Anda tetap bertanggung jawab melindungi `.env` dan `apps/bot/src/database/`, meninjau plugin, menjaga satu instance per basis data, membuat backup, menerapkan update, dan memverifikasi service setelah perubahan. Automasi dapat menginstal dan merestart komponen, tetapi tidak mengalihkan tanggung jawab tersebut ke proyek atau AI agent.

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="INSTALLATION.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="INSTALLATION.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
