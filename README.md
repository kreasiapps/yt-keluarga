# YT Keluarga

Beranda video YouTube pilihan keluarga: beberapa channel dalam satu
katalog, tanpa Shorts, dengan pencarian, filter, favorit, riwayat,
dan player Berikutnya.

Proyek ini adalah racikan ulang YTRSS sebagai codebase bersih satu
sumber untuk Cloudflare Pages.

## Fitur

- Enam channel anak bawaan terisi pada kunjungan pertama.
- Tambah channel via `@handle`, URL channel, atau channel ID.
- Aktif/nonaktifkan channel sementara tanpa menghapusnya.
- Profil tampilan Keluarga, Anak, dan Dewasa.
- Hero Pilihan Hari Ini, Lanjut Menonton, Terbaru campuran, dan
  rail horizontal per channel.
- Pencarian dan filter channel.
- Favorit dan riwayat terpisah per profil, tersimpan di localStorage.
- Player modal dengan daftar Berikutnya, autoplay opsional, dan
  resume posisi terakhir.
- Kartu video dengan durasi, views, waktu unggah, dan warna channel.
- Auto-refresh katalog setiap 30 menit.
- Katalog terakhir tetap tampil bila pembaruan gagal.
- PWA dasar dengan manifest dan service worker.

## Struktur

```text
public/
  index.html
  manage.html
  manifest.webmanifest
  service-worker.js
  assets/
    home.css
    home.js
    manage.css
    manage.js
functions/
  api/
    videos.js
    resolve.js
tests/
docs/
  BLUEPRINT.md
wrangler.toml
```

## Menjalankan lokal

Butuh Node.js dan Wrangler:

```bash
npm install
npm run dev
```

Lalu buka URL lokal yang ditampilkan Wrangler.

## Deploy Cloudflare Pages

```bash
npm run deploy
```

Perintah itu menjalankan:

```bash
wrangler pages deploy public --project-name yt-keluarga
```

Folder `functions/` di root proyek ikut ter-deploy sebagai
Cloudflare Pages Functions.

## API

### `GET /api/resolve?handle=@namaChannel`

```json
{ "channelId": "UC...", "name": "Nama Channel" }
```

### `GET /api/videos?channelId=UC...&channelId=UC...`

```json
{
  "videos": [{
    "title": "...",
    "videoId": "...",
    "published": "ISO date",
    "publishedText": "2 hari yang lalu",
    "duration": "10:35",
    "views": "1,2 jt x ditonton",
    "channelId": "UC..."
  }],
  "errors": []
}
```

Bila sebagian channel gagal dimuat, video dari channel lain tetap
dikembalikan dan kegagalannya dicantumkan di `errors`.

## Data lokal

- `yt_channels`: daftar channel, kompatibel dengan YTRSS lama.
- `yt_profile`: profil aktif.
- `yt_favorites_<profil>`: favorit per profil.
- `yt_history_<profil>`: riwayat dan posisi menonton per profil.
- `yt_catalog_cache`: katalog terakhir yang berhasil dimuat.
