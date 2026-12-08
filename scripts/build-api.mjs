// Bundles the Vercel functions in functions/ into self-contained ESM files in api/.
import { build } from "esbuild";
for (const f of ["sol", "actions/crash"]) {
  await build({
    entryPoints: [`functions/${f}.ts`],
    outfile: `api/${f}.js`,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    define: { "import.meta.env": "process.env" },
    banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url); if (process.env.BASE_RPC) process.env.VITE_BASE_RPC = process.env.BASE_RPC;" },
    logLevel: "warning",
  });
}
console.log("api bundled");
