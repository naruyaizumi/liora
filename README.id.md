<a id="top"></a>

<p align="center">
  <img src=".github/assets/logo.png" alt="Logo Liora" width="88">
</p>

<h1 align="center">Liora</h1>

<p align="center"><strong>Automasi WhatsApp berbasis plugin, dirancang sebagai ekosistem Bun yang dapat diperluas.</strong></p>

<div align="center">

[![EN](https://flagcdn.com/w40/gb.png)](README.en.md)
[![ID](https://flagcdn.com/w40/id.png)](README.id.md)

</div>


<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/scorecard.yml?label=OpenSSF%20Scorecard)](https://github.com/naruyaizumi/liora/actions/workflows/scorecard.yml)
[![Versi](https://img.shields.io/github/v/release/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/releases)
[![Lisensi](https://img.shields.io/github/license/naruyaizumi/liora)](LICENSE)

[![Bun](https://img.shields.io/badge/Bun-1.5.0-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Baileys](https://img.shields.io/badge/Baileys-7.3.1-4A90D9)](https://github.com/WhiskeySockets/Baileys)
[![ESM](https://img.shields.io/badge/ESM-only-2E7D32)](package.json)
[![SQLite](https://img.shields.io/badge/SQLite-bun:sqlite-003B57)](https://bun.com/docs/runtime/sqlite)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-007808?logo=ffmpeg)](https://ffmpeg.org)
[![bun:test](https://img.shields.io/badge/tests-bun:test-000000?logo=bun&logoColor=white)](https://bun.com/docs/cli/test)

</div>

<p align="center">
  <a href="#quick-start">Mulai cepat</a> ·
  <a href="#configuration">Konfigurasi</a> ·
  <a href="#architecture">Arsitektur</a> ·
  <a href="#dependencies">Dependensi</a> ·
  <a href="#activity">Aktivitas</a> ·
  <a href="#security">Keamanan</a> ·
  <a href="#contributing">Kontribusi</a>
</p>


## Gambaran umum

Liora terhubung ke WhatsApp melalui Baileys, merutekan pesan dan peristiwa ke plugin, serta menyimpan autentikasi dan data pesan di basis data SQLite terpisah. Perintah diorganisasikan berdasarkan kategori di bawah `apps/bot/src/plugins/`.

Paket saat ini adalah `12.0.0-rc.2`, kandidat rilis. Lihat [CHANGELOG.md](CHANGELOG.md) untuk catatan rilis historis dan [PROJECT.md](PROJECT.md) untuk arah rekayasa proyek.

Liora bukan produk resmi WhatsApp atau Meta. Liora menggunakan pustaka klien tidak resmi, bukan API resmi WhatsApp Business Platform, sehingga risiko pembatasan akun tetap ada.

## Kemampuan dan batasan

Repositori menyertakan plugin untuk:

- [Perintah dan menu](docs/PLUGINS.md)
- [Media dan pengunduh](docs/PLUGINS.md)
- [Grup dan komunitas](docs/PLUGINS.md)
- [Alat pemilik](docs/PLUGINS.md)
- [Panggilan eksperimental](docs/PLUGINS.md)
- [Keamanan dan keselamatan](.github/SECURITY.md)

<details>
<summary><strong>Detail kemampuan</strong></summary>

- Informasi dan menu perintah.
- Pengunduh pihak ketiga yang didukung dan konversi media.
- Stiker dan alat media lainnya.
- Administratif grup dan komunitas.
- Alat file, evaluasi, shell, chat, story, dan panggilan khusus pemilik.
- Engine panggilan suara/video eksperimental, nonaktif secara default.

</details>

Batasan penting:

- Plugin berjalan dengan hak istimewa proses bot. Plugin tidak diisolasi dalam sandbox.
- Perintah evaluasi, shell, dan file milik pemilik dapat mengakses atau mengubah data pada host.
- Fitur pengunduhan dan unggahan bergantung pada layanan pihak ketiga serta ketersediaan, format respons, dan kebijakan retensi mereka.
- Pengujian otomatis menggunakan interaksi WhatsApp simulasi dan basis data sementara. Pengujian tersebut tidak membuktikan kompatibilitas akun langsung atau kesiapan produksi.
- Anda bertanggung jawab meninjau plugin, melindungi kredensial dan basis data, mengonfigurasi layanan, serta memverifikasi deployment Anda.

## Persyaratan

| Komponen | Persyaratan |
| --- | --- |
| Bun | `>=1.5.0`, sesuai `engines` dan `packageManager` di [`package.json`](package.json) |
| Git | Diperlukan untuk meng-clone atau memperbarui repositori |
| FFmpeg | Diperlukan untuk fitur konversi media |
| Alat build native | Mungkin diperlukan oleh dependensi dengan binary native |
| Akun WhatsApp | Diperlukan untuk penggunaan langsung; gunakan akun yang Anda kontrol |

CI menjalankan job Bun 1.5.0 di Ubuntu. Job tersebut merupakan bukti pemeriksaan yang dikonfigurasi, bukan jaminan kompatibilitas untuk setiap rilis Bun atau sistem operasi. Lihat [INSTALLATION.md](docs/INSTALLATION.md#requirements) untuk catatan platform dan dependensi.

<a id="quick-start"></a>

## Mulai cepat

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
bun install --frozen-lockfile
cp .env.example .env
```

Edit `.env` sebelum memulai. Setidaknya, tinjau `OWNERS`, `PAIRING_NUMBER`, dan `PAIRING_CODE`; ganti contoh pairing code dengan nilai Anda sendiri.

```bash
bun apps/bot/src/main.ts
```

Jalankan dari root repositori — Bun memuat `.env` dari working directory secara otomatis. Alternatifnya, ekspor variabel di environment Anda atau konfigurasi service manager untuk memuat file.

Pada koneksi pertama, Liora menampilkan QR code atau pairing code tergantung sesi dan konfigurasi browser. Buka WhatsApp, buka **Linked devices** (Perangkat tertaut), dan ikuti metode penautan yang ditampilkan. Sesi yang sudah ada akan digunakan kembali; jangan hapus basis data autentikasi kecuali Anda memang ingin menautkan ulang.

<a id="configuration"></a>

## Konfigurasi

Liora membaca variabel lingkungan; Liora tidak otomatis membuka `.env`. Template lengkap dan komentar tersedia di [`.env.example`](.env.example), dengan detail deployment di [INSTALLATION.md](docs/INSTALLATION.md#configuration).

<details>
<summary><strong>Referensi variabel lingkungan</strong></summary>

| Variabel | Perilaku sebenarnya |
| --- | --- |
| `OWNERS` | Array JSON, nilai dipisahkan koma, atau satu nilai. Nomor telepon sebaiknya menyertakan kode negara; JID WhatsApp juga dinormalisasi. Kosong menonaktifkan perintah pemilik. |
| `PAIRING_NUMBER` | Nomor telepon dalam format internasional tanpa `+` atau spasi, digunakan untuk pairing jika berlaku. |
| `PAIRING_CODE` | Tepat 8 huruf atau digit. Nilai kosong atau tidak valid menyebabkan kode acak dibuat. |
| `SELF` | `true` membatasi penggunaan perintah kepada pemilik; `false` mengizinkan pengguna lain sementara pemeriksaan pemilik/admin tetap diberlakukan. |
| `LOG_LEVEL` | Level log aplikasi: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, atau `silent`. |
| `LOG_PRETTY` | `true` untuk log yang mudah dibaca; `false` untuk format JSON. |
| `BAILEYS_LOG_LEVEL` | Level log pustaka Baileys; default `silent`. |
| `CALLS_ENABLED` | `true` memuat engine panggilan eksperimental saat startup. Default `false`. |
| `CALL_INCOMING` | `ignore`, `reject`, `owner`, atau `accept`; penanganan panggilan bersifat eksperimental. |

`LOG_COLORIZE`, `LOG_TIME_FORMAT`, dan `LOG_IGNORE` terdapat di file contoh tetapi tidak dibaca oleh implementasi saat ini. Variabel tersebut tidak berpengaruh.

</details>

## Penggunaan

Mulai Liora seperti di atas, tautkan perangkat, lalu kirim perintah menggunakan prefix default `.`, `!`, atau `/`:

```text
.menu
.help
.ping
```

Perintah yang tersedia bergantung pada plugin dan konfigurasi yang terpasang. Lihat [PLUGINS.md](docs/PLUGINS.md) untuk kontrak plugin, contoh, izin, perilaku reload, dan pengelolaan file khusus pemilik.

<a id="architecture"></a>

## Arsitektur

```mermaid
flowchart LR
    WA[WhatsApp] <--> B[Baileys socket]
    B --> H[Penangan pesan]
    H --> P[Plugin di apps/bot/src/plugins]
    M[Startup dan lifecycle] --> B
    M --> A[(Status autentikasi SQLite)]
    M --> D[(Penyimpanan pesan SQLite)]
```

- `apps/bot/src/main.ts` menginisialisasi konfigurasi, status autentikasi SQLite, penyimpanan pesan, socket, plugin, dan penanganan shutdown.
- `apps/bot/src/handler.ts` mem-parse perintah, memeriksa izin, dan memanggil plugin.
- `apps/bot/src/lib/core/` berisi modul socket, pesan, pemuatan plugin, dan store.
- `apps/bot/src/lib/` berisi helper media, unduhan, fetch, unggahan, owner, subcommand, dan panggilan.
- `apps/bot/src/database/` dibuat saat runtime untuk `session.db` dan `store.db`; direktori tersebut bukan source code yang di-track.

Lihat [API.md](docs/API.md) untuk antarmuka utilitas internal dan [referensi arsitektur agent](docs/agents/engineering/architecture.md) untuk detail implementasi.

## Pemasang otomatis

Repositori menyertakan [`install.sh`](install.sh) dan modul di [`apps/bot/scripts/shell/`](apps/bot/scripts/shell/). Tinjau sebelum menjalankan pemasang. Pemasang dapat menginstal paket sistem, meng-clone dan memeriksa revisi, memasang dependensi, menulis `.env`, serta membuat service dan CLI `bot`; beberapa langkah mungkin memerlukan hak istimewa yang ditinggikan.

```bash
bash install.sh --help
bash install.sh --pm bun
```

Pemasang mendukung beberapa opsi package manager dan backend service. `bun.lock` yang di-commit adalah lockfile dependensi kanonik untuk instalasi manual dan CI. Lihat [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) untuk opsi dan tanggung jawab operasional.

<a id="dependencies"></a>

## Teknologi dan dependensi

Versi badge dibaca dari registry npm; tidak diperlukan API key.

**WhatsApp, panggilan, dan runtime inti**

[![baileys](https://img.shields.io/npm/v/baileys)](package.json)
[![baileys-voip](https://img.shields.io/npm/v/baileys-voip)](package.json)
[![node-datachannel](https://img.shields.io/npm/v/node-datachannel)](package.json)

**Media dan konten**

[![audio-decode](https://img.shields.io/npm/v/audio-decode)](package.json)
[![file-type](https://img.shields.io/npm/v/file-type)](package.json)
[![link-preview-js](https://img.shields.io/npm/v/link-preview-js)](package.json)
[![node-webpmux](https://img.shields.io/npm/v/node-webpmux)](package.json)
[![qrcode](https://img.shields.io/npm/v/qrcode)](package.json)
[![sharp](https://img.shields.io/npm/v/sharp)](package.json)

**Pengembangan dan kualitas**

[![dependency-cruiser](https://img.shields.io/npm/v/dependency-cruiser)](package.json)
[![eslint](https://img.shields.io/npm/v/eslint)](package.json)
[![globals](https://img.shields.io/npm/v/globals)](package.json)
[![gpt-tokenizer](https://img.shields.io/npm/v/gpt-tokenizer)](package.json)
[![knip](https://img.shields.io/npm/v/knip)](package.json)
[![prettier](https://img.shields.io/npm/v/prettier)](package.json)

## Pengembangan

```bash
bun run check
bun run lint
bun run test
```

Pengujian diorganisasikan di bawah `tests/unit`, `tests/integration`, dan `tests/regression`. Lihat [CONTRIBUTING.md](.github/CONTRIBUTING.md) untuk alur kontribusi dan pemeriksaan yang sesuai untuk perubahan Anda.

## Kompatibilitas

| Komponen | Bukti saat ini |
| --- | --- |
| Bun | `>=1.5.0` di `package.json`; CI berjalan di Bun 1.5.0 |
| Sistem modul | ESM (`"type": "module"`) |
| Package manager | bun 1.5.0 dengan `bun.lock` |
| Baileys | `^7.3.1` di `package.json`; verifikasi versi terpasang di lockfile |
| Penyimpanan | `bun:sqlite`; basis data autentikasi dan penyimpanan pesan terpisah |
| Versi paket | `12.0.0-rc.2` (kandidat rilis) |

Perilaku dapat berubah antar versi. Tinjau catatan rilis dan uji konfigurasi Anda sebelum melakukan upgrade.

<a id="contributors"></a>

## Kontributor


<p align="center">
  <a href="https://github.com/naruyaizumi"><img src="https://github.com/naruyaizumi.png?size=96" alt="naruyaizumi" width="64" height="64"></a>
  <a href="https://github.com/liora-bot"><img src="https://github.com/liora-bot.png?size=96" alt="liora-bot" width="64" height="64"></a>
  <a href="https://github.com/shadow23734"><img src="https://github.com/shadow23734.png?size=96" alt="shadow23734" width="64" height="64"></a>
  <a href="https://github.com/dennyatahu"><img src="https://github.com/dennyatahu.png?size=96" alt="dennyatahu" width="64" height="64"></a>
  <a href="https://github.com/mistral-vibe"><img src="https://github.com/mistral-vibe.png?size=96" alt="mistral-vibe" width="64" height="64"></a>
  <a href="https://github.com/Terror-Machine"><img src="https://github.com/Terror-Machine.png?size=96" alt="Terror-Machine" width="64" height="64"></a>
  <a href="https://github.com/hdiiofficial"><img src="https://github.com/hdiiofficial.png?size=96" alt="hdiiofficial" width="64" height="64"></a>
</p>

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=naruyaizumi/liora" alt="Lihat semua kontributor">
  </a>
</p>

<a id="activity"></a>

## Aktivitas proyek

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/issues">Masalah GitHub dan komunitas</a>
</p>

<div align="center">

[![Bintang](https://img.shields.io/github/stars/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/stargazers)
[![Fork](https://img.shields.io/github/forks/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/network/members)
[![Pemantau](https://img.shields.io/github/watchers/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/watchers)
[![Issue](https://img.shields.io/github/issues/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/issues)
[![PR](https://img.shields.io/github/issues-pr/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/pulls)
[![Kontributor](https://img.shields.io/github/contributors/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/graphs/contributors)

</div>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src="https://api.star-history.com/svg?repos=naruyaizumi/liora&type=Date" alt="Bagan riwayat bintang GitHub untuk naruyaizumi/liora" width="100%">
  </a>
</p>

<a id="security"></a>

## Keamanan dan tanggung jawab operator

- Jangan pernah melakukan commit `.env`, `apps/bot/src/database/`, basis data autentikasi, file sesi, atau rahasia lainnya.
- Siapa pun dengan data autentikasi Anda mungkin dapat mengakses sesi WhatsApp yang tertaut. Jika bocor, hapus perangkat tertaut di WhatsApp lalu tautkan ulang.
- Perintah pemilik memberikan kendali signifikan atas host. Batasi `OWNERS` kepada orang yang Anda percaya.
- Tinjau setiap plugin sebelum memasangnya. Plugin tidak terisolasi dari proses bot.
- Layanan unduhan dan unggahan eksternal dapat menerima konten Anda dan mungkin menyimpannya sesuai kebijakan mereka.
- Laporkan kerentanan secara pribadi ke [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com). Jangan buka issue publik. Lihat [SECURITY.md](.github/SECURITY.md).

<a id="troubleshooting"></a>

## Pemecahan masalah

<details>
<summary><strong>Masalah umum dan pemeriksaan</strong></summary>

| Masalah | Yang perlu diperiksa |
| --- | --- |
| Perubahan konfigurasi tidak berpengaruh | Pastikan proses memuat `.env` atau menerima variabel dari service/environment. |
| Tidak ada pairing code yang muncul | Periksa sesi yang sudah ada dan metode browser/pairing yang dikonfigurasi; tinjau log startup. |
| Pairing gagal | Pastikan format nomor telepon dan minta kode baru melalui metode penautan yang ditampilkan. |
| Perintah media gagal | Pastikan `ffmpeg -version` berfungsi untuk pengguna yang menjalankan Liora. |
| Startup gagal setelah update | Periksa versi Bun, pasang ulang dengan `bun install --frozen-lockfile`, dan tinjau catatan rilis. |
| Basis data terkunci | Hentikan instance Liora duplikat yang menggunakan basis data yang sama; jangan hapus file SQLite saat berjalan. |
| Diperlukan output diagnostik lebih banyak | Atur `LOG_LEVEL=debug` atau `BAILEYS_LOG_LEVEL=debug`, lalu hapus data pribadi sebelum membagikan log. |

</details>

<a id="contributing"></a>

## Kontribusi dan dokumen proyek

Baca [CONTRIBUTING.md](.github/CONTRIBUTING.md) dan [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) sebelum berkontribusi. [Indeks dokumentasi](docs/README.md) menjelaskan kepemilikan dan navigasi.

Untuk pengembangan berbantuan AI, mulailah dengan [AGENTS.md](AGENTS.md); piagam rekayasa publik adalah [PROJECT.md](PROJECT.md).

## Lisensi

Perangkat lunak ini menggunakan [Apache License 2.0](LICENSE). Pertahankan pemberitahuan hak cipta dan lisensi yang berlaku saat mendistribusikan ulang.

## Penafian

Liora adalah proyek independen. Liora tidak berafiliasi dengan, didukung oleh, atau disponsori oleh WhatsApp atau Meta, dan tidak menggunakan API resmi WhatsApp Business Platform. WhatsApp dan merek terkait milik pemilik masing-masing.

Penggunaan klien dan automasi tidak resmi dapat melanggar ketentuan WhatsApp dan dapat menyebabkan pembatasan atau larangan akun. Anda bertanggung jawab atas penggunaan perangkat lunak ini, termasuk kepatuhan terhadap [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) dan hukum yang berlaku. Jangan gunakan untuk spam, pelecehan, pengawasan, atau pengiriman massal yang tidak diminta.

Perangkat lunak disediakan "apa adanya", tanpa jaminan, sebagaimana dijelaskan dalam lisensi.

<p align="center">
  <a href="#top">Kembali ke atas</a>
  <a href="README.en.md"><img src="https://flagcdn.com/w40/gb.png" alt="English"></a>
  <a href="README.id.md"><img src="https://flagcdn.com/w40/id.png" alt="Bahasa Indonesia"></a>
</p>

