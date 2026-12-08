import { defineConfig, loadEnv, type Plugin } from "vite";
import { readFileSync, existsSync } from "fs";
import { homedir } from "os";

// Dev only: serve the Vercel functions in /api through Vite, so the faucet and Blink work locally.
function devApi(): Plugin {
  return {
    name: "dev-api",
    configureServer(server) {
      const env = loadEnv("development", "app", "");
      const key = homedir() + "/.config/solana/parachute-faucet.json";
      (globalThis as any).__DEV_ENV = { VITE_BASE_RPC: env.VITE_BASE_RPC, FAUCET_SECRET: existsSync(key) ? readFileSync(key, "utf8") : "" };
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([\w/]+)/);
        if (!m) return next();
        let body = "";
        for await (const c of req) body += c;
        (req as any).body = body ? JSON.parse(body) : {};
        const r: any = res;
        r.status = (n: number) => ((res.statusCode = n), r);
        r.json = (o: unknown) => res.end(JSON.stringify(o));
        try {
          const mod = await server.ssrLoadModule(`/../functions/${m[1]}.ts`);
          await mod.default(req, r);
        } catch (e: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e?.message }));
        }
      });
    },
  };
}
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  root: "app",
  publicDir: "public",
  plugins: [devApi(), react(), nodePolyfills({ include: ["buffer", "crypto", "stream", "util", "process"], globals: { Buffer: true, process: true } })],
  build: { outDir: "../dist", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 4000 },
  optimizeDeps: { esbuildOptions: { target: "es2022" } },
});
