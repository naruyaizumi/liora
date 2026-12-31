<a id="top"></a>

<p align="center">
  <img src=".github/assets/logo.png" alt="Logo Liora" width="88">
</p>

<h1 align="center">Liora</h1>

<p align="center"><strong>Automasi WhatsApp berbasis plugin, dirancang sebagai ekosistem Node.js yang dapat diperluas.</strong></p>

<div align="center">

[![EN](https://img.shields.io/badge/EN-English-555555)](README.en.md)
[![ID](https://img.shields.io/badge/ID-Bahasa%20Indonesia-555555)](README.id.md)

</div>

<img src=".github/assets/readme-hero.svg" alt="Alur pesan Liora yang animasi dari WhatsApp melalui plugin dan SQLite" width="100%">

<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI&color=555555&logo=githubactions&logoColor=white)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/scorecard.yml?label=OpenSSF%20Scorecard&color=555555&logo=githubactions&logoColor=white)](https://github.com/naruyaizumi/liora/actions/workflows/scorecard.yml)
[![Versi](https://img.shields.io/github/v/release/naruyaizumi/liora?include_prereleases&label=Versi&color=555555&logo=semanticrelease&logoColor=white)](https://github.com/naruyaizumi/liora/releases)
[![Lisensi](https://img.shields.io/github/license/naruyaizumi/liora?label=Lisensi&color=555555)](LICENSE)

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.24.0%20%3C27-555555?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-12.31.0-555555?logo=pnpm&logoColor=white)](https://pnpm.io)
[![Baileys](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys?label=Baileys&color=555555&logo=whatsapp&logoColor=white)](https://github.com/WhiskeySockets/Baileys)
[![ESM](https://img.shields.io/badge/module-ESM-555555?logo=javascript&logoColor=F7DF1E)](package.json)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-555555?logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-media%20pipeline-555555?logo=ffmpeg&logoColor=white)](https://ffmpeg.org)
[![Vitest](https://img.shields.io/badge/tests-Vitest-555555?logo=vitest&logoColor=white)](https://vitest.dev)

</div>

<div align="center">

[![Mulai cepat](https://img.shields.io/badge/Mulai%20cepat-555555?logo=gnubash&logoColor=white)](#quick-start)
[![Konfigurasi](https://img.shields.io/badge/Konfigurasi-555555)](#configuration)
[![Arsitektur](https://img.shields.io/badge/Arsitektur-555555)](#architecture)
[![Dependensi](https://img.shields.io/badge/Dependensi-555555?logo=nodedotjs&logoColor=white)](#dependencies)
[![Aktivitas](https://img.shields.io/badge/Aktivitas-555555?logo=github&logoColor=white)](#activity)
[![Keamanan](https://img.shields.io/badge/Keamanan-555555)](#security)
[![Kontribusi](https://img.shields.io/badge/Kontribusi-555555?logo=github&logoColor=white)](#contributing)

</div>

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

## Gambaran umum

Liora terhubung ke WhatsApp melalui Baileys, merutekan pesan dan peristiwa ke plugin, serta menyimpan autentikasi dan data pesan di basis data SQLite terpisah. Perintah diorganisasikan berdasarkan kategori di bawah `src/plugins/`.

Paket saat ini adalah `12.0.0-rc.2`, kandidat rilis. Lihat [CHANGELOG.md](CHANGELOG.md) untuk catatan rilis historis dan [PROJECT.md](PROJECT.md) untuk arah rekayasa proyek.

Liora bukan produk resmi WhatsApp atau Meta. Liora menggunakan pustaka klien tidak resmi, bukan API resmi WhatsApp Business Platform, sehingga risiko pembatasan akun tetap ada.

## Kemampuan dan batasan

Repositori menyertakan plugin untuk:

<table>
  <tr>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-commands.svg" alt="Perintah dan menu" width="72" height="72"></a><br>
      <sub>Perintah dan menu</sub>
    </td>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-media.svg" alt="Media dan pengunduh" width="72" height="72"></a><br>
      <sub>Media dan pengunduh</sub>
    </td>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-groups.svg" alt="Grup dan komunitas" width="72" height="72"></a><br>
      <sub>Grup dan komunitas</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-owner.svg" alt="Alat pemilik" width="72" height="72"></a><br>
      <sub>Alat pemilik</sub>
    </td>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-calls.svg" alt="Panggilan eksperimental" width="72" height="72"></a><br>
      <sub>Panggilan eksperimental</sub>
    </td>
    <td align="center">
      <a href=".github/SECURITY.md"><img src=".github/assets/icon-security.svg" alt="Keamanan dan keselamatan" width="72" height="72"></a><br>
      <sub>Keamanan dan keselamatan</sub>
    </td>
  </tr>
</table>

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
| Node.js | `>=22.24.0 <27`, sesuai `package.json` |
| pnpm | `12.31.0`, sesuai `packageManager` di `package.json` |
| Git | Diperlukan untuk meng-clone atau memperbarui repositori |
| FFmpeg | Diperlukan untuk fitur konversi media |
| Alat build native | Mungkin diperlukan oleh dependensi dengan binary native |
| Akun WhatsApp | Diperlukan untuk penggunaan langsung; gunakan akun yang Anda kontrol |

CI mendefinisikan matriks Node.js 22, 24, dan 26 di Ubuntu. Matriks tersebut merupakan bukti pemeriksaan yang dikonfigurasi, bukan jaminan kompatibilitas untuk setiap rilis Node.js atau sistem operasi. Lihat [INSTALLATION.md](docs/INSTALLATION.md#requirements) untuk catatan platform dan dependensi.

<a id="quick-start"></a>

## Mulai cepat

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
pnpm install --frozen-lockfile
cp .env.example .env
```

Edit `.env` sebelum memulai. Setidaknya, tinjau `OWNERS`, `PAIRING_NUMBER`, dan `PAIRING_CODE`; ganti contoh pairing code dengan nilai Anda sendiri.

```bash
node --env-file=.env src/main.js
```

`pnpm start` menjalankan `node src/main.js`; perintah tersebut **tidak** memuat `.env` secara otomatis. Gunakan `node --env-file=.env src/main.js`, ekspor variabel di environment Anda, atau konfigurasi service manager untuk memuat file.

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
    H --> P[Plugin di src/plugins]
    M[Startup dan lifecycle] --> B
    M --> A[(Status autentikasi SQLite)]
    M --> D[(Penyimpanan pesan SQLite)]
```

- `src/main.js` menginisialisasi konfigurasi, status autentikasi SQLite, penyimpanan pesan, socket, plugin, dan penanganan shutdown.
- `src/handler.js` mem-parse perintah, memeriksa izin, dan memanggil plugin.
- `src/lib/core/` berisi modul socket, pesan, pemuatan plugin, dan store.
- `src/lib/` berisi helper media, unduhan, fetch, unggahan, owner, subcommand, dan panggilan.
- `src/database/` dibuat saat runtime untuk `session.db` dan `store.db`; direktori tersebut bukan source code yang di-track.

Lihat [API.md](docs/API.md) untuk antarmuka utilitas internal dan [referensi arsitektur agent](docs/agents/engineering/architecture.md) untuk detail implementasi.

## Pemasang otomatis

Repositori menyertakan [`install.sh`](install.sh) dan modul di [`scripts/shell/`](scripts/shell/). Tinjau sebelum menjalankan pemasang. Pemasang dapat menginstal paket sistem, meng-clone dan memeriksa revisi, memasang dependensi, menulis `.env`, serta membuat service dan CLI `bot`; beberapa langkah mungkin memerlukan hak istimewa yang ditinggikan.

```bash
bash install.sh --help
bash install.sh --pm pnpm
```

Pemasang mendukung beberapa opsi package manager dan backend service. `pnpm-lock.yaml` yang di-commit adalah lockfile dependensi kanonik untuk instalasi manual dan CI. Lihat [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) untuk opsi dan tanggung jawab operasional.

<a id="dependencies"></a>

## Teknologi dan dependensi

Badge di bawah membaca versi dari `package.json` repositori; tidak diperlukan API key.

**WhatsApp, panggilan, dan runtime inti**

[![baileys](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys?label=baileys&color=555555&logo=whatsapp&logoColor=white)](package.json)
[![baileys-voip](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys-voip?label=baileys-voip&color=555555&logo=whatsapp&logoColor=white)](package.json)
[![node-datachannel](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/node-datachannel?label=node-datachannel&color=555555)](package.json)

**Media dan konten**

[![audio-decode](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/audio-decode?label=audio-decode&color=555555)](package.json)
[![file-type](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/file-type?label=file-type&color=555555)](package.json)
[![link-preview-js](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/link-preview-js?label=link-preview-js&color=555555)](package.json)
[![node-webpmux](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/node-webpmux?label=node-webpmux&color=555555)](package.json)
[![qrcode](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/qrcode?label=qrcode&color=555555)](package.json)
[![sharp](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/sharp?label=sharp&color=555555)](package.json)

**Pengembangan dan kualitas**

[![dependency-cruiser](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/dependency-cruiser?label=dependency-cruiser&color=555555)](package.json)
[![eslint](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/eslint?label=eslint&color=555555&logo=eslint&logoColor=white)](package.json)
[![globals](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/globals?label=globals&color=555555)](package.json)
[![gpt-tokenizer](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/gpt-tokenizer?label=gpt-tokenizer&color=555555)](package.json)
[![knip](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/knip?label=knip&color=555555)](package.json)
[![prettier](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/prettier?label=prettier&color=555555&logo=prettier&logoColor=white)](package.json)
[![vitest](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/vitest?label=vitest&color=555555&logo=vitest&logoColor=white)](package.json)

## Pengembangan

```bash
pnpm check
pnpm lint
pnpm test
```

Pengujian diorganisasikan di bawah `tests/unit`, `tests/integration`, dan `tests/regression`. Lihat [CONTRIBUTING.md](.github/CONTRIBUTING.md) untuk alur kontribusi dan pemeriksaan yang sesuai untuk perubahan Anda.

## Kompatibilitas

| Komponen | Bukti saat ini |
| --- | --- |
| Node.js | `>=22.24.0 <27` di `package.json`; matriks CI mencakup 22, 24, dan 26 |
| Sistem modul | ESM (`"type": "module"`) |
| Package manager | pnpm 12.31.0 dengan `pnpm-lock.yaml` |
| Baileys | `^7.3.1` di `package.json`; verifikasi versi terpasang di lockfile |
| Penyimpanan | `node:sqlite`; basis data autentikasi dan penyimpanan pesan terpisah |
| Versi paket | `12.0.0-rc.2` (kandidat rilis) |

Perilaku dapat berubah antar versi. Tinjau catatan rilis dan uji konfigurasi Anda sebelum melakukan upgrade.

<a id="contributors"></a>

## Kontributor

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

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
    <img src="https://img.shields.io/badge/Semua%20kontributor-GitHub-555555?logo=github&logoColor=white" alt="Lihat semua kontributor">
  </a>
</p>

<a id="activity"></a>

## Aktivitas proyek

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/issues">
    <img src=".github/assets/icon-chat.svg" alt="Masalah GitHub dan komunitas" width="64" height="64">
  </a>
</p>

<div align="center">

[![Bintang](https://img.shields.io/github/stars/naruyaizumi/liora?label=Bintang&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/stargazers)
[![Fork](https://img.shields.io/github/forks/naruyaizumi/liora?label=Fork&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/network/members)
[![Pemantau](https://img.shields.io/github/watchers/naruyaizumi/liora?label=Pemantau&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/watchers)
[![Issue](https://img.shields.io/github/issues/naruyaizumi/liora?label=Issue&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/issues)
[![PR](https://img.shields.io/github/issues-pr/naruyaizumi/liora?label=PR&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/pulls)
[![Kontributor](https://img.shields.io/github/contributors/naruyaizumi/liora?label=Kontributor&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/graphs/contributors)

</div>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src=".github/assets/readme-star-history.svg" alt="Bagan riwayat bintang GitHub untuk naruyaizumi/liora" width="100%">
  </a>
</p>

<p align="center"><sub>Snapshot statis yang dibuat 2026-12-31 dari data stargazers GitHub.</sub></p>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src="https://img.shields.io/badge/Bagan%20interaktif-Star%20History-555555?logo=github&logoColor=white" alt="Buka bagan interaktif">
  </a>
</p>

<a id="security"></a>

## Keamanan dan tanggung jawab operator

- Jangan pernah melakukan commit `.env`, `src/database/`, basis data autentikasi, file sesi, atau rahasia lainnya.
- Siapa pun dengan data autentikasi Anda mungkin dapat mengakses sesi WhatsApp yang tertaut. Jika bocor, hapus perangkat tertaut di WhatsApp lalu tautkan ulang.
- Perintah pemilik memberikan kendali signifikan atas host. Batasi `OWNERS` kepada orang yang Anda percaya.
- Tinjau setiap plugin sebelum memasangnya. Plugin tidak terisolasi dari proses bot.
- Layanan unduhan dan unggahan eksternal dapat menerima konten Anda dan mungkin menyimpannya sesuai kebijakan mereka.
- Laporkan kerentanan secara pribadi ke [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Jangan buka issue publik. Lihat [SECURITY.md](.github/SECURITY.md).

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
| Startup gagal setelah update | Periksa versi Node.js, pasang ulang dengan `pnpm install --frozen-lockfile`, dan tinjau catatan rilis. |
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
  <a href="#top"><img src="https://img.shields.io/badge/Kembali%20ke%20atas-555555?logo=github&amp;logoColor=white" alt="Kembali ke atas"></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/EN-English-555555" alt="English"></a>
  <a href="README.id.md"><img src="https://img.shields.io/badge/ID-Bahasa%20Indonesia-555555" alt="Bahasa Indonesia"></a>
</p>

<img src=".github/assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
