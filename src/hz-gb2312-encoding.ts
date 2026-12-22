import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import { GB2312_TABLE } from "./gb2312-table.js";

const HZ_COLUMNS = 94;
const HZ_LEAD_MIN = 0xA1;

let cachedCodec: LegacyCodec | null = null;

/**
 * 获取 HZ-GB-2312 编解码器。
 * @returns 编解码器。
 */
function getHZCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    let encodeMap: Map<number, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const map = new Map<number, number>();
                for (let i = 0; i < GB2312_TABLE.length; i++) {
                    const code = GB2312_TABLE.charCodeAt(i);
                    if (code !== 0 && !map.has(code)) {
                        map.set(code, i);
                    }
                }
                encodeMap = map;
            }

            const out = new Uint8Array(text.length * 4 + 8);
            let pos = 0;
            let gbMode = false;
            const toAscii = (): void => {
                if (gbMode) {
                    out[pos++] = 0x7E;
                    out[pos++] = 0x7D;
                    gbMode = false;
                }
            };

            for (let i = 0; i < text.length;) {
                const codePoint = text.codePointAt(i) as number;
                const ch = codePoint > 0xFFFF ? text.slice(i, i + 2) : text[i];
                i += codePoint > 0xFFFF ? 2 : 1;
                if (codePoint < 0x80) {
                    toAscii();
                    if (codePoint === 0x7E) {
                        out[pos++] = 0x7E;
                        out[pos++] = 0x7E;
                    } else {
                        out[pos++] = codePoint;
                    }
                } else {
                    const index = codePoint <= 0xFFFF ? encodeMap.get(codePoint) : undefined;
                    if (index === undefined) {
                        toAscii();
                        out[pos++] = 0x3F;
                    } else {
                        if (!gbMode) {
                            out[pos++] = 0x7E;
                            out[pos++] = 0x7B;
                            gbMode = true;
                        }
                        out[pos++] = Math.floor(index / HZ_COLUMNS) + 0x21;
                        out[pos++] = (index % HZ_COLUMNS) + 0x21;
                    }
                }
            }
            toAscii();
            return pos === out.length ? out : out.slice(0, pos);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            let i = start;
            let gbMode = false;
            while (i < end) {
                const byte = bytes[i];
                if (gbMode) {
                    if (byte === 0x7E) {
                        if (i + 1 < end && bytes[i + 1] === 0x7D) {
                            gbMode = false;
                            i += 2;
                        } else {
                            units.push(0xFFFD);
                            i++;
                        }
                    } else if (byte >= 0x21 && byte <= 0x7E && i + 1 < end && bytes[i + 1] >= 0x21 && bytes[i + 1] <= 0x7E) {
                        const mapped = GB2312_TABLE.charCodeAt((byte - 0x21) * HZ_COLUMNS + (bytes[i + 1] - 0x21));
                        units.push(mapped === 0 ? 0xFFFD : mapped);
                        i += 2;
                    } else {
                        units.push(0xFFFD);
                        i++;
                    }
                } else if (byte === 0x7E) {
                    if (i + 1 < end) {
                        const next = bytes[i + 1];
                        if (next === 0x7E) {
                            units.push(0x7E);
                            i += 2;
                        } else if (next === 0x7B) {
                            gbMode = true;
                            i += 2;
                        } else if (next === 0x0A) {
                            i += 2;
                        } else {
                            units.push(0xFFFD);
                            i++;
                        }
                    } else {
                        units.push(0xFFFD);
                        i++;
                    }
                } else {
                    units.push(byte < 0x80 ? byte : 0xFFFD);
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
 * 表示简体中文 HZ-GB-2312 字符编码。
 */
export default class HZGB2312Encoding extends LegacyEncoding {
    static #CODEPAGE = 52936;
    static #NAME = "hz-gb-2312";
    static #DISPLAY_NAME = "Chinese Simplified (HZ)";
    static #NAMES = ["hz-gb-2312", "hz-gb2312", "hz", "hzgb", "x-hz", "cs-hz"];

    public constructor() {
        super(
            getHZCodec(),
            HZGB2312Encoding.#CODEPAGE,
            HZGB2312Encoding.#DISPLAY_NAME,
            HZGB2312Encoding.#NAME
        );
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            HZGB2312Encoding.#CODEPAGE,
            HZGB2312Encoding.#DISPLAY_NAME,
            HZGB2312Encoding.#NAME,
            HZGB2312Encoding.#NAMES,
            new HZGB2312Encoding()
        ));
    }
}
