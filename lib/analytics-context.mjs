const pages = new Map([["/", "Início"], ["/demo", "Demonstração"], ["/entrar", "Entrar"], ["/painel", "Painel"], ["/guias", "Guias"]]);
const sources = new Set(["whatsapp", "instagram", "facebook", "threads", "x", "telegram", "linkedin", "youtube", "tiktok", "google"]);
const mediums = new Set(["social", "organic", "referral", "messaging"]);
const campaigns = new Set(["pitou", "divulgacao", "lancamento", "organico"]);
export function analyticsContext(href, referrer) {
  const url = new URL(href);
  const path = pages.has(url.pathname) ? url.pathname : "/outras-paginas";
  const fields = { page_title: pages.get(path) || "Outras páginas", page_location: "https://pitou.com.br" + path, page_referrer: "" };
  // Only recognized traffic sources and editorial campaign labels can leave the site.
  if (referrer) {
    try {
      const host = new URL(referrer).hostname;
      if (/^(?:[a-z]+\.)*(?:google\.com(?:\.br)?|instagram\.com|facebook\.com|t\.co|whatsapp\.com|t\.me|threads\.net|linkedin\.com|youtube\.com|tiktok\.com)$/.test(host))
        fields.page_referrer = "https://" + host.split(".").slice(host.endsWith(".com.br") ? -3 : -2).join(".") + "/";
    } catch {}
  }
  for (const [key, allowed] of [["source", sources], ["medium", mediums], ["campaign", campaigns]]) {
    const value = url.searchParams.get("utm_" + key)?.toLowerCase();
    if (allowed.has(value)) fields[key === "campaign" ? "campaign_name" : "campaign_" + key] = value;
  }
  return fields;
}
