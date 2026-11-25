import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSiteUrl } from "@/lib/seo-config";
import { DESTINATIONS } from "@/lib/destinations-data";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    await connection();
  } catch {
    // Abaikan jika dipanggil di luar konteks request Next.js (misal script uji)
  }

  const baseUrl = getSiteUrl();

  // 1. Ambil artikel yang berstatus PUBLISHED dan sudah waktunya terbit
  const now = new Date();
  const articles = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      OR: [{ publishedAt: { lte: now } }, { publishedAt: null }],
    },
    select: {
      slug: true,
      updatedAt: true,
      coverImage: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  // 2. Ambil paket trip yang berstatus PUBLISHED
  const trips = await prisma.trip.findMany({
    where: {
      status: "PUBLISHED",
    },
    select: {
      slug: true,
      updatedAt: true,
      coverImage: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  // 3. Tentukan tanggal pembaruan nyata untuk rute berbasis konten dinamis
  const latestArticleUpdate = articles[0]?.updatedAt;
  const latestTripUpdate = trips[0]?.updatedAt;
  const latestContentUpdate =
    latestArticleUpdate && latestTripUpdate
      ? latestArticleUpdate > latestTripUpdate
        ? latestArticleUpdate
        : latestTripUpdate
      : latestTripUpdate || latestArticleUpdate;

  // 4. Halaman statis utama (tanpa lastModified dummy now, tanpa priority/changeFreq usang)
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      ...(latestContentUpdate ? { lastModified: latestContentUpdate } : {}),
    },
    {
      url: `${baseUrl}/packages`,
      ...(latestTripUpdate ? { lastModified: latestTripUpdate } : {}),
    },
    {
      url: `${baseUrl}/packages/one-day`,
      ...(latestTripUpdate ? { lastModified: latestTripUpdate } : {}),
    },
    {
      url: `${baseUrl}/packages/2d1n`,
      ...(latestTripUpdate ? { lastModified: latestTripUpdate } : {}),
    },
    {
      url: `${baseUrl}/packages/3d2n`,
      ...(latestTripUpdate ? { lastModified: latestTripUpdate } : {}),
    },
    {
      url: `${baseUrl}/packages/open-trip`,
      ...(latestTripUpdate ? { lastModified: latestTripUpdate } : {}),
    },
    {
      url: `${baseUrl}/destinasi`,
    },
    {
      url: `${baseUrl}/artikel`,
      ...(latestArticleUpdate ? { lastModified: latestArticleUpdate } : {}),
    },
    {
      url: `${baseUrl}/tentang-kami`,
    },
    {
      url: `${baseUrl}/contact`,
    },
  ];

  // 5. Halaman dinamis destinasi
  const destinationRoutes: MetadataRoute.Sitemap = DESTINATIONS.map((dest) => ({
    url: `${baseUrl}/destinasi/${dest.id}`,
    images: dest.image ? [dest.image] : undefined,
  }));

  // 6. Halaman dinamis trip dengan cover image
  const tripRoutes: MetadataRoute.Sitemap = trips.map((trip) => ({
    url: `${baseUrl}/trips/${trip.slug}`,
    lastModified: trip.updatedAt,
    images: trip.coverImage ? [trip.coverImage] : undefined,
  }));

  // 7. Halaman dinamis artikel dengan cover image
  const articleRoutes: MetadataRoute.Sitemap = articles.map((art) => ({
    url: `${baseUrl}/artikel/${art.slug}`,
    lastModified: art.updatedAt,
    images: art.coverImage ? [art.coverImage] : undefined,
  }));

  return [
    ...staticRoutes,
    ...destinationRoutes,
    ...tripRoutes,
    ...articleRoutes,
  ];
}
