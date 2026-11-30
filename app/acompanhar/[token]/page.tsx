import type { Metadata } from "next";
import Tracking from "./Tracking";
import { trackingOgImage } from "../../../lib/seo";
import "../../app.css";

export const metadata: Metadata = {
  title: { absolute: "Acompanhe sua entrega · Pitou" },
  description: "Acompanhe o trajeto do seu pedido em tempo real, sem baixar aplicativo.",
  openGraph: { type: "website", siteName: "Pitou", locale: "pt_BR", title: "Acompanhe sua entrega · Pitou", description: "Veja o trajeto do seu pedido em tempo real.", images: [trackingOgImage] },
  twitter: { card: "summary_large_image", title: "Acompanhe sua entrega · Pitou", description: "Veja o trajeto do seu pedido em tempo real.", images: [trackingOgImage.url] },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  return <Tracking token={(await params).token} />;
}
