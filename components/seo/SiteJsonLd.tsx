import {
  SITE_NAME,
  SITE_LEGAL_NAME,
  SITE_TAGLINE,
  BUSINESS_ADDRESS,
  getSiteUrl,
  getWhatsappNumber,
  jsonLdScript,
} from "@/lib/seo-config";

/**
 * Server Component untuk Structured Data level situs (Organization & WebSite).
 * Dipasang hanya di Beranda (app/page.tsx) tanpa elemen visual apa pun.
 */
export function SiteJsonLd() {
  const baseUrl = getSiteUrl();
  const phone = getWhatsappNumber();

  const organization = {
    "@type": "TravelAgency",
    "@id": `${baseUrl}/#organization`,
    name: SITE_NAME,
    legalName: SITE_LEGAL_NAME,
    url: baseUrl,
    description: SITE_TAGLINE,
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS_ADDRESS.streetAddress,
      addressLocality: BUSINESS_ADDRESS.addressLocality,
      addressRegion: BUSINESS_ADDRESS.addressRegion,
      postalCode: BUSINESS_ADDRESS.postalCode,
      addressCountry: BUSINESS_ADDRESS.addressCountry,
    },
    areaServed: {
      "@type": "AdministrativeArea",
      name: "Banyuwangi, Jawa Timur, Indonesia",
    },
    ...(phone ? { telephone: `+${phone}` } : {}),
  };

  const webSite = {
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    url: baseUrl,
    name: SITE_NAME,
    inLanguage: "id-ID",
    publisher: {
      "@id": `${baseUrl}/#organization`,
    },
  };

  const graph = {
    "@context": "https://schema.org",
    "@graph": [organization, webSite],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }}
    />
  );
}
