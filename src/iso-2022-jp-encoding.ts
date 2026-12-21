import Encoding from "./encoding";
import EncodingInfo from "./encoding-info";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding";
import { JIS0208_CHUNKS } from "./euc-jp-tables";
import { appendUnits, buildSlots } from "./dbcs-codec";

const JIS_COLUMNS = 94;
const ESC = 0x1B;

let cachedCodec: LegacyCodec | null = null;

/**
 * 获取 ISO-2022-JP 编解码器。
 * @returns 编解码器。
 */
function getISO2022JPCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const jis0208 = buildSlots(JIS0208_CHUNKS, JIS_COLUMNS * JIS_COLUMNS);
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const map = new Map<string, number>();
                for (let i = 0; i < jis0208.length; i++) {
                    const value = jis0208[i];
                    if (value !== undefined && !map.has(value)) {
                        map.set(value, i);
                    }
                }
                encodeMap = map;
            }

            const out = new Uint8Array(text.length * 4 + 8);
            let pos = 0;
            let jisMode = false;
            const toAscii = (): void => {
                if (jisMode) {
                    out[pos++] = ESC;
                    out[pos++] = 0x28;
                    out[pos++] = 0x42;
                    jisMode = false;
                }
            };
            const toJis = (): void => {
                if (!jisMode) {
                    out[pos++] = ESC;
                    out[pos++] = 0x24;
                    out[pos++] = 0x42;
                    jisMode = true;
                }
            };

            for (let i = 0; i < text.length;) {
                const codePoint = text.codePointAt(i) as number;
                const ch = codePoint > 0xFFFF ? text.slice(i, i + 2) : text[i];
                i += codePoint > 0xFFFF ? 2 : 1;
                if (codePoint < 0x80 && codePoint !== ESC) {
                    toAscii();
                    out[pos++] = codePoint;
                } else {
                    const index = encodeMap.get(ch);
                    if (index === undefined) {
                        toAscii();
                        out[pos++] = 0x3F;
                    } else {
                        toJis();
                        out[pos++] = 0x21 + Math.floor(index / JIS_COLUMNS);
                        out[pos++] = 0x21 + (index % JIS_COLUMNS);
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
            let mode = 0; // 0 = ASCII, 1 = JIS X 0208, 2 = JIS X 0201 Roman, 3 = JIS X 0201 Katakana
            while (i < end) {
                const byte = bytes[i];
                if (byte === ESC) {
                    if (i + 2 < end && bytes[i + 1] === 0x24 && (bytes[i + 2] === 0x42 || bytes[i + 2] === 0x40)) {
                        mode = 1;
                        i += 3;
                        continue;
                    }
                    if (i + 2 < end && bytes[i + 1] === 0x28) {
                        if (bytes[i + 2] === 0x42) {
                            mode = 0;
                            i += 3;
                            continue;
                        }
                        if (bytes[i + 2] === 0x4A) {
                            mode = 2;
                            i += 3;
                            continue;
                        }
                        if (bytes[i + 2] === 0x49) {
                            mode = 3;
                            i += 3;
                            continue;
                        }
                    }
                    units.push(0xFFFD);
                    i++;
                } else if (mode === 1) {
                    if (byte === 0x0A || byte === 0x0D) {
                        units.push(byte);
                        mode = 0;
                        i++;
                    } else if (byte >= 0x21 && byte <= 0x7E && i + 1 < end && bytes[i + 1] >= 0x21 && bytes[i + 1] <= 0x7E) {
                        const mapped = jis0208[(byte - 0x21) * JIS_COLUMNS + (bytes[i + 1] - 0x21)];
                        if (mapped !== undefined) {
                            appendUnits(units, mapped);
                        } else {
                            units.push(0xFFFD);
                        }
                        i += 2;
                    } else {
                        units.push(0xFFFD);
                        i++;
                    }
                } else if (mode === 2) {
                    if (byte < 0x80) {
                        units.push(byte === 0x5C ? 0x00A5 : byte === 0x7E ? 0x203E : byte);
                    } else {
                        units.push(0xFFFD);
                    }
                    i++;
                } else if (mode === 3) {
                    units.push(byte >= 0x21 && byte <= 0x5F ? 0xFF61 + (byte - 0x21) : 0xFFFD);
                    i++;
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
 * 表示日文 ISO-2022-JP 字符编码。
 */
export default class ISO2022JPEncoding extends LegacyEncoding {
    static #CODEPAGE = 50220;
    static #NAME = "iso-2022-jp";
    static #DISPLAY_NAME = "Japanese (JIS)";
    static #NAMES = ["iso-2022-jp", "iso2022-jp", "iso2022jp", "csiso2022jp"];

    public constructor() {
        super(
            getISO2022JPCodec(),
            ISO2022JPEncoding.#CODEPAGE,
            ISO2022JPEncoding.#DISPLAY_NAME,
            ISO2022JPEncoding.#NAME
        );
    }

    static {
        const encoding = new ISO2022JPEncoding();
        Encoding.registerEncoding(new EncodingInfo(
            ISO2022JPEncoding.#CODEPAGE,
            ISO2022JPEncoding.#DISPLAY_NAME,
            ISO2022JPEncoding.#NAME,
            ISO2022JPEncoding.#NAMES,
            encoding
        ));
        Encoding.registerEncoding(new EncodingInfo(
            50221,
            ISO2022JPEncoding.#DISPLAY_NAME,
            ISO2022JPEncoding.#NAME,
            ["iso-2022-jp"],
            encoding
        ));
        Encoding.registerEncoding(new EncodingInfo(
            50222,
            ISO2022JPEncoding.#DISPLAY_NAME,
            ISO2022JPEncoding.#NAME,
            ["iso-2022-jp"],
            encoding
        ));
    }
}
