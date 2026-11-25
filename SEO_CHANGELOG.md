# SEO Implementation Changelog — Banyuwangi Trip

**Tanggal:** 25 November 2026  
**Target Domain Produksi:** `https://banyuwangi-trip.vercel.app`  
**Nama Brand Resmi:** `Banyuwangi Trip`  
**Branch Git:** `seo/technical-audit-fixes`  
**Framework:** Next.js 16 (App Router, Turbopack, `cacheComponents: true`)

---

## 1. Bukti Konsistensi Brand & Domain

Pemeriksaan menyeluruh (`git grep`) membuktikan bahwa:
- Domain salah `https://tripbanyuwangi.id` telah **dibersihkan 100%** dari seluruh kode sumber aplikasi (hanya tersisa di file dokumentasi prompt audit).
- Semua tag `<title>`, `<meta description>`, Open Graph (`og:site_name`, `og:title`), Twitter Cards, dan JSON-LD Structured Data telah diseragamkan memakai nama brand resmi **"Banyuwangi Trip"** dan domain resmi **`https://banyuwangi-trip.vercel.app`**.
- Tidak ada lagi title ganda (`"X | Trip Banyuwangi | BanyuwangiTrip"`). Pola title template layout `"%s | Banyuwangi Trip"` kini beroperasi bersih dengan satu suffix tunggal.

---

## 2. Daftar File Baru & Diubah per Fase

### Fase 1 — Fondasi Global
1. **`lib/seo-config.ts` (File Baru)**: Sumber kebenaran tunggal konstan SEO (`SITE_NAME`, `SITE_DOMAIN_DEFAULT`, `BUSINESS_ADDRESS`, `SITE_TAGLINE`, dll.) dan helper `getSiteUrl()`, `absoluteUrl()`, `getWhatsappNumber()`, serta `jsonLdScript()`.
2. **`app/layout.tsx`**: Menambahkan `metadataBase`, default title template, default description, OG, Twitter Card, Googlebot directives, format detection telephone, dan Google Search Console verification helper. Memperbaiki signature root layout prop.
3. **`app/manifest.ts` (File Baru)**: Metadata route web manifest PWA dengan tema warna resmi `#1B3A4B` (Dark Teal) dan `#F3F8FA` (Soft Background) dari `globals.css`.
4. **`app/opengraph-image.tsx` (File Baru)**: Dynamic fallback Open Graph image 1200×630 berbasis Next.js `ImageResponse` tanpa ketergantungan font eksternal/jaringan.
5. **`.env.example`**: Menambahkan dokumentasi variabel lingkungan `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `GOOGLE_SITE_VERIFICATION`, dan `NEXT_PUBLIC_GA_ID`.
6. **Perbaikan Title Ganda & Canonical**:
   - `app/page.tsx`: Title absolut `"Paket Wisata Banyuwangi: Open Trip & Private Tour | Banyuwangi Trip"` dan canonical `"/"`.
   - `app/packages/page.tsx`, `app/packages/one-day/page.tsx`, `app/packages/2d1n/page.tsx`, `app/packages/3d2n/page.tsx`, `app/packages/open-trip/page.tsx`: Menghapus suffix manual dan menyematkan canonical unik.
   - `app/artikel/page.tsx`, `app/tentang-kami/page.tsx`, `app/contact/page.tsx`, `app/destinasi/page.tsx`: Menghapus suffix manual dan menyematkan canonical unik.
   - `app/admin/**`: Merapikan suffix nama brand pada halaman admin.

### Fase 2 — Halaman Trip (Prioritas Komersial)
1. **`app/trips/[slug]/page.tsx`**:
   - `generateMetadata`: Melengkapi canonical relatif, Open Graph lengkap, Twitter summary large image, fallback pemotongan deskripsi pada batas kata alami + "…", serta arahan `noindex, nofollow` saat paket tidak ditemukan.
   - JSON-LD `@graph`: Menambahkan structured data `TouristTrip` & `Product` mencakup provider/brand Organization, ketersediaan `InStock`/`OutOfStock`, `offers` (AggregateOffer/Offer) berbasis harga riil database, `itinerary` (ItemList), dan `aggregateRating` (hanya jika reviewCount > 0 dan rating > 0).
   - Menambahkan breadcrumb JSON-LD (`Beranda` → `Paket Wisata` → `Nama Trip`).
2. **`app/trips/[slug]/not-found.tsx` (File Baru)**: Memindahkan UI not-found identik (Navbar + kartu peringatan + Footer) ke boundary not-found Next.js.

### Fase 3 — Canonical, Schema Level Situs, & Noindex
1. **`app/artikel/[slug]/page.tsx`**:
   - Mengganti fallback domain hardcode `https://tripbanyuwangi.id` dengan `absoluteUrl()`.
   - Menyelaraskan publisher name dan Organization ID, format timestamp ISO 8601, serta bahasa `id-ID`.
2. **`components/articles/ArticleShareButtons.tsx`**: Mengganti URL fallback sharing dengan `absoluteUrl()`.
3. **`components/seo/SiteJsonLd.tsx` (File Baru)**: Server component schema.org untuk `TravelAgency` (Organization) dan `WebSite` dengan alamat NAP fisik yang konsisten dengan footer.
4. **`app/page.tsx`**: Menyisipkan `<SiteJsonLd />` di beranda tanpa wrapper visual.
5. **Private Layouts Noindex (File Baru)**:
   - `app/admin/layout.tsx`: `robots: { index: false, follow: false }`
   - `app/account/layout.tsx`: `robots: { index: false, follow: false }`
   - `app/login/layout.tsx`: `robots: { index: false, follow: false }`
   - `app/register/layout.tsx`: `robots: { index: false, follow: false }`

### Fase 4 — Sitemap, Destinasi, Gambar, & Analytics
1. **`app/sitemap.ts`**: Menghubungkan basis URL ke `getSiteUrl()`, menghapus `lastModified: now` palsu, menambahkan timestamp update riil (`latestArticleUpdate` & `latestTripUpdate`), menambahkan gambar cover paket & artikel, menyertakan rute destinasi mandiri, serta menghapus `priority`/`changeFrequency` yang diabaikan mesin pencari.
2. **`app/robots.ts`**: Menghubungkan basis URL ke `getSiteUrl()`, memblokir crawl pada lingkungan Vercel Preview (`disallow: /`), mempertahankan proteksi area admin/account/api, dan menunjuk sitemap resmi.
3. **`lib/destinations-data.ts` (File Baru)**: Sumber data terpusat daftar destinasi ikonik.
4. **`app/destinasi/page.tsx`**: Membaca data dari `lib/destinations-data.ts` (render UI 100% identik).
5. **`app/destinasi/[slug]/page.tsx` (File Baru)**: Halaman detail destinasi mandiri untuk target keyword long-tail (Kawah Ijen, Baluran, Pulau Merah, dll.) lengkap dengan `generateStaticParams`, metadata, dan JSON-LD `TouristDestination`.
6. **Optimasi Gambar Aman**: Menambahkan `loading="lazy"` dan `decoding="async"` pada elemen `<img>` di bawah fold (`ArticleContentRenderer.tsx`, `ArticleListClient.tsx`, `app/artikel/[slug]/page.tsx`, `app/trips/[slug]/page.tsx`).
7. **`components/seo/GoogleAnalytics.tsx` (File Baru)**: Komponen GA4 non-intrusif yang aktif hanya jika `NEXT_PUBLIC_GA_ID` terisi di environment.
8. **Pembersihan Aset Bawaan**: Menghapus file SVG default `create-next-app` (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`) dari direktori `public/`.
9. **`README.md`**: Memperbarui dokumentasi proyek, panduan stack, arsitektur SEO, dan checklist deploy.

---

## 3. Hal yang Tidak Diterapkan (Beserta Alasannya)

Sesuai aturan mutlak Bagian 1 & 4 (Larangan mengubah UI dan logic bisnis):
1. **Memindahkan incrementView di `getPublishedTripBySlug` ke tracker client**: Tidak dipindahkan karena menyentuh alur logika backend database trip service.
2. **Mengganti `<img>` mentah menjadi `next/image` di seluruh komponen konten**: Dilarang karena dapat mengubah layout/wrapping DOM dan memerlukan modifikasi CSS komponen.
3. **Menambah internal link kontekstual di dalam konten artikel/trip**: Dilarang karena mengubah tampilan teks konten yang telah dibuat.
4. **Pagination artikel server-side di `/artikel`**: Dilarang karena halaman saat ini menggunakan fetch pagination client-side di `ArticleListClient.tsx` (mengubah alur UX).
5. **Mengubah anchor navbar `/#destinasi`**: Dilarang karena mengubah struktur navigasi visual yang ada.
6. **Menambahkan blok FAQ, testimoni, atau legalitas baru di UI**: Dilarang karena menambah elemen visual baru.
7. **Memperbaiki link sosial media di Footer**: Dilarang mengubah JSX link eksternal; profil sosmed dikosongkan di schema `sameAs` sampai ada URL profil resmi dari pemilik situs.
8. **Schema listing ItemList di `/packages`**: Dilewati karena komponen listing paket merupakan client component (`PackageListingView`), sehingga penambahan JSON-LD server tanpa memodifikasi komponen client dihindari.

---

## 4. Butuh Keputusan Manusia (Pemilik Situs)

Daftar hal yang membutuhkan keputusan atau input konten dari pemilik situs:

### 4.1 Teks UI yang Masih Memuat Nama Lama
Teks berikut sengaja tidak disentuh agar tampilan 100% identik, namun disarankan untuk disesuaikan jika pemilik ingin konsistensi penuh:
- `app/page.tsx:165`: Review kutipan *"Terimakasih Tripture Keren Banget"*
- `app/page.tsx:171`: Review kutipan *"Best Trip! Servicnya Tripture..."*
- `app/page.tsx:213`: Deskripsi hero *"Rasakan petualangan terbaik di Banyuwangi bersama Tripture..."*
- `app/page.tsx:218, 502, 714`: Pesan prefilled WhatsApp `text=Halo%20Tripture...`
- `components/Navbar.tsx:426`: Pesan prefilled WhatsApp `text=Halo%20Tripture`
- `components/Footer.tsx:230`: Pesan prefilled WhatsApp `text=Halo%20Tripture`
- `components/Footer.tsx:244`: Copyright text `© Tripture Experience. All Rights Reserved.`
- `app/page.tsx:276`: Judul section *"Kenapa Memilih Trip Banyuwangi?"*
- `app/tentang-kami/page.tsx:28, 47`: Judul & narasi *"Mengenal Trip Banyuwangi"*
- `components/Footer.tsx:287, 347`: Judul modal *"Ketentuan Layanan Trip Banyuwangi"*
- `components/admin/articles/ArticleEditor.tsx:98`: Default author *"Tim Trip Banyuwangi"*
- `components/BrandLogo.tsx:100`: Komponen logo SVG menampilkan teks *"Trip Banyuwangi"*

### 4.2 Aset Logo Resolusi Tinggi (≥ 112×112 px)
Google Structured Data mensyaratkan properti `publisher.logo` bertipe raster/SVG dengan ukuran minimal 112×112 piksel. Saat ini tidak ada file logo di `public/` (hanya `favicon.ico`). Agar mematuhi pedoman Google dan tidak menimbulkan peringatan di Rich Results Test, properti `logo` sengaja ditiadakan sampai pemilik mengunggah file logo resmi (mis. `/logo.png`).

### 4.3 URL Profil Media Sosial Resmi
Link media sosial pada `Footer.tsx` saat ini mengarah ke `https://instagram.com` dan `https://tiktok.com` generik. Masukkan URL akun resmi (mis. `https://instagram.com/banyuwangitrip_official`) sebelum mengisi array `sameAs` pada Organization Schema.

### 4.4 Nomor Kontak WhatsApp Resmi
Atur nilai `NEXT_PUBLIC_WHATSAPP_NUMBER` pada environment variable (format internasional tanpa tanda `+`, contoh: `628123456789`).

---

## 5. Pengecualian yang Digunakan (Soft 404 Trip)

- **Implementasi**: Dibuat file `app/trips/[slug]/not-found.tsx` dengan UI yang 100% identik dengan tampilan lama. Di `app/trips/[slug]/page.tsx`, kondisi `if (!trip)` didelegasikan ke `notFound()` dari `next/navigation`, dan `generateMetadata` menyematkan arahan `robots: { index: false, follow: false }`.
- **Hasil Verifikasi**: Karena aplikasi menggunakan fitur Next.js 16 Partial Prerendering (`partialPrefetching: true`) dan `cacheComponents: true`, request HTTP ke slug dinamis yang tidak ada melayani shell statis (HTTP 200) yang kemudian merender UI Not Found. Penambahan meta tag `noindex, nofollow` menjamin bot perayap mesin pencari tidak akan mengindeks halaman tersebut (mencegah soft 404 indexing penalty).

---

## 6. Langkah Manual Setelah Deploy (Untuk Pemilik Situs)

1. **Konfigurasi Environment Variables di Vercel Dashboard**:
   - `NEXT_PUBLIC_SITE_URL`: `https://banyuwangi-trip.vercel.app` (WAJIB, tanpa trailing slash).
   - `NEXT_PUBLIC_WHATSAPP_NUMBER`: isi nomor WhatsApp resmi pengelola.
   - `GOOGLE_SITE_VERIFICATION`: isi kode token verifikasi Google Search Console.
   - `NEXT_PUBLIC_GA_ID`: isi ID Google Analytics 4 (mis. `G-XXXXXXXXXX`).
2. **Google Search Console**:
   - Tambahkan properti `https://banyuwangi-trip.vercel.app`.
   - Submit URL sitemap: `https://banyuwangi-trip.vercel.app/sitemap.xml`.
3. **Google Business Profile (GBP)**:
   - Daftarkan profil bisnis Google dengan Name, Address, and Phone (NAP) yang identik dengan konfigurasi:
     - Nama: *Banyuwangi Trip*
     - Alamat: *Jl. Kapten Waroka No.08, Tukangkayu, Banyuwangi, Jawa Timur 68416*
4. **Validasi Rich Results**:
   - Uji URL beranda dan URL paket di [Google Rich Results Test](https://search.google.com/test/rich-results) untuk mengonfirmasi kelayakan schema `TouristTrip`, `Product`, dan `TravelAgency`.
5. **Pemantauan Pasca-Deploy**:
   - Pantau tab *Indexing / Coverage* di Google Search Console setelah 1-2 minggu untuk memastikan semua URL terindeks dengan benar tanpa duplikasi judul.
