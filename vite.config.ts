import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

function spatialSplatMimePlugin(): Plugin {
  const applyMimeHeader = (
    reqUrl: string | undefined,
    res: { setHeader: (name: string, value: string) => void },
  ) => {
    if (!reqUrl) return;
    const cleanPath = reqUrl.split("?")[0].toLowerCase();
    if (
      cleanPath.endsWith(".sog") ||
      cleanPath.endsWith(".spz") ||
      cleanPath.endsWith(".ply") ||
      cleanPath.endsWith(".splat") ||
      cleanPath.endsWith(".ksplat") ||
      cleanPath.endsWith(".bin")
    ) {
      res.setHeader("Content-Type", "application/octet-stream");
    }
  };

  return {
    name: "spatial-splat-mime",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        applyMimeHeader(req.url, res);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        applyMimeHeader(req.url, res);
        next();
      });
    },
  };
}

function disableViteClientHmrSocketPlugin(): Plugin {
  let hmrDisabled = false;
  return {
    name: "disable-vite-client-hmr-socket",
    apply: "serve",
    enforce: "post",
    configResolved(config) {
      hmrDisabled = config.server.hmr === false || config.server.ws === false;
    },
    transform(code, id) {
      if (!hmrDisabled) return null;
      const cleanId = id.split("?")[0].replace(/\\/g, "/");
      if (!cleanId.endsWith("/vite/dist/client/client.mjs")) return null;
      if (!code.includes("transport.connect(")) return null;
      return {
        code: code.replace(
          "transport.connect(createHMRHandler(handleMessage));",
          "/* HMR disabled: skipped transport.connect */",
        ),
        map: null,
      };
    },
  };
}

export default defineConfig({
  plugins: [
    disableViteClientHmrSocketPlugin(),
    spatialSplatMimePlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "apple-touch-icon.png",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
        "images/*.png",
      ],
      manifest: {
        id: "/",
        name: "云上梵境",
        short_name: "云上梵境",
        description:
          "面向全球用户的中国传统宗教文化与古建筑探索空间，支持经典阅读、诵经静心与共修体验。",
        theme_color: "#922e25",
        background_color: "#f6f0e5",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "gstatic-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    hmr: false,
    ws: false,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
});
