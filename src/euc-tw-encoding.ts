import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import UnsupportedEncoding from "./unsupported-encoding.js";
import { EUC_TW_CHUNKS, EUC_TW_EXTRAS } from "./legacy-multibyte-tables.js";
import { appendUnits, buildSlots } from "./dbcs-codec.js";

const PLANE_CELLS = 94 * 94;
const PLANES = 16;
const TOTAL_SLOTS = PLANES * PLANE_CELLS;

let cachedCodec: LegacyCodec | null = null;

/**
 * 获取 EUC-TW / CNS 11643 编解码器。
 * @returns 编解码器。
 */
function getEucTWCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }
    const slots = buildSlots(EUC_TW_CHUNKS, TOTAL_SLOTS, EUC_TW_EXTRAS);
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const map = new Map<string, number>();
                for (let i = 0; i < slots.length; i++) {
                    const value = slots[i];
                    if (value !== undefined && !map.has(value)) {
                        map.set(value, i);
                    }
                }
                encodeMap = map;
            }
            const out = new Uint8Array(text.length * 4);
            let pos = 0;
            for (let i = 0; i < text.length;) {
                const codePoint = text.codePointAt(i) as number;
                const ch = codePoint > 0xFFFF ? text.slice(i, i + 2) : text[i];
                i += codePoint > 0xFFFF ? 2 : 1;
                if (codePoint < 0x80) {
                    out[pos++] = codePoint;
                    continue;
                }
                const index = encodeMap.get(ch);
                if (index === undefined) {
                    out[pos++] = 0x3F;
                } else if (index < PLANE_CELLS) {
                    out[pos++] = 0xA1 + Math.floor(index / 94);
                    out[pos++] = 0xA1 + (index % 94);
                } else {
                    const rest = index - PLANE_CELLS;
                    const plane = Math.floor(rest / PLANE_CELLS) + 2;
                    const cell = rest % PLANE_CELLS;
                    out[pos++] = 0x8E;
                    out[pos++] = 0xA0 + plane;
                    out[pos++] = 0xA1 + Math.floor(cell / 94);
                    out[pos++] = 0xA1 + (cell % 94);
                }
            }
            return pos === out.length ? out : out.slice(0, pos);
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
                    if (i + 3 < end) {
                        const planeByte = bytes[i + 1];
                        const rowByte = bytes[i + 2];
                        const colByte = bytes[i + 3];
                        if (planeByte >= 0xA2 && planeByte <= 0xB0 && rowByte >= 0xA1 && rowByte <= 0xFE && colByte >= 0xA1 && colByte <= 0xFE) {
                            const plane = planeByte - 0xA0;
                            const index = (plane - 1) * PLANE_CELLS + (rowByte - 0xA1) * 94 + (colByte - 0xA1);
                            const mapped = slots[index];
                            if (mapped !== undefined) {
                                appendUnits(units, mapped);
                            } else {
                                units.push(0xFFFD);
                            }
                            i += 4;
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
                            const mapped = slots[(first - 0xA1) * 94 + (second - 0xA1)];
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
 * 表示繁体中文 EUC-TW（CNS 11643）字符编码。
 */
export default class EUCTWEncoding extends LegacyEncoding {
    static #CODEPAGE = 51950;
    static #NAME = "euc-tw";
    static #DISPLAY_NAME = "Chinese Traditional (EUC-TW)";
    static #NAMES = ["euc-tw", "euctw", "euc_tw", "x-euc-tw", "51950"];

    public constructor() {
        super(getEucTWCodec(), EUCTWEncoding.#CODEPAGE, EUCTWEncoding.#DISPLAY_NAME, EUCTWEncoding.#NAME);
    }

    static {
        const encoding = new EUCTWEncoding();
        Encoding.registerEncoding(new EncodingInfo(EUCTWEncoding.#CODEPAGE, EUCTWEncoding.#DISPLAY_NAME, EUCTWEncoding.#NAME, EUCTWEncoding.#NAMES, encoding));
        Encoding.registerEncoding(new EncodingInfo(
            20000,
            "Chinese Traditional (CNS)",
            "x-Chinese_CNS",
            ["x-Chinese_CNS", "x-chinese-cns", "cns", "20000"],
            new UnsupportedEncoding(20000, "Chinese Traditional (CNS)", "x-Chinese_CNS")
        ));
    }
}
