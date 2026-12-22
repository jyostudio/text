import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import {
    CP932_CHUNKS,
    CP932_OVERRIDES,
    CP932_SINGLE_CHUNKS,
    SHIFT_JIS_CHUNKS,
    SHIFT_JIS_OVERRIDES,
    SHIFT_JIS_SINGLE_CHUNKS
} from "./shift-jis-tables.js";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec.js";

const CP932_COLUMNS = 188;

/**
 * 将 CP932 首字节转换为行号。
 * @param byte 首字节。
 * @returns 行号；不是双字节首字节时返回 -1。
 */
function cp932LeadIndex(byte: number): number {
    if (byte >= 0x81 && byte <= 0x9F) {
        return byte - 0x81;
    }
    if (byte >= 0xE0 && byte <= 0xFC) {
        return 31 + (byte - 0xE0);
    }
    return -1;
}

/**
 * 将 CP932 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function cp932TrailIndex(byte: number): number {
    if (byte >= 0x40 && byte <= 0x7E) {
        return byte - 0x40;
    }
    if (byte >= 0x80 && byte <= 0xFC) {
        return 63 + (byte - 0x80);
    }
    return -1;
}

/**
 * 将 CP932 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function cp932PackIndex(index: number): number {
    const row = Math.floor(index / CP932_COLUMNS);
    const col = index % CP932_COLUMNS;
    const lead = row < 31 ? 0x81 + row : 0xE0 + (row - 31);
    const trail = col < 63 ? 0x40 + col : 0x80 + (col - 63);
    return (lead << 8) | trail;
}

/**
 * 创建 Shift_JIS 家族编解码器。
 * @param singleChunks 单字节映射块。
 * @param chunks 双字节映射块。
 * @param overrides 优先编码映射。
 * @returns 编解码器。
 */
function createShiftJISCodec(
    singleChunks: (string | number)[][],
    chunks: (string | number)[][],
    overrides: [string, number][]
): LegacyCodec {
    const single = buildSlots(singleChunks, 256);
    const slots = buildSlots(chunks, 60 * CP932_COLUMNS);
    const table: DbcsTable = {
        single,
        slots,
        columns: CP932_COLUMNS,
        leadIndex: cp932LeadIndex,
        trailIndex: cp932TrailIndex
    };
    let encodeMap: Map<string, number> | null = null;

    return {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 256; i++) {
                    const value = single[i];
                    if (value !== undefined && !initial.has(value)) {
                        initial.set(value, i);
                    }
                }
                encodeMap = buildEncodeMap(slots, cp932PackIndex, overrides, initial);
            }
            return encodeWithMap(text, encodeMap, 2);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            return decodeDbcs(bytes, start, count, table);
        }
    };
}

function memo(factory: () => LegacyCodec): () => LegacyCodec {
    let cached: LegacyCodec | null = null;
    return () => cached ??= factory();
}

const cp932Codec = memo(() => createShiftJISCodec(CP932_SINGLE_CHUNKS, CP932_CHUNKS, CP932_OVERRIDES));
const strictShiftJISCodec = memo(() => createShiftJISCodec(SHIFT_JIS_SINGLE_CHUNKS, SHIFT_JIS_CHUNKS, SHIFT_JIS_OVERRIDES));

/**
 * 表示 Microsoft CP932 映射的日文 Shift_JIS 编码（.NET 代码页 932）。
 */
export class CP932Encoding extends LegacyEncoding {
    static readonly #CODEPAGE = 932;
    static readonly #NAME = "shift_jis";
    static readonly #DISPLAY_NAME = "Japanese (Shift-JIS)";
    static readonly #NAMES = [
        "shift_jis",
        "shift-jis",
        "shiftjis",
        "sjis",
        "csshiftjis",
        "ms_kanji",
        "mskanji",
        "x-sjis",
        "ms932",
        "windows-31j",
        "cp932",
        "windows932"
    ];

    public constructor() {
        super(cp932Codec(), CP932Encoding.#CODEPAGE, CP932Encoding.#DISPLAY_NAME, CP932Encoding.#NAME);
    }

    /** 获取默认 CP932 兼容元数据（供子类注册使用）。 */
    public static get codePage(): number {
        return CP932Encoding.#CODEPAGE;
    }

    /** 获取默认 CP932 显示名称。 */
    public static get displayName(): string {
        return CP932Encoding.#DISPLAY_NAME;
    }

    /** 获取默认 CP932 Web 名称。 */
    public static get webName(): string {
        return CP932Encoding.#NAME;
    }

    /** 获取默认 CP932 别名列表。 */
    public static get names(): string[] {
        return CP932Encoding.#NAMES.slice();
    }
}

/**
 * 表示日文 Shift_JIS / CP932 字符编码（.NET 代码页 932 对应 Microsoft CP932 映射）。
 */
export default class ShiftJISEncoding extends CP932Encoding {
    static {
        Encoding.registerEncoding(new EncodingInfo(
            CP932Encoding.codePage,
            CP932Encoding.displayName,
            CP932Encoding.webName,
            CP932Encoding.names,
            new ShiftJISEncoding()
        ));
    }
}

/**
 * 表示严格 JIS X 0208 的 Shift_JIS（Python shift_jis 表，不含 CP932 扩展）字符编码。
 * 使用扩展代码页标识符 953，以便与 .NET 代码页 932（CP932）区分。
 */
export class StrictShiftJISEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 953;
    static readonly #NAME = "shift-jis-strict";
    static readonly #DISPLAY_NAME = "Japanese (Shift_JIS, strict JIS X 0208)";
    static readonly #NAMES = ["shift-jis-strict", "shift_jis_strict", "x-shift-jis-strict", "953"];

    public constructor() {
        super(strictShiftJISCodec(), StrictShiftJISEncoding.#CODEPAGE, StrictShiftJISEncoding.#DISPLAY_NAME, StrictShiftJISEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            StrictShiftJISEncoding.#CODEPAGE,
            StrictShiftJISEncoding.#DISPLAY_NAME,
            StrictShiftJISEncoding.#NAME,
            StrictShiftJISEncoding.#NAMES,
            new StrictShiftJISEncoding()
        ));
    }
}
