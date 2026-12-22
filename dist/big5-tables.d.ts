/**
 * 由 Python 标准库 big5、cp950、big5hkscs 编解码器生成的 Big5 家族映射表。
 * CP950 表以 cp950 为主映射，并在 cp950 未定义的槽位回退到 big5hkscs。
 * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。
 */
export type ChunkTable = (string | number)[][];
export declare const BIG5_CLASSIC_CHUNKS: (string | number)[][];
export declare const BIG5_CLASSIC_EXTRAS: [number, string][];
export declare const BIG5_CLASSIC_OVERRIDES: [string, number][];
export declare const CP950_CHUNKS: (string | number)[][];
export declare const CP950_EXTRAS: [number, string][];
export declare const CP950_OVERRIDES: [string, number][];
export declare const BIG5_HKSCS_CHUNKS: (string | number)[][];
export declare const BIG5_HKSCS_EXTRAS: [number, string][];
export declare const BIG5_HKSCS_OVERRIDES: [string, number][];
