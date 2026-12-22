import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import {
    BIG5_CLASSIC_CHUNKS,
    BIG5_CLASSIC_EXTRAS,
    BIG5_CLASSIC_OVERRIDES,
    BIG5_HKSCS_CHUNKS,
    BIG5_HKSCS_EXTRAS,
    BIG5_HKSCS_OVERRIDES,
    CP950_CHUNKS,
    CP950_EXTRAS,
    CP950_OVERRIDES
} from "./big5-tables.js";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec.js";

const BIG5_LEAD_MIN = 0x81;
const BIG5_LEAD_MAX = 0xFE;
const BIG5_COLUMNS = 157;

/**
 * 将 Big5 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function big5TrailIndex(byte: number): number {
    if (byte >= 0x40 && byte <= 0x7E) {
        return byte - 0x40;
    }
    if (byte >= 0xA1 && byte <= 0xFE) {
        return 63 + (byte - 0xA1);
    }
    return -1;
}

/**
 * 将 Big5 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function big5PackIndex(index: number): number {
    const row = Math.floor(index / BIG5_COLUMNS);
    const col = index % BIG5_COLUMNS;
    const lead = BIG5_LEAD_MIN + row;
    const trail = col < 63 ? 0x40 + col : 0xA1 + (col - 63);
    return (lead << 8) | trail;
}

/**
 * 创建 Big5 家族编解码器。
 * @param chunks 块格式映射表。
 * @param extras 多码点映射。
 * @param overrides 优先编码映射。
 * @returns 编解码器。
 */
function createBig5Codec(
    chunks: (string | number)[][],
    extras: [number, string][],
    overrides: [string, number][]
): LegacyCodec {
    const slots = buildSlots(chunks, 126 * BIG5_COLUMNS, extras);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    const table: DbcsTable = {
        single,
        slots,
        columns: BIG5_COLUMNS,
        leadIndex: (byte) => (byte >= BIG5_LEAD_MIN && byte <= BIG5_LEAD_MAX ? byte - BIG5_LEAD_MIN : -1),
        trailIndex: big5TrailIndex
    };
    let encodeMap: Map<string, number> | null = null;
    return {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 0x80; i++) {
                    initial.set(String.fromCharCode(i), i);
                }
                encodeMap = buildEncodeMap(slots, big5PackIndex, overrides, initial);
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

const cp950Codec = memo(() => createBig5Codec(CP950_CHUNKS, CP950_EXTRAS, CP950_OVERRIDES));
const hkscsCodec = memo(() => createBig5Codec(BIG5_HKSCS_CHUNKS, BIG5_HKSCS_EXTRAS, BIG5_HKSCS_OVERRIDES));
const classicCodec = memo(() => createBig5Codec(BIG5_CLASSIC_CHUNKS, BIG5_CLASSIC_EXTRAS, BIG5_CLASSIC_OVERRIDES));

/**
 * 表示繁体中文 Big5（.NET 代码页 950 / Windows CP950，未定义槽位兼容 Big5-HKSCS 回退）字符编码。
 */
export default class Big5Encoding extends LegacyEncoding {
    static readonly #CODEPAGE = 950;
    static readonly #NAME = "big5";
    static readonly #DISPLAY_NAME = "Traditional Chinese (Big5)";
    static readonly #NAMES = [
        "big5",
        "big-5",
        "cp950",
        "ms950",
        "windows-950",
        "csbig5",
        "cnbig5",
        "xxbig5",
        "x-x-big5"
    ];

    public constructor() {
        super(cp950Codec(), Big5Encoding.#CODEPAGE, Big5Encoding.#DISPLAY_NAME, Big5Encoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            Big5Encoding.#CODEPAGE,
            Big5Encoding.#DISPLAY_NAME,
            Big5Encoding.#NAME,
            Big5Encoding.#NAMES,
            new Big5Encoding()
        ));
    }
}

/**
 * 表示 Big5-HKSCS（Python big5hkscs 表）字符编码。
 * 使用扩展代码页标识符 951，以便与 .NET 代码页 950（CP950）区分。
 */
export class Big5HKSCSEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 951;
    static readonly #NAME = "big5-hkscs";
    static readonly #DISPLAY_NAME = "Traditional Chinese (Big5-HKSCS)";
    static readonly #NAMES = ["big5-hkscs", "big5hkscs", "big5_hkscs", "x-big5-hkscs", "951"];

    public constructor() {
        super(hkscsCodec(), Big5HKSCSEncoding.#CODEPAGE, Big5HKSCSEncoding.#DISPLAY_NAME, Big5HKSCSEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            Big5HKSCSEncoding.#CODEPAGE,
            Big5HKSCSEncoding.#DISPLAY_NAME,
            Big5HKSCSEncoding.#NAME,
            Big5HKSCSEncoding.#NAMES,
            new Big5HKSCSEncoding()
        ));
    }
}

/**
 * 表示经典 Big5（Python big5 表，不含 CP950 与 HKSCS 扩展）字符编码。
 * 使用扩展代码页标识符 952，以便与 .NET 代码页 950 区分。
 */
export class Big5ClassicEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 952;
    static readonly #NAME = "big5-classic";
    static readonly #DISPLAY_NAME = "Traditional Chinese (Big5, classic)";
    static readonly #NAMES = ["big5-classic", "big5-strict", "x-big5-classic", "952"];

    public constructor() {
        super(classicCodec(), Big5ClassicEncoding.#CODEPAGE, Big5ClassicEncoding.#DISPLAY_NAME, Big5ClassicEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            Big5ClassicEncoding.#CODEPAGE,
            Big5ClassicEncoding.#DISPLAY_NAME,
            Big5ClassicEncoding.#NAME,
            Big5ClassicEncoding.#NAMES,
            new Big5ClassicEncoding()
        ));
    }
}
