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
export function buildSlots(chunks: ChunkTable, total: number, extras?: [number, string][]): (string | undefined)[] {
    const slots: (string | undefined)[] = new Array(total);
    for (const chunk of chunks) {
        let index = chunk[0] as number;
        for (let p = 1; p < chunk.length; p++) {
            const part = chunk[p];
            if (typeof part === "number") {
                index += part;
            } else {
                for (const ch of part) {
                    slots[index++] = ch;
                }
            }
        }
    }
    if (extras !== undefined) {
        for (const [index, value] of extras) {
            slots[index] = value;
        }
    }
    return slots;
}

/**
 * 根据解码槽位构建编码映射。
 * @param slots 解码槽位。
 * @param pack 将槽位索引打包为字节序列的函数。
 * @param overrides 优先的编码映射。
 * @param initial 可选的已有映射。
 * @returns Unicode 字符串到打包字节的映射。
 */
export function buildEncodeMap(
    slots: (string | undefined)[],
    pack: (index: number) => number,
    overrides?: [string, number][],
    initial?: Map<string, number>
): Map<string, number> {
    const map = initial ?? new Map<string, number>();
    for (let i = 0; i < slots.length; i++) {
        const value = slots[i];
        if (value !== undefined && !map.has(value)) {
            map.set(value, pack(i));
        }
    }
    if (overrides !== undefined) {
        for (const [value, code] of overrides) {
            map.set(value, code);
        }
    }
    return map;
}

/**
 * 按编码映射将字符串编码为字节数组。无法编码的字符替换为 `?`。
 * @param text 待编码的字符串。
 * @param map Unicode 字符串到打包字节的映射。
 * @param maxBytesPerChar 每个 UTF-16 码元允许的最大字节数。
 * @returns 编码后的字节数组。
 */
export function encodeWithMap(text: string, map: Map<string, number>, maxBytesPerChar: number): Uint8Array {
    const out = new Uint8Array(text.length * maxBytesPerChar);
    let pos = 0;
    for (let i = 0; i < text.length;) {
        const codePoint = text.codePointAt(i) as number;
        const ch = codePoint > 0xFFFF ? text.slice(i, i + 2) : text[i];
        i += codePoint > 0xFFFF ? 2 : 1;
        const code = map.get(ch);
        if (code === undefined) {
            out[pos++] = 0x3F;
        } else if (code > 0xFFFF) {
            out[pos++] = (code >>> 16) & 0xFF;
            out[pos++] = (code >>> 8) & 0xFF;
            out[pos++] = code & 0xFF;
        } else if (code > 0xFF) {
            out[pos++] = (code >>> 8) & 0xFF;
            out[pos++] = code & 0xFF;
        } else {
            out[pos++] = code;
        }
    }
    return pos === out.length ? out : out.slice(0, pos);
}

/**
 * 将字符串中的 UTF-16 码元追加到输出数组。
 * @param units 输出码元数组。
 * @param value 待追加的字符串。
 */
export function appendUnits(units: number[], value: string): void {
    for (let i = 0; i < value.length; i++) {
        units.push(value.charCodeAt(i));
    }
}

/**
 * 按双字节编码表解码字节序列。非法序列替换为 U+FFFD。
 * @param bytes 源字节数组。
 * @param start 起始字节位置。
 * @param count 要解码的字节数。
 * @param table 双字节查询表。
 * @returns 解码后的字符串。
 */
export function decodeDbcs(bytes: Uint8Array, start: number, count: number, table: DbcsTable): string {
    const end = start + count;
    const units: number[] = [];
    const single = table.single;
    const slots = table.slots;
    const columns = table.columns;
    let result = "";
    let i = start;
    while (i < end) {
        const first = bytes[i];
        const singleValue = single[first];
        if (singleValue !== undefined) {
            appendUnits(units, singleValue);
            i++;
        } else {
            const row = table.leadIndex(first);
            if (row >= 0) {
                if (i + 1 < end) {
                    const second = bytes[i + 1];
                    const col = table.trailIndex(second);
                    const mapped = col >= 0 ? slots[row * columns + col] : undefined;
                    if (mapped !== undefined) {
                        appendUnits(units, mapped);
                        i += 2;
                    } else {
                        units.push(0xFFFD);
                        if (second < 0x80) {
                            i++;
                        } else {
                            i += 2;
                        }
                    }
                } else {
                    units.push(0xFFFD);
                    i++;
                }
            } else {
                units.push(0xFFFD);
                i++;
            }
        }
        if (units.length >= 4096) {
            result += String.fromCharCode.apply(null, units);
            units.length = 0;
        }
    }
    if (units.length > 0) {
        result += String.fromCharCode.apply(null, units);
    }
    return result;
}
