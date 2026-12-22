# Blueprint YT Keluarga hasil mempelajari YTRSS lama

## Kesimpulan

Web lama bisa dibangun ulang tanpa akses repo GitHub `budijoi`.
Sumber publik dan perilaku situs live sudah cukup untuk memetakan fungsi
intinya. Proyek baru ini tidak bergantung pada repo lama.

## Perilaku web lama

- Judul lama: `YTRSS`.
- Beranda katalog video dari beberapa channel YouTube.
- Halaman `/manage` untuk menambah dan menghapus channel.
- Daftar channel disimpan per browser di localStorage `yt_channels`.
- Backend `GET /api/videos?channelId=UC...&channelId=UC...`.
- Backend `GET /api/resolve?handle=@namaChannel`.
- Backend membaca halaman channel YouTube dan mengurai `ytInitialData`.
- Video Shorts disaring dari judul `#shorts`.
- Katalog dimuat ulang setiap 30 menit.
- Klik kartu membuka modal embed YouTube.
- Tidak ada akun pengguna, database server, profil, pencarian, favorit,
  atau riwayat pada versi lama.

## Masalah versi lama

- Frontend diduplikasi di `public/` dan `cloudflare/`.
- `publishedText` dan `views` kosong pada respons live yang diperiksa.
- `published` sama dengan waktu server mengambil data, sehingga semua
  kartu tampil “baru saja”.
- Tidak ada field `duration`.
- Kegagalan satu channel dapat menggagalkan seluruh katalog.
- Atur Channel terbuka tanpa PIN dan tidak punya toggle aktif/nonaktif.
- Beranda berupa blok panjang per channel tanpa pencarian/filter.

## Racikan baru

- Satu sumber frontend di `public/`, tanpa salinan kedua.
- CSS dan JavaScript dipisah ke `public/assets/`.
- Backend Cloudflare Pages Functions di `functions/api/`.
- Kompatibel dengan data lama: kunci `yt_channels` dipertahankan,
  sehingga daftar channel tetap terbaca bila domainnya sama.
- Beranda: hero, profil Keluarga/Anak/Dewasa, pencarian, filter,
  Favorit, Lanjut Menonton, Terbaru campuran, rail per channel.
- Player: Berikutnya, autoplay opsional, resume posisi, favorit.
- Atur Channel: statistik dan toggle aktif/nonaktif.
- API video: durasi, views, waktu unggah, avatar channel, dan hasil
  sebagian tetap dikembalikan bila satu channel gagal.
- PWA dasar: manifest dan service worker network-first untuk shell.

## Jalur pindah

1. Buat repo baru di akun GitHub yang masih bisa diakses
   (`kreasiapps` atau `joibudiman`).
2. Deploy proyek ini sebagai Cloudflare Pages project baru.
3. Uji di subdomain `*.pages.dev`.
4. Bila akun Cloudflare/DNS `budijoi.biz.id` masih bisa diakses,
   arahkan `yt.budijoi.biz.id` ke project baru.
5. Bila domain lama tidak bisa diakses, pakai subdomain/domain baru;
   daftar channel perlu ditambah ulang karena localStorage terikat origin.

## Batas yang perlu diketahui

- Data YouTube diambil dari struktur halaman publik, bukan API resmi,
  jadi parser tetap perlu dirawat bila YouTube mengubah strukturnya.
- Favorit, riwayat, profil, dan channel masih lokal per browser.
- PIN Atur Channel belum ditambahkan karena PIN di frontend statis
  hanya penghalang ringan, bukan keamanan server.
