import type { Metadata } from "next";
import ResetForm from "./ResetForm";
import "../app.css";
export const metadata: Metadata = { title:"Recuperar senha", robots:{ index:false, follow:false }, referrer:"no-referrer" };
export default function Page() { return <ResetForm />; }
