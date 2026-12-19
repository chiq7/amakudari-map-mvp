import type { Metadata } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import AnalyticsListener from "@/components/AnalyticsListener";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { SHARE_IMAGE } from "@/lib/seo";
import "./globals.css";
import AdSlot from "@/components/AdSlot";

const title = "天下りマップ";
const description =
  "政府・各省庁等が公表する再就職情報を、人・法人・省庁のつながりからたどるデータベースです。";
const ADSENSE_CLIENT_ID = "ca-pub-3079010919771931";
const googleSiteVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
const bingSiteVerification =
  process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim() ||
  "56A1E990442CE3EE07E46DFCAD5558BD";

export const metadata: Metadata = {
  metadataBase: new URL("https://amakudari.jp"),
  title: {
    default: title,
    template: `%s | ${title}`,
  },
  description,
  applicationName: title,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: "/",
    siteName: title,
    title,
    description,
    images: [{ url: SHARE_IMAGE, width: 1200, height: 630, alt: title }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [SHARE_IMAGE],
  },
  icons: {
    icon: [{ url: "/brand-icon-96.png", type: "image/png", sizes: "96x96" }, { url: "/brand-icon-192.png", type: "image/png", sizes: "192x192" }],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  verification: {
    google: googleSiteVerification || undefined,
    other: bingSiteVerification ? { "msvalidate.01": bingSiteVerification } : undefined,
  },
  other: {
    "google-adsense-account": ADSENSE_CLIENT_ID,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const googleAnalyticsId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
  const isVercel = process.env.VERCEL === "1";

  return (
    <html lang="ja" data-scroll-behavior="smooth">
      <head>
        {/* 動きの前提。スクリプトが動かない環境では区画を隠さない */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {/* AdSense の自動広告。置く場所と量は AdSense の管理画面で決める */}
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-screen flex-col overflow-x-hidden bg-background text-on-background antialiased">
        <AnalyticsListener />
        <SiteHeader />
        <main className="mx-auto w-full max-w-[1280px] flex-grow px-4 py-8 md:px-8 md:py-12">
          {children}
        </main>
        <AdSlot className="mx-auto w-full max-w-[1280px] px-4 pb-8 md:px-8" />
        <SiteFooter />
        {isVercel ? <Analytics /> : null}
        {isVercel ? <SpeedInsights /> : null}
      </body>
      {googleAnalyticsId ? <GoogleAnalytics gaId={googleAnalyticsId} /> : null}
    </html>
  );
}
