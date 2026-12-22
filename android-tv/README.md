# YT Keluarga TV v0.6

Aplikasi Android TV native ringan untuk katalog video anak YT Keluarga
(`https://yt.budijoi.biz.id`). Dibuat untuk Smart TV Android RAM kecil
(uji target: Hisense Android 11, RAM 1 GB).

## Fitur v0.6

- Beranda native (Kotlin + RecyclerView), bukan WebView: baris horizontal
  per channel untuk 22 channel bawaan (Riko The Series, Tayo Bus Kecil,
  BaLiTa, Kepala Polisi Labrador, Talking Tom, Dunia Budi Roblox,
  Bing, Blippi, CoComelon, BabyBus, dan Bebefinn Bahasa Indonesia).
- Tombol **Lihat Semua** di tiap baris channel membuka halaman grid
  semua video channel itu.
- Navigasi D-pad remote dengan fokus kartu yang jelas (border kuning + membesar).
- Katalog diambil dari `https://yt.budijoi.biz.id/api/videos`, di-cache lokal
  agar buka berikutnya cepat dan tetap tampil saat koneksi gagal.
- Baris **Lanjut Menonton** dari riwayat lokal (12 video terakhir).
- Thumbnail ukuran kecil (mqdefault), decode hemat memori (RGB_565),
  cache memori 8 MB dan cache disk maksimal 24 MB.
- Player fullscreen memakai YouTube IFrame Player API resmi di WebView yang
  hanya dibuat saat video diputar dan dihancurkan saat kembali.
  - Back: kembali ke katalog
  - OK / Play-Pause: jeda / putar
  - Fast-forward / Rewind: lompat 10 detik
  - Menu: buka video di aplikasi YouTube TV (fallback)
  - Video selesai: panel Berikutnya muncul dengan hitung mundur 5 detik,
    tombol Putar sekarang / Batalkan, lalu lanjut otomatis
- Tombol **Atur Channel** untuk tambah/hapus/reset channel langsung di TV.
- Tombol **Segarkan** di header (atau tombol Menu di beranda) untuk memuat
  ulang katalog. Keadaan error punya tombol **Coba Lagi**.
- Tanpa iklan, tanpa login, tanpa analytics. Permission hanya `INTERNET`.

## Pasang APK

### Lewat USB

1. Salin `yt-keluarga-tv-v0.6.apk` ke flashdisk.
2. Colokkan ke TV, buka aplikasi File Manager di TV.
3. Pilih file APK, izinkan "install dari sumber tidak dikenal" bila diminta,
   lalu Install.
4. Buka **YT Keluarga TV** dari daftar aplikasi TV.

### Lewat ADB (dari PC di jaringan yang sama)

Aktifkan Developer Options + USB/Wireless debugging di TV, lalu:

```bash
adb connect <IP-TV>:5555
adb install -r yt-keluarga-tv-v0.6.apk
```

## Build dari source

Butuh JDK 17 dan Android SDK (platform 34, build-tools 34.0.0).

```bash
export JAVA_HOME=/path/ke/jdk17
export ANDROID_HOME=/path/ke/android-sdk
./gradlew :app:testDebugUnitTest :app:assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

Atau pakai script `build-apk.sh` yang memakai toolchain lokal
`~/workspace/android-toolchain` bila tersedia.

Catatan: APK v0.6 adalah build debug (ditandatangani kunci debug) agar mudah
di-sideload. Untuk rilis publik berikutnya, buat keystore rilis sendiri dan
jangan pernah commit keystore/password ke repo.

## Batasan v0.6

- Belum ada pencarian di TV. Atur Channel tersedia di APK: tambah lewat
  @handle/tautan/channel ID (rule blokir channel musik berlaku), hapus,
  dan reset ke 22 channel bawaan.
- Lanjut Menonton belum menyimpan posisi/progress, hanya daftar terakhir.
- Kualitas video mengikuti player YouTube; belum ada pilihan kualitas manual.
- Tanpa profil dan favorit, sama seperti web.
