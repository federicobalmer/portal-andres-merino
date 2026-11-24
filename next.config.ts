import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      ...['/ventas', '/interno', '/charla'].map(source => ({ source, destination: '/campana-finalizada', permanent: false })),
      {
        // Todo lo que entre por el dominio viejo "sorteos" va a "portal"
        source: "/:path*",
        has: [{ type: "host", value: "sorteos.andresmerino.com.ar" }],
        destination: "https://portal.andresmerino.com.ar/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
