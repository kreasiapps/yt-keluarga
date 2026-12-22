# YT Keluarga TV v0.1

Aplikasi Android TV native ringan untuk katalog video anak YT Keluarga
(`https://yt.budijoi.biz.id`). Dibuat untuk Smart TV Android RAM kecil
(uji target: Hisense Android 11, RAM 1 GB).

## Fitur v0.1

- Beranda native (Kotlin + RecyclerView), bukan WebView: baris horizontal
  per channel untuk 6 channel bawaan (Riko The Series, Tayo Bus Kecil,
  BaLiTa, Kepala Polisi Labrador, Talking Tom, Dunia Budi Roblox).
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
- Tombol **Segarkan** di header (atau tombol Menu di beranda) untuk memuat
  ulang katalog. Keadaan error punya tombol **Coba Lagi**.
- Tanpa iklan, tanpa login, tanpa analytics. Permission hanya `INTERNET`.

## Pasang APK

### Lewat USB

1. Salin `yt-keluarga-tv-v0.1.apk` ke flashdisk.
2. Colokkan ke TV, buka aplikasi File Manager di TV.
3. Pilih file APK, izinkan "install dari sumber tidak dikenal" bila diminta,
   lalu Install.
4. Buka **YT Keluarga TV** dari daftar aplikasi TV.

### Lewat ADB (dari PC di jaringan yang sama)

Aktifkan Developer Options + USB/Wireless debugging di TV, lalu:

```bash
adb connect <IP-TV>:5555
adb install -r yt-keluarga-tv-v0.1.apk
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

Catatan: APK v0.1 adalah build debug (ditandatangani kunci debug) agar mudah
di-sideload. Untuk rilis publik berikutnya, buat keystore rilis sendiri dan
jangan pernah commit keystore/password ke repo.

## Batasan v0.1

- Channel masih 6 bawaan; belum ada pencarian dan Atur Channel di TV
  (atur channel tetap lewat web).
- Lanjut Menonton belum menyimpan posisi/progress, hanya daftar terakhir.
- Kualitas video mengikuti player YouTube; belum ada pilihan kualitas manual.
- Belum ada favorit terpisah per profil.

## Catatan salinan repo

Salinan di repo ini berisi source teks. Aset biner (ikon mipmap PNG, banner TV, dan `gradle/wrapper/gradle-wrapper.jar`) disertakan dalam paket source ZIP v0.1 yang dibagikan bersama APK, karena jalur push yang dipakai belum mendukung file biner. Untuk build dari repo, salin aset biner tersebut ke path yang sama terlebih dahulu, atau gunakan Gradle 8.7 yang terpasang lokal.
