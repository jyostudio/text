import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import { JIS0208_CHUNKS } from "./euc-jp-tables.js";
import { appendUnits, buildSlots } from "./dbcs-codec.js";

const JIS_COLUMNS = 94;
const ESC = 0x1B;
const SO = 0x0E;
const SI = 0x0F;
const MODE_ASCII = 0;
const MODE_JIS0208 = 1;
const MODE_JISROMAN = 2;
const MODE_KANA = 3;
const MODE_INVALID_KANA = 4;

/**
 * 创建 ISO-2022-JP 编解码器。
 * @param codePage 50220（不允许半角片假名）、50221（ESC ( I 半角片假名）或 50222（SO/SI 半角片假名）。
 * @returns 编解码器。
 */
function createISO2022JPCodec(codePage: 50220 | 50221 | 50222): LegacyCodec {
    const jis0208 = buildSlots(JIS0208_CHUNKS, JIS_COLUMNS * JIS_COLUMNS);
    const allowKana = codePage !== 50220;
    const useSoSi = codePage === 50222;
    let encodeMap: Map<string, number> | null = null;

    return {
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

            const out = new Uint8Array(text.length * 6 + 16);
            let pos = 0;
            let mode = MODE_ASCII;
            const toMode = (target: number): void => {
                if (mode === target) {
                    return;
                }
                if (target === MODE_ASCII) {
                    out[pos++] = ESC;
                    out[pos++] = 0x28;
                    out[pos++] = 0x42;
                } else if (target === MODE_JIS0208) {
                    out[pos++] = ESC;
                    out[pos++] = 0x24;
                    out[pos++] = 0x42;
                } else if (target === MODE_JISROMAN) {
                    out[pos++] = ESC;
                    out[pos++] = 0x28;
                    out[pos++] = 0x4A;
                } else if (target === MODE_KANA) {
                    out[pos++] = ESC;
                    out[pos++] = 0x28;
                    out[pos++] = 0x49;
                }
                mode = target;
            };

            for (let i = 0; i < text.length;) {
                const codePoint = text.codePointAt(i) as number;
                const ch = codePoint > 0xFFFF ? text.slice(i, i + 2) : text[i];
                i += codePoint > 0xFFFF ? 2 : 1;
                if (codePoint >= 0xFF61 && codePoint <= 0xFF9F) {
                    if (!allowKana) {
                        toMode(MODE_ASCII);
                        out[pos++] = 0x3F;
                    } else if (useSoSi) {
                        toMode(MODE_ASCII);
                        out[pos++] = SO;
                        out[pos++] = 0x21 + (codePoint - 0xFF61);
                        while (i < text.length) {
                            const nextCodePoint = text.codePointAt(i) as number;
                            if (nextCodePoint < 0xFF61 || nextCodePoint > 0xFF9F) {
                                break;
                            }
                            out[pos++] = 0x21 + (nextCodePoint - 0xFF61);
                            i++;
                        }
                        out[pos++] = SI;
                    } else {
                        toMode(MODE_KANA);
                        out[pos++] = 0x21 + (codePoint - 0xFF61);
                    }
                    continue;
                }
                if (codePoint < 0x80) {
                    if (codePoint === ESC || codePoint === SO || codePoint === SI) {
                        toMode(MODE_ASCII);
                        out[pos++] = 0x3F;
                    } else {
                        toMode(MODE_ASCII);
                        out[pos++] = codePoint;
                    }
                } else if (codePoint === 0x00A5) {
                    toMode(MODE_JISROMAN);
                    out[pos++] = 0x5C;
                } else if (codePoint === 0x203E) {
                    toMode(MODE_JISROMAN);
                    out[pos++] = 0x7E;
                } else {
                    const index = encodeMap.get(ch);
                    if (index === undefined) {
                        toMode(MODE_ASCII);
                        out[pos++] = 0x3F;
                    } else {
                        toMode(MODE_JIS0208);
                        out[pos++] = 0x21 + Math.floor(index / JIS_COLUMNS);
                        out[pos++] = 0x21 + (index % JIS_COLUMNS);
                    }
                }
            }
            toMode(MODE_ASCII);
            return pos === out.length ? out : out.slice(0, pos);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            let i = start;
            let mode = MODE_ASCII;
            while (i < end) {
                const byte = bytes[i];
                if (byte === ESC) {
                    if (i + 2 < end && bytes[i + 1] === 0x24 && (bytes[i + 2] === 0x42 || bytes[i + 2] === 0x40)) {
                        mode = MODE_JIS0208;
                        i += 3;
                        continue;
                    }
                    if (i + 2 < end && bytes[i + 1] === 0x28) {
                        if (bytes[i + 2] === 0x42) {
                            mode = MODE_ASCII;
                            i += 3;
                            continue;
                        }
                        if (bytes[i + 2] === 0x4A) {
                            mode = MODE_JISROMAN;
                            i += 3;
                            continue;
                        }
                        if (bytes[i + 2] === 0x49) {
                            if (allowKana) {
                                mode = MODE_KANA;
                            } else {
                                units.push(0xFFFD);
                                mode = MODE_INVALID_KANA;
                            }
                            i += 3;
                            continue;
                        }
                    }
                    units.push(0xFFFD);
                    i++;
                } else if (byte === SO || byte === SI) {
                    if (useSoSi) {
                        mode = byte === SO ? MODE_KANA : MODE_ASCII;
                    } else {
                        units.push(0xFFFD);
                    }
                    i++;
                } else if (mode === MODE_JIS0208) {
                    if (byte === 0x0A || byte === 0x0D) {
                        units.push(byte);
                        mode = MODE_ASCII;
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
                } else if (mode === MODE_JISROMAN) {
                    if (byte < 0x80) {
                        units.push(byte === 0x5C ? 0x00A5 : byte === 0x7E ? 0x203E : byte);
                    } else {
                        units.push(0xFFFD);
                    }
                    i++;
                } else if (mode === MODE_KANA) {
                    units.push(byte >= 0x21 && byte <= 0x5F ? 0xFF61 + (byte - 0x21) : 0xFFFD);
                    i++;
                } else if (mode === MODE_INVALID_KANA) {
                    units.push(0xFFFD);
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
}

function memo(factory: () => LegacyCodec): () => LegacyCodec {
    let cached: LegacyCodec | null = null;
    return () => cached ??= factory();
}

const codec50220 = memo(() => createISO2022JPCodec(50220));
const codec50221 = memo(() => createISO2022JPCodec(50221));
const codec50222 = memo(() => createISO2022JPCodec(50222));

/**
 * 表示日文 ISO-2022-JP 字符编码（.NET 代码页 50220：不允许半角片假名）。
 */
export default class ISO2022JPEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 50220;
    static readonly #NAME = "iso-2022-jp";
    static readonly #DISPLAY_NAME = "Japanese (JIS)";
    static readonly #NAMES = ["iso-2022-jp", "iso2022-jp", "iso2022jp"];

    public constructor() {
        super(codec50220(), ISO2022JPEncoding.#CODEPAGE, ISO2022JPEncoding.#DISPLAY_NAME, ISO2022JPEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            ISO2022JPEncoding.#CODEPAGE,
            ISO2022JPEncoding.#DISPLAY_NAME,
            ISO2022JPEncoding.#NAME,
            ISO2022JPEncoding.#NAMES,
            new ISO2022JPEncoding()
        ));
    }
}

/**
 * 表示允许通过 ESC ( I 使用 JIS X 0201 半角片假名的 ISO-2022-JP（.NET 代码页 50221）。
 */
export class ISO2022JPKanaEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 50221;
    static readonly #NAME = "csISO2022JP";
    static readonly #DISPLAY_NAME = "Japanese (JIS-Allow 1 byte Kana)";
    static readonly #NAMES = ["csiso2022jp", "iso-2022-jp-kana", "x-iso-2022-jp-kana", "50221"];

    public constructor() {
        super(codec50221(), ISO2022JPKanaEncoding.#CODEPAGE, ISO2022JPKanaEncoding.#DISPLAY_NAME, ISO2022JPKanaEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            ISO2022JPKanaEncoding.#CODEPAGE,
            ISO2022JPKanaEncoding.#DISPLAY_NAME,
            ISO2022JPKanaEncoding.#NAME,
            ISO2022JPKanaEncoding.#NAMES,
            new ISO2022JPKanaEncoding()
        ));
    }
}

/**
 * 表示允许通过 SO/SI 切换 JIS X 0201 半角片假名的 ISO-2022-JP（.NET 代码页 50222）。
 */
export class ISO2022JPSOSIEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 50222;
    static readonly #NAME = "iso-2022-jp-so-si";
    static readonly #DISPLAY_NAME = "Japanese (JIS-Allow 1 byte Kana - SO/SI)";
    static readonly #NAMES = ["iso-2022-jp-so-si", "x-iso-2022-jp-so-si", "iso2022jp-so-si", "50222"];

    public constructor() {
        super(codec50222(), ISO2022JPSOSIEncoding.#CODEPAGE, ISO2022JPSOSIEncoding.#DISPLAY_NAME, ISO2022JPSOSIEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            ISO2022JPSOSIEncoding.#CODEPAGE,
            ISO2022JPSOSIEncoding.#DISPLAY_NAME,
            ISO2022JPSOSIEncoding.#NAME,
            ISO2022JPSOSIEncoding.#NAMES,
            new ISO2022JPSOSIEncoding()
        ));
    }
}
