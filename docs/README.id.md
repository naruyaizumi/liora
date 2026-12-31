<a id="top"></a>

# Dokumentasi

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](README.md)
[![ID](../.github/assets/badge-lang-id.svg)](README.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

Indeks ini menjelaskan dokumentasi yang dimiliki Liora dan cara menemukannya. Implementasi dan konfigurasi saat ini adalah sumber kebenaran; dokumen historis tidak mengesampingkannya.

## Dokumentasi proyek publik

- [README.md](../README.md) — gambaran proyek, mulai cepat, kemampuan, batasan, dan navigasi.
- [PROJECT.md](../PROJECT.md) — piagam proyek, standar rekayasa, serta batas keputusan manusia/AI.
- [CHANGELOG.md](../CHANGELOG.md) — catatan perubahan historis. Pertahankan entri lama saat memperbarui dokumentasi saat ini.

## Panduan teknis

| Panduan | Tujuan |
| --- | --- |
| [INSTALLATION.md](INSTALLATION.md) | Prasyarat, instalasi manual dan otomatis, konfigurasi environment, operasi service, dan pemecahan masalah. |
| [PLUGINS.md](PLUGINS.md) | Kontrak plugin, permissions, lifecycle, contoh, subcommand, dan pengelolaan file khusus pemilik. |
| [API.md](API.md) | Modul utilitas internal dan antarmuka aktualnya. Ini bukan HTTP API publik atau SDK yang stabil. |

Panduan tersebut berada di `docs/` karena merupakan referensi teknis, bukan file komunitas GitHub.

## Referensi agent

AI agent memulai dari [AGENTS.md](../AGENTS.md). Referensi modular dikelompokkan sebagai berikut:

- [Identitas](agents/identity/overview.md) — identitas dan prinsip kerja proyek.
- [Rekayasa](agents/engineering/architecture.md) — arsitektur, stack, standar, keamanan, pengujian, dan workflow.
- [Tata kelola](agents/governance/ownership.md) — kepemilikan dan navigasi.

Referensi agent adalah instruksi operasional, bukan kebijakan tata kelola publik.

## Perubahan historis

- [Snapshot perubahan: custom Baileys build dan daftar pencarian YouTube](changes/2026-12-28-ed21945.md)

File di `changes/` adalah snapshot historis. File tersebut mungkin menggambarkan dependensi atau perilaku yang tidak lagi sesuai dengan tree saat ini; gunakan untuk sejarah, bukan sebagai panduan teknis saat ini.

## File komunitas

File komunitas yang dikenali GitHub tetap berada di `.github/`:

- [Contributing](../.github/CONTRIBUTING.md)
- [Security](../.github/SECURITY.md)
- [Code of Conduct](../.github/CODE_OF_CONDUCT.md)
- [Code owners](../.github/CODEOWNERS)
- [Pull request template](../.github/PULL_REQUEST_TEMPLATE.md)
- [Issue templates](../.github/ISSUE_TEMPLATE/)

## Kepemilikan sekilas

| Lokasi | Audiens dan kepemilikan |
| --- | --- |
| Root `README.md`, `PROJECT.md`, dan `docs/` | Dokumentasi proyek dan teknis publik. |
| `.github/` | File komunitas GitHub dan konfigurasi workflow. |
| `docs/agents/` | Referensi operasional khusus agent. |
| `CHANGELOG.md` dan `docs/changes/` | Catatan historis; jangan menulis ulang untuk menyesuaikan tree saat ini. |

Saat perilaku berubah, perbarui panduan yang relevan dalam perubahan yang sama. Saat file dipindahkan, perbarui setiap referensi dan jalankan pemeriksaan tautan dokumentasi yang dijelaskan di [CONTRIBUTING.md](../.github/CONTRIBUTING.md#documentation).

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="README.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="README.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
