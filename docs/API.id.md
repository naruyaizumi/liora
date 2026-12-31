<a id="top"></a>

# Internal APIs dan utilitas

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](API.md)
[![ID](../.github/assets/badge-lang-id.svg)](API.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

Liora tidak mengekspos public HTTP API atau stable plugin SDK. Dokumen ini mencatat internal JavaScript interfaces yang ada di current source tree. Perlakukan modul tersebut sebagai implementation details: verifikasi signatures terhadap source dan installed dependencies sebelum mengubah atau memperluasnya.

Saat ini tidak ada namespace `#lib/api/*` di repositori. Import aliases dideklarasikan di `package.json`:

- `#core/*` dipetakan ke `apps/bot/src/lib/core/*`.
- `#lib/*` dipetakan ke `apps/bot/src/lib/*`.

## Helper network dan upload

### `apps/bot/src/lib/fetch.ts`

```javascript
import { isBlockedAddress, safeFetch } from "#lib/fetch.js";
```

| Export | Antarmuka |
| --- | --- |
| `isBlockedAddress(address)` | Mengembalikan apakah IP address berada di blocked private/loopback/link-local ranges. |
| `safeFetch(rawUrl, options)` | Mengunduh HTTP(S) URL dengan redirect, address, timeout, dan size checks. |

Opsi `safeFetch` adalah:

| Option | Bawaan | Perilaku |
| --- | --- | --- |
| `file` | tidak di-set | Menulis response ke path ini daripada mengembalikan buffer. |
| `maxBytes` | `25 * 1024 * 1024` | Maksimum ukuran response. |
| `timeoutMs` | `20_000` | Per-request timeout. |
| `deadlineMs` | `0` | Optional overall abort deadline; `0` menonaktifkannya. |
| `allowPrivate` | `false` | Mengizinkan private addresses saat secara eksplisit di-set `true`; gunakan dengan hati-hati. |

Helper hanya mengizinkan HTTP(S), menolak URL yang berisi credentials, mengikuti maksimum tiga redirects, dan memeriksa addresses lagi selama redirects dan connection setup. Hasil berisi `size`, `contentType`, `headers`, `url`, dan `fileName`, plus salah satu `buffer` atau `file`.

```javascript
const result = await safeFetch("https://example.com/file.bin", {
    maxBytes: 1024 * 1024,
    timeoutMs: 10_000,
});

if (result.buffer) {
    // result.buffer is a Buffer when no file option was supplied.
}
```

Jangan mengganti helper ini dengan unrestricted `fetch` saat menangani untrusted URLs.

### `apps/bot/src/lib/uploader.ts`

```javascript
import { providers, upload, uploader } from "#lib/uploader.js";
```

- `providers` adalah current provider table.
- `upload(input, id)` mengunggah dengan satu provider ID dan mengembalikan resulting URL string, atau melempar error.
- `uploader(input, preferred?)` mencoba preferred provider dan eligible fallbacks. Ia mengembalikan `{ success, url, provider, attempts }`.
- Input dapat berupa file path, `Buffer`, `Uint8Array`, atau `ArrayBuffer`.

Provider IDs saat ini adalah Catbox, Uguu, Qu.ax, Put.icu, Tmpfiles, Videy, GoFile, tfLink, Tempfile.online, Filebin, Tempfile.org, Biohost, dan Temp.sh. Beberapa provider hanya menerima images atau video. Layanan pihak ketiga tersebut memiliki ketersediaan, privasi, dan retensi yang independen.

```javascript
const result = await uploader(imageBuffer);
if (!result.success) {
    // Inspect result.attempts for provider errors.
}
```

`CATBOX_USERHASH` opsional menghubungkan Catbox uploads dengan sebuah akun. Jangan menyebut uploaded content sebagai privat atau permanently retained.

## Helper media dan workspace

### `apps/bot/src/lib/converter.ts`

| Export | Tujuan |
| --- | --- |
| `createLimiter(concurrency, maxPending)` | Membuat async task limiter dengan optional waiting-queue bound. |
| `withWorkspace(task)` | Membuat temporary workspace, meneruskan path-nya ke `task`, dan menghapusnya setelahnya. |
| `runJob(task)` | Menjalankan task melalui shared serialized job limiter dan workspace. |
| `saveTo(data, file, maxBytes)` | Menulis Buffer atau stream ke file dengan size limit; bawaan 100 MiB. |
| `sniff(file)` | Menggunakan `file-type` untuk memeriksa file. |
| `toOpus`, `toMp3`, `toMp4`, `toGif`, `toPtv` | Audio/video conversions berbasis FFmpeg. |
| `toWebp`, `imageToWebp`, `videoToWebp`, `addExif`, `sticker` | Sticker dan image metadata/conversion helpers. |

FFmpeg harus terinstal dan tersedia untuk proses. Fungsi konversi menggunakan temporary workspaces dan process limits; pemanggil tetap harus menangani errors dan menghindari input tanpa batas.

## Helper downloader

### `apps/bot/src/lib/downloader.ts`

`ext(text)` mengenali supported URL patterns dan mengembalikan `{ type, url }` atau `null`. Type keys saat ini adalah `tt`, `ig`, `pin`, `fb`, `tw`, `vd`, `th`, `mg`, `sc`, `sp`, `yt`, `sf`, dan `mf`.

Modul juga mengekspor platform helpers termasuk `tt`, `ig`, `pin`, `fb`, `tw`, `vd`, `mf`, `th`, `mg`, `sc`, `sp`, `yt`, dan `sf`, plus `api(endpoint)`.

`api(endpoint)` melakukan JSON `fetch` dengan 30-second timeout. Helper ini bukan `safeFetch` yang SSRF-safe. Helper platform bergantung pada third-party APIs dan response shapes; pemanggil harus memvalidasi hasil dan menangani kegagalan. Tidak ada jaminan ketersediaan atau kualitas unduhan yang tersirat.

## Helper identity dan subcommand

### `apps/bot/src/lib/owner.ts`

| Export | Tujuan |
| --- | --- |
| `ownerEntries(owners)` | Menormalisasi configured owner entries. |
| `resolveOwners(sock, owners)` | Menyelesaikan available LID mappings untuk configured phone-number owners. |
| `isOwner(sock, jids, owners)` | Memeriksa server-provided sender JIDs dan LID/phone mappings. |

Jangan pernah menganggap message text, contact names, atau quoted content sebagai bukti kepemilikan.

### `apps/bot/src/lib/subcommand.ts`

Modul ini menyediakan `subcommandPlugin`, `createRouter`, `permitted`, target parsing, dan group/member helpers. Lihat [PLUGINS.md](PLUGINS.md#subcommand-plugins) untuk plugin-facing contract dan permission values.

## Store dan lifecycle plugin

### `apps/bot/src/lib/core/store/database.ts`

```javascript
import { openStore } from "#core/store/database.js";

const store = openStore(path, { retentionDays: 14, maxMessages: 100_000 });
```

`openStore` menggunakan `node:sqlite` dan mengembalikan persistent message/contact/chat store API, termasuk `getMessage`, `find`, `contact`, `nameOf`, `recent`, `remember`, `prune`, dan `close`. Authentication database terpisah dan dikelola oleh Baileys di `apps/bot/src/main.ts`.

### `apps/bot/src/lib/core/plugins.ts`

Loader mengekspor `getAllPlugins`, `loadPlugins`, `reloadSinglePlugin`, `reloadAllPlugins`, dan `cleanupPlugins`. Fungsi lifecycle internal ini bukan public plugin registry API. Lihat [PLUGINS.md](PLUGINS.md#lifecycle) untuk contract dan cleanup expectations.

## Panggilan eksperimental

### `apps/bot/src/lib/calls.ts`

Call module mengekspor `getCalls`, `setIncomingPolicy`, `getIncomingPolicy`, `callsLoaded`, session helpers, media playback/recording helpers, dan `destroyCalls`.

Dukungan panggilan bersifat eksperimental dan bergantung pada `baileys-voip`. Fitur ini dinonaktifkan saat startup secara default. Mengaktifkannya memerlukan controlled account dan explicit validation; jangan menyajikan call recording atau playback sebagai fitur yang stabil dan universally supported.

## Validasi

Gunakan tests dan checks repositori untuk perubahan pada interfaces ini:

```bash
bun run check
bun run lint
bun run test
```

Untuk perubahan network, media, store, atau lifecycle, tambahkan focused tests dan nyatakan apakah validasi disimulasikan atau dilakukan terhadap live service. Jangan menyimpulkan kompatibilitas WhatsApp langsung dari automated suite.

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="API.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="API.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
