import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import overloadPlugin from "@jyostudio/overload/esbuild";

const root = path.dirname(fileURLToPath(import.meta.url));

await rm(path.join(root, "dist"), { recursive: true, force: true });

const sourceEntries = (await readdir(path.join(root, "src")))
    .filter((name) => name.endsWith(".ts"))
    .sort();
const entryPoints = Object.fromEntries(
    sourceEntries.map((name) => [name.slice(0, -3), `src/${name}`])
);

let report;
await build({
    absWorkingDir: root,
    entryPoints,
    outdir: "dist",
    bundle: true,
    splitting: true,
    format: "esm",
    target: "es2015",
    minify: true,
    entryNames: "[name]",
    chunkNames: "chunks/[name]-[hash]",
    logLevel: "info",
    plugins: [
        overloadPlugin({
            include: /[\\/]src[\\/]/,
            onReport(value) {
                report = value;
            }
        })
    ]
});

console.log("overload AOT:", JSON.stringify(report));

if (!report || report.declarations === 0) {
    throw new Error("overload AOT 未识别到任何重载声明，请检查构建配置。");
}
