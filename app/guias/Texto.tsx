import type { ReactNode } from "react";

/**
 * Converte a marcação simples dos guias em elementos:
 * **negrito** e [texto](/caminho). Links externos abrem em nova aba; internos não.
 */
export default function Texto({ children }: { children: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(children))) {
    if (m.index > last) out.push(children.slice(last, m.index));
    if (m[1]) out.push(<strong key={i++}>{m[1]}</strong>);
    else {
      const href = m[3];
      const externo = /^https?:/.test(href);
      out.push(<a key={i++} href={href} {...(externo ? { target: "_blank", rel: "noopener" } : {})}>{m[2]}</a>);
    }
    last = m.index + m[0].length;
  }
  if (last < children.length) out.push(children.slice(last));
  return <>{out}</>;
}

/** Remove a marcação, para usar em dados estruturados e metadados. */
export function textoPuro(s: string): string {
  return s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
}
