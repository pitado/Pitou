import { fontHref, type Theme } from "../../lib/brand";

/** Carrega do Google Fonts a fonte escolhida na aba "Sua marca" (nada quando é a fonte do Pitou). */
export default function BrandFont({ theme }: { theme?: Theme | null }) {
  const href = fontHref(theme);
  return href ? <link rel="stylesheet" href={href} precedence="default" /> : null;
}
