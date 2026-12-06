import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import PitouAnalytics from "./components/PitouAnalytics";
import localFont from "next/font/local";
import "./style.css";
import { ogImage, siteDescription, siteName, siteTitle, siteUrl } from "../lib/seo";

// Tipografia da marca: Sora nos títulos e Figtree no texto.
// Arquivos dentro do projeto (app/fonts, licença OFL): o build não depende de baixar nada do Google Fonts.
const sora = localFont({
  src: [
    { path: "./fonts/Sora_500Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/Sora_600SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/Sora_700Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-display",
  display: "swap",
  fallback: ["Figtree", "system-ui", "sans-serif"],
});
const figtree = localFont({
  src: [
    { path: "./fonts/Figtree_400Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/Figtree_500Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/Figtree_600SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/Figtree_700Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-body",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: siteTitle, template: "%s · Pitou" },
  description: siteDescription,
  applicationName: siteName,
  icons: { icon: { url: "/favicon.png", type: "image/png", sizes: "96x96" } },
  openGraph: {
    type: "website",
    siteName,
    locale: "pt_BR",
    url: siteUrl,
    title: siteTitle,
    description: siteDescription,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", title: siteTitle, description: siteDescription, images: [ogImage.url] },
  // Páginas públicas ficam visíveis aos buscadores; painel, login e links de entrega marcam noindex nas próprias páginas.
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#080A10" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="pt-BR" suppressHydrationWarning className={`${sora.variable} ${figtree.variable}`}><body>
    {/* Dentro do app Android do Pitou: ajustes de visual de app (ver app.css, "pt-in-app"). */}
    <script dangerouslySetInnerHTML={{ __html: "if(/PitouAndroid/.test(navigator.userAgent))document.documentElement.classList.add('pt-in-app')" }} />
    {children}<PitouAnalytics /></body></html>;
}
