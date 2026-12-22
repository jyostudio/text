import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import UnsupportedEncoding from "./unsupported-encoding.js";
import {
    BIG5_ETEN_CHUNKS, BIG5_ETEN_EXTRAS, BIG5_ETEN_SINGLE,
    JOHAB_CHUNKS, JOHAB_EXTRAS, JOHAB_SINGLE,
    MAC_CHINESE_SIMP_CHUNKS, MAC_CHINESE_SIMP_EXTRAS, MAC_CHINESE_SIMP_SINGLE,
    MAC_CHINESE_TRAD_CHUNKS, MAC_CHINESE_TRAD_EXTRAS, MAC_CHINESE_TRAD_SINGLE,
    MAC_JAPANESE_CHUNKS, MAC_JAPANESE_EXTRAS, MAC_JAPANESE_SINGLE,
    MAC_KOREAN_CHUNKS, MAC_KOREAN_EXTRAS, MAC_KOREAN_SINGLE
} from "./legacy-multibyte-tables.js";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec.js";

function createCodec(
    singleArray: (string | null)[],
    chunks: (string | number)[][],
    extras: [number, string][],
    rows: number,
    columns: number,
    leadIndex: (byte: number) => number,
    trailIndex: (byte: number) => number,
    packIndex: (index: number) => number
): LegacyCodec {
    const single: (string | undefined)[] = singleArray.map((value) => value === null ? undefined : value);
    const slots = buildSlots(chunks, rows * columns, extras);
    const table: DbcsTable = { single, slots, columns, leadIndex, trailIndex };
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
                encodeMap = buildEncodeMap(slots, packIndex, undefined, initial);
            }
            return encodeWithMap(text, encodeMap, 2);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            return decodeDbcs(bytes, start, count, table);
        }
    };
}

function createMacJapaneseCodec(): LegacyCodec {
    return createCodec(
        MAC_JAPANESE_SINGLE, MAC_JAPANESE_CHUNKS, MAC_JAPANESE_EXTRAS, 43, 188,
        (b) => (b >= 0x81 && b <= 0x9F ? b - 0x81 : b >= 0xE0 && b <= 0xEB ? 31 + (b - 0xE0) : -1),
        (b) => (b >= 0x40 && b <= 0x7E ? b - 0x40 : b >= 0x80 && b <= 0xFC ? 63 + (b - 0x80) : -1),
        (i) => {
            const row = Math.floor(i / 188), col = i % 188;
            const lead = row < 31 ? 0x81 + row : 0xE0 + (row - 31);
            const trail = col < 63 ? 0x40 + col : 0x80 + (col - 63);
            return (lead << 8) | trail;
        }
    );
}

function createMacChineseSimpCodec(): LegacyCodec {
    return createCodec(
        MAC_CHINESE_SIMP_SINGLE, MAC_CHINESE_SIMP_CHUNKS, MAC_CHINESE_SIMP_EXTRAS, 87, 94,
        (b) => (b >= 0xA1 && b <= 0xF7 ? b - 0xA1 : -1),
        (b) => (b >= 0xA1 && b <= 0xFE ? b - 0xA1 : -1),
        (i) => ((0xA1 + Math.floor(i / 94)) << 8) | (0xA1 + (i % 94))
    );
}

function createMacChineseTradCodec(): LegacyCodec {
    return createCodec(
        MAC_CHINESE_TRAD_SINGLE, MAC_CHINESE_TRAD_CHUNKS, MAC_CHINESE_TRAD_EXTRAS, 89, 157,
        (b) => (b >= 0xA1 && b <= 0xF9 ? b - 0xA1 : -1),
        (b) => (b >= 0x40 && b <= 0x7E ? b - 0x40 : b >= 0xA1 && b <= 0xFE ? 63 + (b - 0xA1) : -1),
        (i) => {
            const row = Math.floor(i / 157), col = i % 157;
            const trail = col < 63 ? 0x40 + col : 0xA1 + (col - 63);
            return ((0xA1 + row) << 8) | trail;
        }
    );
}

function createMacKoreanCodec(): LegacyCodec {
    return createCodec(
        MAC_KOREAN_SINGLE, MAC_KOREAN_CHUNKS, MAC_KOREAN_EXTRAS, 93, 190,
        (b) => (b >= 0xA1 && b <= 0xFD ? b - 0xA1 : -1),
        (b) => (b >= 0x41 && b <= 0xFE ? b - 0x41 : -1),
        (i) => ((0xA1 + Math.floor(i / 190)) << 8) | (0x41 + (i % 190))
    );
}

function createJohabCodec(): LegacyCodec {
    return createCodec(
        JOHAB_SINGLE, JOHAB_CHUNKS, JOHAB_EXTRAS, 118, 206,
        (b) => (b >= 0x84 && b <= 0xF9 ? b - 0x84 : -1),
        (b) => (b >= 0x31 && b <= 0xFE ? b - 0x31 : -1),
        (i) => ((0x84 + Math.floor(i / 206)) << 8) | (0x31 + (i % 206))
    );
}

function createBig5EtenCodec(): LegacyCodec {
    return createCodec(
        BIG5_ETEN_SINGLE, BIG5_ETEN_CHUNKS, BIG5_ETEN_EXTRAS, 89, 157,
        (b) => (b >= 0xA1 && b <= 0xF9 ? b - 0xA1 : -1),
        (b) => (b >= 0x40 && b <= 0x7E ? b - 0x40 : b >= 0xA1 && b <= 0xFE ? 63 + (b - 0xA1) : -1),
        (i) => {
            const row = Math.floor(i / 157), col = i % 157;
            const trail = col < 63 ? 0x40 + col : 0xA1 + (col - 63);
            return ((0xA1 + row) << 8) | trail;
        }
    );
}

function memo(factory: () => LegacyCodec): () => LegacyCodec {
    let cached: LegacyCodec | null = null;
    return () => {
        if (cached === null) cached = factory();
        return cached;
    };
}

const macJapaneseCodec = memo(createMacJapaneseCodec);
const macChineseSimplifiedCodec = memo(createMacChineseSimpCodec);
const macChineseTraditionalCodec = memo(createMacChineseTradCodec);
const macKoreanCodec = memo(createMacKoreanCodec);
const johabCodec = memo(createJohabCodec);
const big5EtenCodec = memo(createBig5EtenCodec);

/**
 * 表示 Mac 日文编码。
 */
export class MacJapaneseEncoding extends LegacyEncoding {
    public constructor() {
        super(macJapaneseCodec(), 10001, "Japanese (Mac)", "x-mac-japanese");
    }
    static {
        Encoding.registerEncoding(new EncodingInfo(10001, "Japanese (Mac)", "x-mac-japanese", ["x-mac-japanese", "macjapanese", "mac-japanese"], new MacJapaneseEncoding()));
    }
}

/**
 * 表示 Mac 繁体中文编码。
 */
export class MacChineseTraditionalEncoding extends LegacyEncoding {
    public constructor() {
        super(macChineseTraditionalCodec(), 10002, "Chinese Traditional (Mac)", "x-mac-chinesetrad");
    }
    static {
        Encoding.registerEncoding(new EncodingInfo(10002, "Chinese Traditional (Mac)", "x-mac-chinesetrad", ["x-mac-chinesetrad", "macchinesetrad", "mac-chinese-trad"], new MacChineseTraditionalEncoding()));
    }
}

/**
 * 表示 Mac 韩文编码。
 */
export class MacKoreanEncoding extends LegacyEncoding {
    public constructor() {
        super(macKoreanCodec(), 10003, "Korean (Mac)", "x-mac-korean");
    }
    static {
        Encoding.registerEncoding(new EncodingInfo(10003, "Korean (Mac)", "x-mac-korean", ["x-mac-korean", "mackorean", "mac-korean"], new MacKoreanEncoding()));
    }
}

/**
 * 表示 Mac 简体中文编码。
 */
export class MacChineseSimplifiedEncoding extends LegacyEncoding {
    public constructor() {
        super(macChineseSimplifiedCodec(), 10008, "Chinese Simplified (Mac)", "x-mac-chinesesimp");
    }
    static {
        Encoding.registerEncoding(new EncodingInfo(10008, "Chinese Simplified (Mac)", "x-mac-chinesesimp", ["x-mac-chinesesimp", "macchinesesimp", "mac-chinese-simp"], new MacChineseSimplifiedEncoding()));
    }
}

/**
 * 表示韩文 Johab 编码。
 */
export class JohabEncoding extends LegacyEncoding {
    public constructor() {
        super(johabCodec(), 1361, "Korean (Johab)", "johab");
    }
    static {
        Encoding.registerEncoding(new EncodingInfo(1361, "Korean (Johab)", "johab", ["johab", "cp1361", "1361"], new JohabEncoding()));
    }
}

/**
 * 表示 Big5-Eten 编码（.NET 代码页 20002）。
 */
export class Big5EtenEncoding extends LegacyEncoding {
    public constructor() {
        super(big5EtenCodec(), 20002, "Chinese Traditional (Eten)", "x_Chinese-Eten");
    }
    static {
        const instance = new Big5EtenEncoding();
        Encoding.registerEncoding(new EncodingInfo(20002, "Chinese Traditional (Eten)", "x_Chinese-Eten", ["x_Chinese-Eten", "x-cp20002", "big5-eten", "20002"], instance));
        Encoding.registerEncoding(new EncodingInfo(
            20001,
            "Chinese Traditional (TCA)",
            "x-cp20001",
            ["x-cp20001", "20001"],
            new UnsupportedEncoding(20001, "Chinese Traditional (TCA)", "x-cp20001")
        ));
        Encoding.registerEncoding(new EncodingInfo(
            20003,
            "Chinese Traditional (IBM5550)",
            "x-cp20003",
            ["x-cp20003", "20003"],
            new UnsupportedEncoding(20003, "Chinese Traditional (IBM5550)", "x-cp20003")
        ));
        Encoding.registerEncoding(new EncodingInfo(
            20004,
            "Chinese Traditional (TeleText)",
            "x-cp20004",
            ["x-cp20004", "20004"],
            new UnsupportedEncoding(20004, "Chinese Traditional (TeleText)", "x-cp20004")
        ));
        Encoding.registerEncoding(new EncodingInfo(
            20005,
            "Chinese Traditional (Wang)",
            "x-cp20005",
            ["x-cp20005", "20005"],
            new UnsupportedEncoding(20005, "Chinese Traditional (Wang)", "x-cp20005")
        ));
    }
}
