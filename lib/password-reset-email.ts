// Transactional e-mail: table-based HTML, inline styles and static PNG assets for Gmail/Outlook.
// The reset link is server-generated; escape it before inserting into HTML.
const base = "https://pitou.com.br";
const instagram = "https://www.instagram.com/pitou.com.br/";
const escapeHtml = (s: string) => s.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

export function passwordResetEmail(link: string) {
  const href = escapeHtml(link);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>Redefina sua senha no Pitou</title>
<style>
@media only screen and (max-width:520px) {
  .outer {padding:12px 6px !important;} .pad {padding:22px 18px !important;}
  .headline {font-size:30px !important;line-height:1.12 !important;}
  .hero-art {width:116px !important;max-width:116px !important;}
  .tag {font-size:11px !important;} .button {font-size:16px !important;}
}
</style></head>
<body style="margin:0;padding:0;background:#080a10;color:#f3f5fa;font-family:Figtree,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Crie uma nova senha para sua conta. O link expira em 30 minutos.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#080a10" style="background:#080a10;background-image:linear-gradient(#080a10,#080a10);">
<tr><td class="outer" align="center" style="padding:28px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#11141b" style="max-width:620px;border:1px solid #303642;border-radius:22px;background:#11141b;background-image:linear-gradient(#11141b,#11141b);">
<tr><td class="pad" style="padding:30px 32px 22px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td><a href="${base}" style="text-decoration:none;"><img src="${base}/email/p-symbol-v1.png" width="48" height="48" alt="Pitou" style="display:block;border:0;"></a></td>
<td class="tag" align="right" style="font-size:14px;color:#c7cedf;">Entregas sob controle</td>
</tr></table>
</td></tr>
<tr><td class="pad" style="padding:8px 32px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="middle" style="width:60%;">
<h1 class="headline" style="font-family:Sora,Arial,sans-serif;font-size:42px;line-height:1.12;margin:0 0 18px;font-weight:700;letter-spacing:-1.2px;color:#f3f5fa;">Redefina<br><span style="color:#c3ea5c;">sua senha</span></h1>
<p style="margin:0;color:#e1e5ef;font-size:16px;line-height:1.5;">Você solicitou a recuperação de senha no Pitou.</p>
</td><td align="right" valign="middle" style="width:40%;"><img class="hero-art" src="${base}/email/reset-art-v1.png" width="210" alt="" style="display:block;width:100%;max-width:210px;height:auto;border:0;"></td>
</tr></table>
</td></tr>
<tr><td align="center" class="pad" style="padding:0 32px 25px;">
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:370px;"><tr><td align="center" bgcolor="#c3ea5c" style="background:#c3ea5c;background-image:linear-gradient(#c3ea5c,#c3ea5c);border-radius:13px;">
<a class="button" href="${href}" style="display:block;padding:17px 16px;color:#10140b;text-decoration:none;font-size:19px;line-height:24px;font-weight:700;border-radius:13px;"><span style="color:#10140b;">Criar nova senha &nbsp;→</span></a>
</td></tr></table>
</td></tr>
<tr><td class="pad" style="padding:0 32px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#1a1e25" style="border:1px solid #303642;border-radius:13px;background:#1a1e25;"><tr>
<td width="38" valign="top" style="padding:16px 0 16px 14px;"><img src="${base}/email/clock-v1.png" width="24" height="24" alt="" style="display:block;border:0;"></td>
<td style="padding:14px 14px 14px 8px;font-size:14px;line-height:1.6;color:#c7cedf;"><strong style="color:#f3f5fa;">O link expira em 30 minutos.</strong><br>Se você não solicitou essa alteração, apenas ignore este e-mail.</td>
</tr></table>
</td></tr>
<tr><td class="pad" style="padding:0 32px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #303642;"><tr>
<td style="padding:20px 12px 0 0;color:#c7cedf;font-size:13px;line-height:1.5;">Gestão de entregas, rastreio em tempo real<br>e mais controle para o seu negócio.</td>
<td align="right" valign="middle" style="padding-top:20px;"><a href="${instagram}" aria-label="Instagram do Pitou" style="display:inline-block;"><img src="${base}/email/instagram-v1.png" width="27" height="27" alt="Instagram" style="display:block;border:0;"></a></td>
</tr></table></td></tr>
</table>
</td></tr></table></body></html>`;
}
