import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import { CP949_CHUNKS, CP949_OVERRIDES, EUC_KR_CHUNKS, EUC_KR_OVERRIDES } from "./euc-kr-tables.js";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec.js";

const CP949_LEAD_MIN = 0x81;
const CP949_LEAD_MAX = 0xFE;
const CP949_COLUMNS = 178;
const KS_COLUMNS = 94;

/**
 * 将 CP949 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function cp949TrailIndex(byte: number): number {
    if (byte >= 0x41 && byte <= 0x5A) {
        return byte - 0x41;
    }
    if (byte >= 0x61 && byte <= 0x7A) {
        return 26 + (byte - 0x61);
    }
    if (byte >= 0x81 && byte <= 0xFE) {
        return 52 + (byte - 0x81);
    }
    return -1;
}

/**
 * 将 CP949 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function cp949PackIndex(index: number): number {
    const row = Math.floor(index / CP949_COLUMNS);
    const col = index % CP949_COLUMNS;
    const lead = CP949_LEAD_MIN + row;
    const trail = col < 26 ? 0x41 + col : col < 52 ? 0x61 + (col - 26) : 0x81 + (col - 52);
    return (lead << 8) | trail;
}

/**
 * 创建严格 EUC-KR（KS X 1001）编解码器。
 * @returns 编解码器。
 */
function createStrictEUCKRCodec(): LegacyCodec {
    const slots = buildSlots(EUC_KR_CHUNKS, KS_COLUMNS * KS_COLUMNS);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    const table: DbcsTable = {
        single,
        slots,
        columns: KS_COLUMNS,
        leadIndex: (byte) => (byte >= 0xA1 && byte <= 0xFE ? byte - 0xA1 : -1),
        trailIndex: (byte) => (byte >= 0xA1 && byte <= 0xFE ? byte - 0xA1 : -1)
    };
    const pack = (index: number): number => {
        const row = Math.floor(index / KS_COLUMNS);
        const col = index % KS_COLUMNS;
        return ((0xA1 + row) << 8) | (0xA1 + col);
    };
    let encodeMap: Map<string, number> | null = null;

    return {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 0x80; i++) {
                    initial.set(String.fromCharCode(i), i);
                }
                encodeMap = buildEncodeMap(slots, pack, EUC_KR_OVERRIDES, initial);
            }
            return encodeWithMap(text, encodeMap, 2);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            return decodeDbcs(bytes, start, count, table);
        }
    };
}

/**
 * 创建 CP949（UHC）编解码器。
 * @returns 编解码器。
 */
function createCP949Codec(): LegacyCodec {
    const slots = buildSlots(CP949_CHUNKS, 126 * CP949_COLUMNS);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    const table: DbcsTable = {
        single,
        slots,
        columns: CP949_COLUMNS,
        leadIndex: (byte) => (byte >= CP949_LEAD_MIN && byte <= CP949_LEAD_MAX ? byte - CP949_LEAD_MIN : -1),
        trailIndex: cp949TrailIndex
    };
    let encodeMap: Map<string, number> | null = null;

    return {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 0x80; i++) {
                    initial.set(String.fromCharCode(i), i);
                }
                encodeMap = buildEncodeMap(slots, cp949PackIndex, CP949_OVERRIDES, initial);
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

const strictEUCKRCodec = memo(createStrictEUCKRCodec);
const cp949Codec = memo(createCP949Codec);

/**
 * 表示韩文 CP949 / EUC-KR（.NET 代码页 949，含 CP949 扩展）字符编码。
 */
export default class EUCKREncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 949;
    static readonly #NAME = "euc-kr";
    static readonly #DISPLAY_NAME = "Korean (EUC)";
    static readonly #NAMES = [
        "euc-kr",
        "euckr",
        "euc_kr",
        "x-euc-kr",
        "cp949",
        "ms949",
        "windows-949",
        "ks_c_5601-1987",
        "ksc5601",
        "ksc_5601",
        "korean",
        "cseuckr",
        "csksc56011987",
        "iso-ir-149"
    ];

    public constructor() {
        super(cp949Codec(), EUCKREncoding.#CODEPAGE, EUCKREncoding.#DISPLAY_NAME, EUCKREncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            EUCKREncoding.#CODEPAGE,
            EUCKREncoding.#DISPLAY_NAME,
            EUCKREncoding.#NAME,
            EUCKREncoding.#NAMES,
            new EUCKREncoding()
        ));
    }
}

/**
 * 表示严格 EUC-KR（仅 KS X 1001，使用 Python euc_kr 表，不接受也不产生 CP949 扩展）字符编码。
 */
export class StrictEUCKREncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 51949;
    static readonly #NAME = "euc-kr-strict";
    static readonly #DISPLAY_NAME = "Korean (EUC-KR, strict)";
    static readonly #NAMES = ["euc-kr-strict", "euckr-strict", "euc_kr_strict", "x-euc-kr-strict", "51949"];

    public constructor() {
        super(strictEUCKRCodec(), StrictEUCKREncoding.#CODEPAGE, StrictEUCKREncoding.#DISPLAY_NAME, StrictEUCKREncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            StrictEUCKREncoding.#CODEPAGE,
            StrictEUCKREncoding.#DISPLAY_NAME,
            StrictEUCKREncoding.#NAME,
            StrictEUCKREncoding.#NAMES,
            new StrictEUCKREncoding()
        ));
    }
}

/**
 * 表示韩文 Wansung（KS X 1001，.NET 代码页 20949，x-cp20949）字符编码。
 */
export class WansungEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 20949;
    static readonly #NAME = "x-cp20949";
    static readonly #DISPLAY_NAME = "Korean (Wansung)";
    static readonly #NAMES = ["x-cp20949", "cp20949", "wansung", "20949"];

    public constructor() {
        super(strictEUCKRCodec(), WansungEncoding.#CODEPAGE, WansungEncoding.#DISPLAY_NAME, WansungEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            WansungEncoding.#CODEPAGE,
            WansungEncoding.#DISPLAY_NAME,
            WansungEncoding.#NAME,
            WansungEncoding.#NAMES,
            new WansungEncoding()
        ));
    }
}
