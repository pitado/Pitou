import type { Metadata } from "next";
import InviteForm from "./InviteForm";
import "../../app.css";

export const metadata: Metadata = {
  title: { absolute: "Convite para a equipe · Pitou" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return <InviteForm token={(await params).token} />;
}
