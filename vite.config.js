import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createRegistrationMiddleware } from './server/registrationApi.js';
import { createFanpageFeedService } from './server/fanpageFeed.js';

/**
 * Downlevel Tailwind v4 CSS (oklch, oklab, color-mix, media query ranges) to Chromium 100+
 * so vMix Browser Input (CEF v103) renders 100% of colors, glass opacity, borders, and layouts identically.
 */
function createChromium103CompatCssPlugin() {
  return {
    name: 'chromium-103-css-compat',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_options, bundle) {
      let transform;
      try {
        ({ transform } = await import('lightningcss'));
      } catch {
        return;
      }
      const targets = { chrome: 100 << 16, safari: (15 << 16) | (4 << 8) };
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !asset.fileName.endsWith('.css')) continue;
        let css = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8');

        // Pass 1: Convert all static oklch(...) and oklab(...) declarations to sRGB hex/rgb
        css = Buffer.from(
          transform({
            filename: asset.fileName,
            code: Buffer.from(css, 'utf8'),
            targets,
            minify: false,
          }).code
        ).toString('utf8');

        // Collect resolved --color-* custom properties so color-mix(in oklab, var(--color-x) P%, transparent)
        // can be statically evaluated to rgba(...) for Chromium 103 (which lacks color-mix())
        const colorVars = new Map();
        for (const m of css.matchAll(/(--color-[a-z0-9-]+)\s*:\s*([^;}{]+);/gi)) {
          const val = m[2].trim();
          if (val && !val.includes('var(')) colorVars.set(m[1], val);
        }
        if (colorVars.size > 0) {
          css = css.replace(/color-mix\(\s*in\s+(?:oklab|oklch|srgb)\s*,\s*var\((--color-[a-z0-9-]+)\)\s+([0-9.]+%)\s*,\s*transparent\s*\)/gi, (full, varName, pct) => {
            const resolved = colorVars.get(varName);
            return resolved ? `color-mix(in srgb, ${resolved} ${pct}, transparent)` : full;
          });
        }
        // Normalize any remaining color-mix(in oklab, <literal> ...) to srgb so LightningCSS resolves to rgba()
        css = css.replace(/color-mix\(\s*in\s+(?:oklab|oklch)\s*,/gi, 'color-mix(in srgb,');

        // Pass 2: Evaluate all color-mix(in srgb, <literal>, transparent) to pure rgba() & minify for Chrome 100
        const out = transform({
          filename: asset.fileName,
          code: Buffer.from(css, 'utf8'),
          targets,
          minify: true,
        });
        asset.source = Buffer.from(out.code).toString('utf8');
      }
    },
  };
}

export function createTedxRegistrationPlugin(options) {
  let middleware;
  let fanpageFeed;
  const attach = (server) => {
    middleware ??= createRegistrationMiddleware(options);
    fanpageFeed ??= createFanpageFeedService();
    server.middlewares.use(middleware);
    server.middlewares.use((req, res, next) => {
      fanpageFeed.handleRequest(req, res).then((handled) => {
        if (!handled) next();
      }).catch(next);
    });
  };

  return {
    name: 'tedx-registration-api',
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    createChromium103CompatCssPlugin(),
    createTedxRegistrationPlugin(),
  ],
  build: {
    target: 'chrome100',
    cssTarget: 'chrome100',
  },
  server: {
    port: 3000,
    open: false,
  },
});
