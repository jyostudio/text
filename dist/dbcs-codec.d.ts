/**
 * 多字节编码映射表的块格式。每个块为 `[起始槽位, 字符序列或跳过的槽位数, ...]`。
 */
export type ChunkTable = (string | number)[][];
/**
 * 双字节编码的查询表配置。
 */
export interface DbcsTable {
    /** 单字节槽位（256 项）。 */
    single: (string | undefined)[];
    /** 双字节槽位（按行优先展开）。 */
    slots: (string | undefined)[];
    /** 每行的列数。 */
    columns: number;
    /**
     * 将首字节转换为行号。
     * @param byte 首字节。
     * @returns 行号；不是双字节首字节时返回 -1。
     */
    leadIndex(byte: number): number;
    /**
     * 将尾字节转换为列号。
     * @param byte 尾字节。
     * @returns 列号；不是合法尾字节时返回 -1。
     */
    trailIndex(byte: number): number;
}
/**
 * 展开块格式的映射表。
 * @param chunks 块格式映射。
 * @param total 总槽位数。
 * @param extras 额外的单槽位映射。
 * @returns 槽位数组。
 */
export declare function buildSlots(chunks: ChunkTable, total: number, extras?: [number, string][]): (string | undefined)[];
/**
 * 根据解码槽位构建编码映射。
 * @param slots 解码槽位。
 * @param pack 将槽位索引打包为字节序列的函数。
 * @param overrides 优先的编码映射。
 * @param initial 可选的已有映射。
 * @returns Unicode 字符串到打包字节的映射。
 */
export declare function buildEncodeMap(slots: (string | undefined)[], pack: (index: number) => number, overrides?: [string, number][], initial?: Map<string, number>): Map<string, number>;
/**
 * 按编码映射将字符串编码为字节数组。无法编码的字符替换为 `?`。
 * @param text 待编码的字符串。
 * @param map Unicode 字符串到打包字节的映射。
 * @param maxBytesPerChar 每个 UTF-16 码元允许的最大字节数。
 * @returns 编码后的字节数组。
 */
export declare function encodeWithMap(text: string, map: Map<string, number>, maxBytesPerChar: number): Uint8Array;
/**
 * 将字符串中的 UTF-16 码元追加到输出数组。
 * @param units 输出码元数组。
 * @param value 待追加的字符串。
 */
export declare function appendUnits(units: number[], value: string): void;
/**
 * 按双字节编码表解码字节序列。非法序列替换为 U+FFFD。
 * @param bytes 源字节数组。
 * @param start 起始字节位置。
 * @param count 要解码的字节数。
 * @param table 双字节查询表。
 * @returns 解码后的字符串。
 */
export declare function decodeDbcs(bytes: Uint8Array, start: number, count: number, table: DbcsTable): string;
//# sourceMappingURL=dbcs-codec.d.ts.map