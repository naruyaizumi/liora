<a id="top"></a>

# Pengembangan plugin

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](PLUGINS.md)
[![ID](../.github/assets/badge-lang-id.svg)](PLUGINS.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

Liora memuat JavaScript ES modules secara rekursif dari `apps/bot/src/plugins/`. Setiap plugin berkontribusi default-exported handler dan metadata opsional, lifecycle hooks, serta event hooks.

## Struktur

Kategori saat ini adalah:

```text
apps/bot/src/plugins/
├── downloader/
├── group/
├── info/
├── maker/
├── owner/
└── tool/
```

Loader menyertakan setiap file `.ts` di bawah direktori tersebut. Key yang disimpan di `global.plugins` adalah path relatif terhadap `apps/bot/src/plugins/`, menggunakan separator `/`. Saat ini tidak ada kategori `ai` atau namespace plugin `#lib/api` di tree.

## Kontrak handler

Plugin command normal default-exports async function. Handler dipanggil dengan socket sebagai `this` dan context object sebagai argumen kedua:

```javascript
let handler = async (m, ctx) => {
    await m.reply("Example response");
};

handler.help = ["example"];
handler.tags = ["info"];
handler.command = /^(example)$/i;

export default handler;
```

Field context penting meliputi:

| Field | Arti |
| --- | --- |
| `sock` | Baileys socket dengan helper Liora. |
| `args` | Argumen setelah nama command. |
| `text` | Teks setelah nama command. |
| `noPrefix` | Teks pesan setelah prefix yang cocok. |
| `usedPrefix`, `command`, `match` | Detail pencocokan prefix dan command. |
| `participants`, `groupMetadata`, `user`, `bot` | Informasi participant grup dan identitas saat tersedia. |
| `isOwner`, `isRAdmin`, `isAdmin`, `isBotAdmin` | Status permission yang dihitung. |
| `chatUpdate`, `__dirname`, `__filename` | Context event dan plugin path. |

Message object diserialisasi oleh Liora dan mencakup helper seperti `m.reply`, `m.download`, `m.saveTo`, `m.quoted`, `m.chat`, `m.sender`, serta message-action methods. Gunakan metode aktual yang disediakan oleh `apps/bot/src/lib/core/message/` daripada mengasumsikan bentuk raw message Baileys.

### Metadata dan izin

| Properti | Perilaku |
| --- | --- |
| `help` | Array yang digunakan menu untuk mendaftar nama command. |
| `tags` | Array yang digunakan untuk kategori menu. |
| `command` | RegExp, string, atau array yang dicocokkan dengan nama command. |
| `customPrefix` | RegExp, string, atau array opsional yang digunakan sebagai pengganti default prefix. |
| `owner` | Memerlukan owner. |
| `group` | Memerlukan group chat. |
| `admin` | Memerlukan group administrator. |
| `botAdmin` | Memerlukan bot menjadi group administrator. |
| `disabled` | Melewati plugin saat true. |
| `fail` | Optional custom permission-failure handler. |
| `all` | Optional async function yang dipanggil untuk pesan sebelum command matching. |
| `events` | Object yang memetakan nama event yang didukung ke async event hooks. |
| `init` | Optional initialization function; named `init` export juga dikenali loader. |
| `cleanup` | Optional async cleanup yang dipanggil sebelum reload dan selama shutdown. |

Saat ini tidak ada `premium` permission yang diimplementasikan di handler. Jangan menyalin properti tersebut dari contoh lama dan mengasumsikan properti tersebut menegakkan akses.

Prefix command default adalah `.`, `!`, dan `/`. Plugin dapat menyediakan prefix sendiri melalui `customPrefix`.

### Hook event

Hook event memiliki signature:

```javascript
handler.events = {
    "messages.update": async (payload, { sock }) => {
        // Handle the event payload.
    },
};
```

Daftar event yang didukung didefinisikan di `apps/bot/src/lib/core/socket/events.ts`. Core event processing dan persistent store berjalan terpisah; plugin hooks diteruskan setelah core handling. Jaga pekerjaan hook tetap terbatas dan bersihkan sumber daya yang Anda buat.

### Siklus hidup

Plugin loader:

1. Menemukan file `.js` secara rekursif.
2. Mengimpor setiap modul dengan cache-busting query saat load/reload.
3. Memanggil `init` saat disediakan.
4. Menyimpan default export, atau module namespace saat tidak ada default.
5. Memanggil `cleanup` untuk plugin lama sebelum full reload dan selama shutdown.

Proses reload bersifat serial. Lepaskan timer, listener, child processes, dan temporary resources di `cleanup` agar reload tidak menumpuknya.

## Contoh sederhana

### Command informasi

```javascript
/**
 * @file Example information command
 * @module plugins/info/example
 * @license Apache-2.0
 * @author Your Name
 */

let handler = async (m) => {
    await m.reply("PONG");
};

handler.help = ["example-ping"];
handler.tags = ["info"];
handler.command = /^(example-ping)$/i;

export default handler;
```

### Command group-admin

```javascript
let handler = async (m, { sock, text }) => {
    if (!text) return m.reply("Provide a value");
    await sock.sendMessage(m.chat, { text: `Received: ${text}` });
};

handler.help = ["example-admin"];
handler.tags = ["group"];
handler.command = /^(example-admin)$/i;
handler.group = true;
handler.admin = true;
handler.botAdmin = true;

export default handler;
```

Gunakan `owner: true` saat hanya owner yang dikonfigurasi boleh menjalankan command. Pemeriksaan izin dilakukan oleh handler sebelum plugin function dipanggil.

## Plugin subcommand

Gunakan `subcommandPlugin` dari `#lib/subcommand.js` untuk command dengan named subcommands:

```javascript
import { subcommandPlugin } from "#lib/subcommand.js";

const commands = [
    {
        names: ["show"],
        usage: "<value>",
        need: "member",
        run: async ({ m, value }) => {
            await m.reply(value || "Provide a value");
        },
    },
];

export default subcommandPlugin("Example Commands", commands, {
    help: ["example"],
    tags: ["tool"],
    command: /^(example)$/i,
});
```

Nilai `need` adalah `owner`, `member`, `admin`, `manage`, dan `any`. Nilai tersebut memetakan owner, group, admin, bot-admin, dan combined permission checks. Fungsi `run` menerima plugin context plus `m` dan sisa `value` text.

## Pengelolaan file khusus owner

Command `.file` (alias `.f`) khusus owner dan menyediakan:

| Command | Tujuan |
| --- | --- |
| `.file s <path>` | Menyimpan replied code atau media ke path. |
| `.file d <path>` | Menghapus file. |
| `.file g <path>[:from-to]` | Menampilkan text file, opsional dibatasi pada baris. |
| `.file gd <path>` | Mengirim file sebagai document. |
| `.file r` | Me-load ulang semua plugin dan message handler. |

Paths diselesaikan relatif terhadap process working directory. Command ini dapat membaca, menulis, dan menghapus file dengan hak istimewa proses bot. Command ini bukan sandbox yang aman dan hanya boleh diekspos kepada owner tepercaya.

Nama command generik sebelumnya seperti `.savefile`, `.gf`, `.df`, `.reload`, dan `.rl` tidak diimplementasikan oleh plugin saat ini. Gunakan `.file` dan subcommand yang didokumentasikan, atau kirim `SIGHUP` ke proses untuk plugin reload saat service manager Anda mendukungnya.

## Evaluasi dan eksekusi shell khusus owner

Dua plugin owner-only menyediakan eksekusi langsung:

- `=> ` mengevaluasi JavaScript di proses bot.
- `$ ` mengeksekusi shell command melalui `bash`.

Kedua plugin memeriksa identitas owner yang dihitung. Daftar command yang diblokir bukan security boundary. Fitur ini dapat mengakses kredensial, file, network resources, dan host; jangan mengeksposnya kepada pengguna tidak tepercaya atau menganggapnya sebagai functionality yang di-sandbox.

## Kemampuan eksternal

- Plugin downloader memanggil third-party APIs. Ketersediaan dan format respons dapat berubah secara independen dari Liora.
- Plugin upload mengirim file ke external providers. Ketentuan provider, retensi, dan kebijakan privasi berlaku untuk konten Anda.
- Fitur panggilan menggunakan `baileys-voip` dan bersifat eksperimental. `CALLS_ENABLED=false` adalah default; mengaktifkannya memerlukan validasi tambahan pada akun terkontrol.
- Konversi media memerlukan FFmpeg dan menggunakan bounded workspaces serta job limits.

Lihat [API.md](API.md) untuk antarmuka helper aktual dan [INSTALLATION.md](INSTALLATION.md) untuk konfigurasi dan operasi.

## Pengujian plugin

Gunakan Bun test runner (`bun:test`) dengan stubbed socket dan temporary database helpers repositori. Jangan gunakan akun langsung atau file live `apps/bot/src/database/` untuk pengujian rutin. Pengujian live pada nomor nyata memerlukan persetujuan maintainer dan harus menggunakan spare account.

```bash
bun run check
bun run lint
bun run test
```

Label setiap validasi manual atau live tambahan secara eksplisit di pull request.

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-kembali-ke-atas.svg" alt="Kembali ke atas"></a>
  <a href="PLUGINS.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="PLUGINS.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Footer Liora yang animasi" width="100%">
