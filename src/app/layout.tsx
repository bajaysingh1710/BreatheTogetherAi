import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";

export const viewport: Viewport = {
  themeColor: "#14532d",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default:
      "BreatheTogether AI — Live Air Quality, Fog Visibility & Community Action",
    template: "%s | BreatheTogether AI",
  },
  description:
    "Track live air quality (AQI, PM2.5, PM10) and fog visibility separately, compare safer routes, coordinate verified community actions, and get data-grounded Breathe AI guidance.",
  keywords: [
    "air quality monitoring",
    "AQI map",
    "fog visibility alerts",
    "safer route comparison",
    "community environmental action",
    "BreatheTogether AI",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    siteName: "BreatheTogether AI",
    title:
      "BreatheTogether AI — Live Air Quality, Fog Visibility & Community Action",
    description:
      "GenAI-powered environmental intelligence, safety-first route comparison, verified community coordination, and transparent impact tracking.",
    url: "/",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "BreatheTogether AI — Environmental Intelligence & Community Action",
    description:
      "Real-time AQI & fog layers, safer route comparisons, grounded AI guidance, and transparent community impact.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "BreatheTogether AI",
  applicationCategory: "EnvironmentalApplication",
  operatingSystem: "Web",
  description:
    "Environmental intelligence platform combining live air quality and fog visibility maps, safety-first route comparisons, verified community coordination, and data-grounded AI guidance.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f5f8f5] text-[#122117]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#14532d] focus:px-4 focus:py-2 focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
      </body>
    </html>
  );
}
