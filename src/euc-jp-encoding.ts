import Encoding from "./encoding";
import EncodingInfo from "./encoding-info";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding";
import { EUCJP_OVERRIDES, JIS0208_CHUNKS, JIS0212_CHUNKS } from "./euc-jp-tables";
import { appendUnits, buildSlots, encodeWithMap } from "./dbcs-codec";

const JIS_COLUMNS = 94;

let cachedCodec: LegacyCodec | null = null;

/**
 * 获取 EUC-JP 编解码器。
 * @returns 编解码器。
 */
function getEUCJPCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const jis0208 = buildSlots(JIS0208_CHUNKS, JIS_COLUMNS * JIS_COLUMNS);
    const jis0212 = buildSlots(JIS0212_CHUNKS, JIS_COLUMNS * JIS_COLUMNS);
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const map = new Map<string, number>();
                for (let i = 0; i < jis0208.length; i++) {
                    const value = jis0208[i];
                    if (value !== undefined && !map.has(value)) {
                        const row = Math.floor(i / JIS_COLUMNS);
                        const col = i % JIS_COLUMNS;
                        map.set(value, ((0xA1 + row) << 8) | (0xA1 + col));
                    }
                }
                for (let i = 0; i < jis0212.length; i++) {
                    const value = jis0212[i];
                    if (value !== undefined && !map.has(value)) {
                        const row = Math.floor(i / JIS_COLUMNS);
                        const col = i % JIS_COLUMNS;
                        map.set(value, (0x8F << 16) | ((0xA1 + row) << 8) | (0xA1 + col));
                    }
                }
                for (let i = 0; i < 63; i++) {
                    map.set(String.fromCharCode(0xFF61 + i), 0x8E00 | (0xA1 + i));
                }
                for (let i = 0; i < 0x80; i++) {
                    map.set(String.fromCharCode(i), i);
                }
                for (const [value, code] of EUCJP_OVERRIDES) {
                    map.set(value, code);
                }
                encodeMap = map;
            }
            return encodeWithMap(text, encodeMap, 3);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            let i = start;
            while (i < end) {
                const first = bytes[i];
                if (first < 0x80) {
                    units.push(first);
                    i++;
                } else if (first === 0x8E) {
                    if (i + 1 < end) {
                        const second = bytes[i + 1];
                        if (second >= 0xA1 && second <= 0xDF) {
                            units.push(0xFF61 + (second - 0xA1));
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
                } else if (first === 0x8F) {
                    if (i + 2 < end) {
                        const second = bytes[i + 1];
                        const third = bytes[i + 2];
                        if (second >= 0xA1 && second <= 0xFE && third >= 0xA1 && third <= 0xFE) {
                            const mapped = jis0212[(second - 0xA1) * JIS_COLUMNS + (third - 0xA1)];
                            if (mapped !== undefined) {
                                appendUnits(units, mapped);
                            } else {
                                units.push(0xFFFD);
                            }
                            i += 3;
                        } else {
                            units.push(0xFFFD);
                            i++;
                        }
                    } else {
                        units.push(0xFFFD);
                        i++;
                    }
                } else if (first >= 0xA1 && first <= 0xFE) {
                    if (i + 1 < end) {
                        const second = bytes[i + 1];
                        if (second >= 0xA1 && second <= 0xFE) {
                            const mapped = jis0208[(first - 0xA1) * JIS_COLUMNS + (second - 0xA1)];
                            if (mapped !== undefined) {
                                appendUnits(units, mapped);
                            } else {
                                units.push(0xFFFD);
                            }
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
    };
    return cachedCodec;
}

/**
 * 表示日文 EUC-JP 字符编码。
 */
export default class EUCJPEncoding extends LegacyEncoding {
    static #CODEPAGE = 51932;
    static #NAME = "euc-jp";
    static #DISPLAY_NAME = "Japanese (EUC)";
    static #NAMES = ["euc-jp", "eucjp", "euc_jp", "x-euc-jp", "cseucpkdfmtjapanese"];

    public constructor() {
        super(
            getEUCJPCodec(),
            EUCJPEncoding.#CODEPAGE,
            EUCJPEncoding.#DISPLAY_NAME,
            EUCJPEncoding.#NAME
        );
    }

    static {
        const encoding = new EUCJPEncoding();
        Encoding.registerEncoding(new EncodingInfo(
            EUCJPEncoding.#CODEPAGE,
            EUCJPEncoding.#DISPLAY_NAME,
            EUCJPEncoding.#NAME,
            EUCJPEncoding.#NAMES,
            encoding
        ));
        Encoding.registerEncoding(new EncodingInfo(
            20932,
            "Japanese (JIS 0208-1990 and 0212-1990)",
            EUCJPEncoding.#NAME,
            ["euc-jp", "eucjp"],
            encoding
        ));
    }
}
