import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./bridge-surface.css";
import { BridgeLocaleProvider } from "@/components/i18n/BridgeLocaleProvider";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

/**
 * Accept only a well-formed absolute URL. A malformed NEXT_PUBLIC_APP_URL (e.g. a pasted
 * placeholder like "https://<your-service>.onrender.com") used to crash the build inside
 * `new URL(...)` during page-data collection; we fall back to localhost and log a warning.
 */
function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return "http://localhost:3000";
  try {
    return new URL(raw).toString().replace(/\/$/, "");
  } catch {
    console.warn(
      `[bridge] NEXT_PUBLIC_APP_URL is not a valid URL ("${raw}"). Falling back to http://localhost:3000 for metadata.`
    );
    return "http://localhost:3000";
  }
}

const siteUrl = resolveSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Bridge: solve the problem together",
    template: "%s · Bridge",
  },
  description:
    "An AI mediator that helps partners, families and coworkers solve a problem and reach a resolution. Each person talks to Bridge privately first.",
  openGraph: {
    title: "Bridge: solve the problem together",
    description:
      "Bridge listens to each of you privately, helps you understand each other, and guides you toward an agreement you can both live with.",
    url: "/",
    siteName: "Bridge",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Bridge: solve the problem together",
    description:
      "An AI mediator that helps partners, families and coworkers solve a problem and reach a resolution.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      {/* Fallback if Tailwind/CSS chunks fail to load (e.g. broken .next cache) */}
      <body
        className="font-sans antialiased"
        style={{
          margin: 0,
          background: "#f7f8fa",
          color: "#111827",
          fontFamily: "var(--font-sans), system-ui, sans-serif",
        }}
      >
        <BridgeLocaleProvider>{children}</BridgeLocaleProvider>
      </body>
    </html>
  );
}
