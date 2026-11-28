import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Evita que el bundler reescriba rutas internas de `highs` y conserva la carga WASM en Node.js
  serverExternalPackages: ["highs"],
  // Garantiza que `highs.wasm` (~3.9 MB) se incluya en el Output File Tracing de Vercel
  outputFileTracingIncludes: {
    "/api/optimizar": ["./node_modules/highs/build/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
