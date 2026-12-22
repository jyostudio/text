import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import UnsupportedEncoding from "./unsupported-encoding.js";
import { GB2312_TABLE } from "./gb2312-table.js";
import { EUC_TW_CHUNKS, EUC_TW_EXTRAS } from "./legacy-multibyte-tables.js";
import { appendUnits, buildSlots } from "./dbcs-codec.js";

const COLUMNS = 94;
const PLANE_CELLS = 94 * 94;
const ESC = 0x1B;

let cachedCodec: LegacyCodec | null = null;

function getISO2022CNCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }
    const eucTW = buildSlots(EUC_TW_CHUNKS, 16 * PLANE_CELLS, EUC_TW_EXTRAS);
    const cnsPlane1 = eucTW.slice(0, PLANE_CELLS);
    let gbMap: Map<number, number> | null = null;
    let cnsMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (gbMap === null) {
                const g = new Map<number, number>();
                for (let i = 0; i < GB2312_TABLE.length; i++) {
                    const code = GB2312_TABLE.charCodeAt(i);
                    if (code !== 0 && !g.has(code)) {
                        g.set(code, i);
                    }
                }
                gbMap = g;
            }
            if (cnsMap === null) {
                const c = new Map<string, number>();
                for (let i = 0; i < cnsPlane1.length; i++) {
                    const value = cnsPlane1[i];
                    if (value !== undefined && !c.has(value)) {
                        c.set(value, i);
                    }
                }
                cnsMap = c;
            }

            const out = new Uint8Array(text.length * 4 + 16);
            let pos = 0;
            let shifted = false;
            let charset = 0; // 0 none, 1 GB2312, 2 CNS plane 1
            const toAscii = (): void => {
                if (shifted) {
                    out[pos++] = 0x0F;
                    shifted = false;
                }
            };
            for (let i = 0; i < text.length;) {
                const codePoint = text.codePointAt(i) as number;
                const ch = codePoint > 0xFFFF ? text.slice(i, i + 2) : text[i];
                i += codePoint > 0xFFFF ? 2 : 1;
                if (codePoint < 0x80) {
                    toAscii();
                    out[pos++] = codePoint;
                    continue;
                }
                let target = 0;
                let index = -1;
                if (codePoint <= 0xFFFF) {
                    const g = gbMap.get(codePoint);
                    if (g !== undefined) {
                        target = 1;
                        index = g;
                    }
                }
                if (target === 0) {
                    const c = cnsMap.get(ch);
                    if (c !== undefined) {
                        target = 2;
                        index = c;
                    }
                }
                if (target === 0) {
                    toAscii();
                    out[pos++] = 0x3F;
                    continue;
                }
                if (charset !== target) {
                    out[pos++] = ESC;
                    out[pos++] = 0x24;
                    out[pos++] = 0x29;
                    out[pos++] = target === 1 ? 0x41 : 0x47;
                    charset = target;
                }
                if (!shifted) {
                    out[pos++] = 0x0E;
                    shifted = true;
                }
                out[pos++] = 0x21 + Math.floor(index / COLUMNS);
                out[pos++] = 0x21 + (index % COLUMNS);
            }
            toAscii();
            return pos === out.length ? out : out.slice(0, pos);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            let i = start;
            let shifted = false;
            let charset = 0;
            while (i < end) {
                const byte = bytes[i];
                if (byte === ESC) {
                    if (i + 3 < end && bytes[i + 1] === 0x24 && bytes[i + 2] === 0x29) {
                        const final = bytes[i + 3];
                        charset = final === 0x41 ? 1 : final === 0x47 ? 2 : 0;
                        i += 4;
                    } else {
                        units.push(0xFFFD);
                        i++;
                    }
                    continue;
                }
                if (byte === 0x0E) {
                    shifted = true;
                    i++;
                    continue;
                }
                if (byte === 0x0F) {
                    shifted = false;
                    i++;
                    continue;
                }
                if (shifted) {
                    if ((charset === 1 || charset === 2) && byte >= 0x21 && byte <= 0x7E && i + 1 < end && bytes[i + 1] >= 0x21 && bytes[i + 1] <= 0x7E) {
                        const index = (byte - 0x21) * COLUMNS + (bytes[i + 1] - 0x21);
                        if (charset === 1) {
                            const code = GB2312_TABLE.charCodeAt(index);
                            units.push(code === 0 ? 0xFFFD : code);
                        } else {
                            const mapped = cnsPlane1[index];
                            if (mapped !== undefined) {
                                appendUnits(units, mapped);
                            } else {
                                units.push(0xFFFD);
                            }
                        }
                        i += 2;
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
 * 表示中文 ISO-2022-CN 字符编码。
 */
export default class ISO2022CNEncoding extends LegacyEncoding {
    static #CODEPAGE = 50227;
    static #NAME = "x-cp50227";
    static #DISPLAY_NAME = "Chinese Simplified (ISO-2022-CN)";
    static #NAMES = ["x-cp50227", "iso-2022-cn", "iso2022cn", "50227"];

    public constructor() {
        super(getISO2022CNCodec(), ISO2022CNEncoding.#CODEPAGE, ISO2022CNEncoding.#DISPLAY_NAME, ISO2022CNEncoding.#NAME);
    }

    static {
        const encoding = new ISO2022CNEncoding();
        Encoding.registerEncoding(new EncodingInfo(ISO2022CNEncoding.#CODEPAGE, ISO2022CNEncoding.#DISPLAY_NAME, ISO2022CNEncoding.#NAME, ISO2022CNEncoding.#NAMES, encoding));
        Encoding.registerEncoding(new EncodingInfo(
            50229,
            "Chinese Traditional (ISO-2022)",
            "iso-2022-tw",
            ["iso-2022-tw", "x-cp50229", "50229"],
            new UnsupportedEncoding(50229, "Chinese Traditional (ISO-2022)", "iso-2022-tw")
        ));
    }
}
