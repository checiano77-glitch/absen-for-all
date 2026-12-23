# Absen for all

Portal absensi guru, pengajuan izin, persetujuan admin, dan rekap bulanan. Antarmuka memakai palet plum/lavender dan GSAP + ScrollTrigger, Motion, serta Lenis.

## Mode aplikasi

- **Demo lokal:** jalankan `npm.cmd run dev` tanpa file `.env.local`. Mode ini hanya untuk pratinjau di perangkat tersebut.
- **Aplikasi nyata:** pasang variabel Supabase lalu bangun aplikasi. Build production hanya menampilkan login atau petunjuk konfigurasi, tidak menampilkan pemilih peran demo.

## Menyiapkan backend Supabase

1. Buat proyek Supabase baru dari akun sekolah/pemilik aplikasi.
2. Jalankan isi `supabase/migrations/202612210001_initial.sql` melalui SQL Editor. Migrasi membuat tabel, indeks, RLS, dan fungsi server untuk QR, absen, izin, dan keputusan admin.
3. Masukkan nama sekolah nyata sebelum membuat akun guru. Tambahkan satu baris per sekolah/tingkat yang akan dipakai:

   ```sql
   insert into public.schools (level, name) values
     ('TK', 'Nama TK sebenarnya'),
     ('SD', 'Nama SD sebenarnya'),
     ('SMP', 'Nama SMP sebenarnya'),
     ('SMK', 'Nama SMK sebenarnya');
   ```

   Jika ada lebih dari satu sekolah pada tingkat yang sama, tambahkan baris lain. Contoh nama sekolah dari demo tidak dimasukkan ke backend produksi.
4. Buat satu akun admin di **Authentication → Users**. Setelah itu jalankan query bootstrap di bawah, dengan mengganti nama dan email admin.
5. Matikan pendaftaran publik di **Authentication → Settings** dan atur panjang kata sandi minimal 12 karakter. Pengguna guru dibuat oleh admin melalui aplikasi.
6. Atur URL situs publik di **Authentication → URL Configuration** dan tambahkan URL itu ke daftar URL pengalihan yang diizinkan. Tautan aktivasi/pemulihan harus kembali ke URL aplikasi yang sama.
7. Pastikan proyek memiliki secret key bernama `default` di **Settings → API Keys**, lalu deploy Edge Function `manage-user` menggunakan Supabase CLI. Function memvalidasi sesi guru/admin melalui `@supabase/server` dan membuat akun guru memakai akses backend yang disediakan runtime Supabase. Secret key tidak masuk ke kode atau browser.

Contoh bootstrap admin (akun harus sudah ada di Supabase Auth):

```sql
insert into public.profiles (id, full_name, email, role, school_id, is_active, must_change_password)
select id, 'Nama Admin', lower(email), 'admin', null, true, false
from auth.users
where lower(email) = lower('admin@sekolah.id')
on conflict (id) do update
set full_name = excluded.full_name,
    email = excluded.email,
    role = 'admin',
    school_id = null,
    is_active = true,
    must_change_password = false;
```

## Deploy ke Vercel

1. Simpan proyek ini di repositori Git pribadi, lalu import repositori tersebut dari Vercel. Vercel mengenali Vite; periksa **Build Command** `npm run build` dan **Output Directory** `dist`.
2. Di **Project → Settings → Environment Variables**, tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` untuk Production. Tambahkan juga ke Preview jika preview akan dipakai. Nilai `VITE_*` dimasukkan ke bundle browser saat build, jadi hanya publishable key yang boleh memakai awalan itu.
3. Deploy ulang setelah variabel ditambahkan. Vercel memberi alamat `*.vercel.app`; gunakan alamat Production yang tetap.
4. Di Supabase, set `APP_SITE_URL` ke alamat Production itu, lalu deploy Edge Function. Masukkan alamat yang sama pada **Authentication → URL Configuration** dan daftar URL pengalihan:

   ```bash
   supabase secrets set APP_SITE_URL=https://NAMA-PROJECT.vercel.app
   supabase functions deploy manage-user
   ```

Cara deploy dari terminal juga bisa dilakukan dengan Vercel CLI dari folder proyek: jalankan `vercel login`, `vercel` untuk preview, lalu `vercel --prod` untuk produksi. File `vercel.json` sudah memasang CSP dan header keamanan; nama framework dan build output tetap Vite `dist`.

## Penyimpanan data absensi

Vercel hanya meng-host frontend statis. Data tetap berada di database PostgreSQL milik proyek Supabase dan tidak hilang saat frontend dideploy ulang. Aplikasi memakai Supabase Auth untuk akun dan Supabase Data API/RPC untuk data; Edge Function `manage-user` juga berjalan di Supabase. Skema datanya mencakup `profiles`, `schools`, `attendance`, `leave_requests`, `school_holidays`, dan `qr_sessions`. RLS membatasi guru ke data miliknya, sementara admin dalam satu organisasi dapat melihat semua sekolah terdaftar.

## Konfigurasi dan deploy Cloudflare Pages

Salin `.env.example` menjadi `.env.local`, lalu isi URL proyek dan **publishable key** Supabase. Publishable key memang dipakai browser; jangan pernah menaruh secret key di file `.env.local`, variabel `VITE_*`, atau bundle publik.

```env
VITE_SUPABASE_URL=https://project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Isi `src/config.js` dengan nomor WhatsApp admin, format angka internasional tanpa `+`, misalnya `6281234567890`.

Deploy function:

```bash
supabase login
supabase link --project-ref PROJECT_REF
supabase secrets set APP_SITE_URL=https://NAMA-APLIKASI.pages.dev
supabase functions deploy manage-user
```

Untuk hosting statis, buat Cloudflare Pages project dan set build command `npm run build`, output directory `dist`, serta dua variabel `VITE_SUPABASE_*` di pengaturan build. URL `pages.dev` dapat dipakai tanpa membeli domain. Aplikasi harus dibangun ulang setelah variabel lingkungan ditambahkan.

Jika belum menghubungkan repositori Git, isi `.env.local` di komputer, jalankan `npm.cmd run build`, lalu unggah folder `dist` ke Cloudflare Pages melalui Direct Upload. Jangan unggah `.env.local`.

File `public/_headers` memasang CSP, larangan iframe, kebijakan kamera, dan header keamanan dasar pada Cloudflare Pages. Jika memakai host lain, pindahkan kebijakan tersebut ke konfigurasi header host itu.

Hari libur tidak wajib diisi. Jika sekolah ingin mengurangi hari libur dari hitungan izin, masukkan tanggal ke `school_holidays` melalui SQL Editor. Contoh:

```sql
insert into public.school_holidays (school_id, holiday_date, label)
select id, date '2027-01-01', 'Tahun Baru'
from public.schools
where name = 'Nama sekolah sebenarnya';
```

## Model akses

- Tidak ada pendaftaran publik dan tidak ada dropdown pergantian peran.
- Satu project ini mewakili satu organisasi/grup sekolah; admin global melihat seluruh sekolah yang terdaftar. Jangan pakai satu project untuk organisasi yang tidak saling berhubungan tanpa menambahkan pemisahan tenant.
- Server mengambil role dari `profiles`; akun baru hanya dibuat admin.
- RLS membatasi guru ke profil, absensi, dan pengajuan miliknya. Admin aktif dapat melihat data seluruh sekolah.
- Browser hanya mendapat publishable key. Operasi penting berjalan melalui RPC dengan pemeriksaan role di database.
- QR berisi token acak 256-bit yang disimpan sebagai hash, berlaku 60 detik, terikat ke sekolah, dan diverifikasi server. Absensi memakai waktu server dan unik satu kali per guru per tanggal.
- Alasan izin hanya dapat dibaca guru terkait dan admin. Tidak ada unggah dokumen.

QR berumur pendek tetap dapat difoto dan dibagikan selama masih aktif; QR mengurangi pemakaian ulang dari luar waktu sesi, tetapi bukan bukti lokasi yang sempurna. Supabase Free juga dapat menjeda proyek setelah periode tidak aktif sekitar tujuh hari dan tidak menyertakan backup otomatis. Untuk data absensi resmi, pemilik sekolah perlu mengekspor backup berkala dan siap memulihkan proyek yang dijeda.

Backup data produksi secara berkala setelah menghubungkan Supabase CLI. Simpan berkas di lokasi privat di luar repositori karena di dalamnya ada data guru dan alasan izin:

```bash
supabase db dump --remote=PROJECT_REF --data-only --file=backup-absen-for-all.sql
```

## Menjalankan dan membangun

```bash
npm.cmd install
npm.cmd run dev
npm.cmd run build
```
