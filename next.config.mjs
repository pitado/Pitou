/** @type {import("next").NextConfig} */
const nextConfig = {
  async headers() {
    // Reforço do noindex nas áreas privadas, mesmo para respostas que não passam pelo layout.
    const privateHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ] },
      ...["/entrar", "/painel", "/painel/:path*", "/acompanhar/:path*", "/entregador/:path*", "/convite/:path*", "/api/:path*"].map(source => ({ source, headers: privateHeaders })),
    ];
  },
  async redirects() {
    return [
      {
        // Endereço canônico sem "www".
        source: "/:path*",
        has: [{ type: "host", value: "www.pitou.com.br" }],
        destination: "https://pitou.com.br/:path*",
        permanent: true,
      },
    ];
  },
};
export default nextConfig;
