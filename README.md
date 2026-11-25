# Banyuwangi Trip (banyuwangi-trip.vercel.app)

Platform pemesanan dan katalog paket wisata, open trip, private tour, dan panduan eksplorasi wisata di Banyuwangi ("The Sunrise of Java").

---

## 1. Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, `cacheComponents: true`, React 19)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **Database & ORM**: PostgreSQL (Supabase Pooler) + [Prisma ORM 7](https://www.prisma.io/)
- **Payment Gateway**: [Midtrans](https://midtrans.com/) (Snap & Notification Webhook)
- **Image Storage**: [Cloudinary](https://cloudinary.com/) (Cover & Artikel)
- **Bahasa Situs**: Bahasa Indonesia (`lang="id"`, locale `id_ID`)

---

## 2. Cara Menjalankan

### Persyaratan Sistem
- Node.js 20+
- npm / pnpm / yarn
- PostgreSQL (atau koneksi Supabase)

### Instalasi & Pengembangan
```bash
# Salin environment file
cp .env.example .env

# Pasang dependencies
npm install

# Generate Prisma Client
npx prisma generate

# Jalankan development server
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) pada browser Anda.

### Uji Build & Lint
```bash
npx tsc --noEmit
npm run lint
npm run build
```

---

## 3. Variabel Lingkungan (Environment Variables)

Daftar variabel penting yang wajib dikonfigurasi pada file `.env` maupun Vercel Project Settings:

| Variabel | Keterangan | Contoh / Default |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Domain produksi resmi **tanpa trailing slash**. Digunakan oleh canonical, sitemap, robots, dan JSON-LD. | `https://banyuwangi-trip.vercel.app` |
| `DATABASE_URL` | URL PostgreSQL transaction pooler (port 6543) untuk runtime Next.js. | `postgresql://...` |
| `DIRECT_URL` | URL direct PostgreSQL (port 5432) untuk migrasi Prisma CLI. | `postgresql://...` |
| `JWT_SECRET` | Kunci rahasia untuk enkripsi sesi auth JWT (minimal 32 karakter). | `your-secret-key...` |
| `MIDTRANS_SERVER_KEY` | Server key Midtrans untuk basic auth API pembayaran. | `SB-Mid-server-...` |
| `MIDTRANS_CLIENT_KEY` | Client key Midtrans untuk frontend Snap popup. | `SB-Mid-client-...` |
| `MIDTRANS_IS_PRODUCTION` | Flag mode Midtrans (`true` untuk produksi, `false` untuk sandbox). | `false` |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Nomor WhatsApp resmi (format internasional tanpa `+`, mis. `628123456789`). Dipakai di schema JSON-LD jika valid. | `628123456789` |
| `GOOGLE_SITE_VERIFICATION` | Kode token verifikasi Google Search Console. | `google-site-verification-token` |
| `NEXT_PUBLIC_GA_ID` | Measurement ID Google Analytics 4 (opsional). | `G-XXXXXXXXXX` |

---

## 4. Arsitektur SEO Teknis

### 4.1 Konfigurasi Terpusat (`lib/seo-config.ts`)
Seluruh metadata, URL kanonikal, Open Graph, Twitter Cards, dan structured data mengacu ke satu sumber kebenaran:
- **Nama Brand Resmi**: `Banyuwangi Trip`
- **Domain Resmi**: `https://banyuwangi-trip.vercel.app`
- **NAP Bisnis**: Sesuai dengan kontak fisik di footer dan halaman kontak.
- **Helper**: `getSiteUrl()`, `absoluteUrl(path)`, `getWhatsappNumber()`, `jsonLdScript(data)`.

### 4.2 Metadata & Canonical
- Layout dasar (`app/layout.tsx`) menetapkan `metadataBase` dan template judul: `%s | Banyuwangi Trip`.
- Halaman beranda menggunakan judul absolut `<Keyword Utama> | Banyuwangi Trip`.
- Setiap halaman publik memiliki tag canonical absolut bersih (tanpa parameter query).

### 4.3 Structured Data (Schema.org JSON-LD)
- **Beranda (`/`)**: Schema level situs `TravelAgency` + `WebSite` via `<SiteJsonLd />`.
- **Detail Paket (`/trips/[slug]`)**: `@graph` memadukan `TouristTrip`, `Product`, `BreadcrumbList`, rincian `offers` (AggregateOffer/Offer dengan ketersediaan stok riil), dan `itinerary` (ItemList).
- **Detail Artikel (`/artikel/[slug]`)**: `BlogPosting` + `BreadcrumbList` dengan ISO 8601 timestamps dan publisher terikat ke Organization situs.
- **Detail Destinasi (`/destinasi/[slug]`)**: `TouristDestination` + `BreadcrumbList`.

### 4.4 Sitemap & Robots
- **`app/sitemap.ts`**: Menghasilkan sitemap dinamis mencakup halaman statis, seluruh trip dan artikel publik (lengkap dengan cover image), serta rute destinasi independen. `lastModified` menggunakan data riil database (tanpa dummy clock timestamp).
- **`app/robots.ts`**: Menjaga jalur `/admin`, `/account`, dan internal API routes. Memblokir crawl pada lingkungan Vercel Preview.

### 4.5 Proteksi Area Privat
Area privat (`/admin/*`, `/account/*`, `/login`, `/register`) dilindungi dengan meta tag `noindex, nofollow` melalui `layout.tsx` server component.

---

## 5. Checklist Deploy Produksi

1. [ ] Masukkan `NEXT_PUBLIC_SITE_URL=https://banyuwangi-trip.vercel.app` pada Vercel Production Environment Variables.
2. [ ] Masukkan `NEXT_PUBLIC_WHATSAPP_NUMBER` dengan nomor WhatsApp bisnis aktif.
3. [ ] Masukkan `GOOGLE_SITE_VERIFICATION` dengan token dari Google Search Console.
4. [ ] Verifikasi properti di Google Search Console menggunakan URL Prefix atau Domain.
5. [ ] Submit sitemap URL: `https://banyuwangi-trip.vercel.app/sitemap.xml` di Google Search Console.
6. [ ] Jalankan Rich Results Test untuk memvalidasi JSON-LD di `/` dan `/trips/[slug]`.
