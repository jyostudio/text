import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import overloadPlugin from "@jyostudio/overload/esbuild";

const root = path.dirname(fileURLToPath(import.meta.url));

await rm(path.join(root, "dist"), { recursive: true, force: true });

let report;
await build({
    absWorkingDir: root,
    entryPoints: {
        index: "src/index.ts",
        "encoding-info": "src/encoding-info.ts",
        encoding: "src/encoding.ts",
        "ascii-encoding": "src/ascii-encoding.ts",
        "utf8-encoding": "src/utf8-encoding.ts",
        "unicode-encoding": "src/unicode-encoding.ts",
        "utf32-encoding": "src/utf32-encoding.ts",
        "utf7-encoding": "src/utf7-encoding.ts",
        "gb18030-encoding": "src/gb18030-encoding.ts",
        "gbk-encoding": "src/gbk-encoding.ts",
        "gb2312-encoding": "src/gb2312-encoding.ts",
        "big5-encoding": "src/big5-encoding.ts",
        "shift-jis-encoding": "src/shift-jis-encoding.ts",
        "euc-jp-encoding": "src/euc-jp-encoding.ts",
        "iso-2022-jp-encoding": "src/iso-2022-jp-encoding.ts",
        "euc-kr-encoding": "src/euc-kr-encoding.ts",
        "hz-gb2312-encoding": "src/hz-gb2312-encoding.ts",
        "iso-2022-kr-encoding": "src/iso-2022-kr-encoding.ts",
        "euc-tw-encoding": "src/euc-tw-encoding.ts",
        "iso-2022-cn-encoding": "src/iso-2022-cn-encoding.ts",
        "legacy-multibyte-encodings": "src/legacy-multibyte-encodings.ts",
        "ebcdic-dbcs-encodings": "src/ebcdic-dbcs-encodings.ts",
        "sbcs-encodings": "src/sbcs-encodings.ts",
        "encoding-detector": "src/encoding-detector.ts",
        "string-builder": "src/string-builder.ts"
    },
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
