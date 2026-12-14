import "./globals.css";
import type { Metadata } from "next";
import { UnifiedHeader } from "../components/unified-header";
import { GoogleAnalytics } from "../components/GoogleAnalytics";
import GlobalStickyBottomNav from "../components/GlobalStickyBottomNav";
import { OrganizationSchema, WebSiteSchema, DatasetSchema } from "../components/StructuredData";
import { getMetadataBase, generateOgImageUrl } from "@/lib/ogUtils";
import { fetchCenterCount, fetchStatAndDistrictCounts } from "@/lib/strapiClient";
import { ThemeProvider } from "@/components/ThemeProvider";
import { BK_THEME_STORAGE_KEY, themeMigrationScript } from "@/lib/theme-key";
import { Footer } from "@/components/Footer";
import { CentersChrome } from "@/components/CentersChrome";
import { notoSans } from "@/lib/fonts";

const GA_ID = "G-CSYYGVHXN0";

async function getHomeMetadata() {
  const [totalCenters, { districtCount: totalDistricts }] = await Promise.all([
    fetchCenterCount(),
    fetchStatAndDistrictCounts(),
  ]);

  return {
    totalCenters,
    totalDistricts,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const stats = await getHomeMetadata();
  const title = "Brahma Kumaris - Rajyog Meditation Center Locator";
  const centers = stats.totalCenters.toLocaleString("en-IN");
  const districts = stats.totalDistricts.toLocaleString("en-IN");
  // Nepal's "districts" are mostly towns, hence "districts and localities".
  // No state count: Strapi's state list mixes Indian states, UTs and Nepal provinces.
  const description = `Find your nearest of ${centers} Brahma Kumaris Rajyog Meditation Centers in ${districts} districts and localities of India and Nepal. Present in 130+ countries. Free classes.`;

  return {
    metadataBase: getMetadataBase(),
    title,
    description,
    keywords: `Brahma Kumaris, meditation, center locator, ${centers} meditation centers, ${districts} districts and localities, Nearby Meditation Centers, Brahma Kumaris Rajyog Meditation Centers, Learn Meditation, Om Shanti, Seva Kendra, 7 day courses, meditation retreats, India, Nepal`,
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    alternates: {
      canonical: "https://www.brahmakumaris.com/centers",
    },
    openGraph: {
      type: "website",
      locale: "en_US",
      url: "https://www.brahmakumaris.com/centers",
      siteName: "Brahma Kumaris Centers",
      title,
      description,
      images: [
        {
          url: generateOgImageUrl({
            title: "Find a meditation center near you",
            type: "home",
            subtitle: "India and Nepal",
            stats: [
              { value: stats.totalCenters, label: "centers" },
              { value: stats.totalDistricts, label: "districts & localities" },
            ],
          }),
          width: 1200,
          height: 630,
          alt: "Brahma Kumaris Centers",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [
        generateOgImageUrl({
          title: "Brahma Kumaris Centers",
          description: `${stats.totalCenters} Centers across India and Nepal`,
          type: "home",
        }),
      ],
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { totalCenters } = await getHomeMetadata();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="preconnect" href="https://maps.googleapis.com" />
        <link rel="preconnect" href="https://maps.gstatic.com" crossOrigin="anonymous" />
        <OrganizationSchema />
        <WebSiteSchema />
        <DatasetSchema totalCenters={totalCenters} />
        {/* One theme key for every brahmakumaris.com app; carry over the old one once */}
        <script dangerouslySetInnerHTML={{ __html: themeMigrationScript("bk-centers-theme") }} />
      </head>
      <body className={`${notoSans.className} ${notoSans.variable} bg-neutral-50 dark:bg-neutral-900 transition-colors duration-300`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey={BK_THEME_STORAGE_KEY}>
          <CentersChrome
            header={<UnifiedHeader />}
            footer={<Footer />}
            bottomNav={<GlobalStickyBottomNav />}
          >
            {children}
          </CentersChrome>
        </ThemeProvider>
        <GoogleAnalytics gaId={GA_ID} />
      </body>
    </html>
  );
}
