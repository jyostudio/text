import Encoding from "./encoding";
import EncodingInfo from "./encoding-info";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding";
import { CP949_CHUNKS } from "./euc-kr-tables";
import { appendUnits, buildSlots } from "./dbcs-codec";

const CP949_COLUMNS = 178;
const KS_COLUMNS = 94;

let cachedCodec: LegacyCodec | null = null;

/**
 * 计算 KS X 1001 区位在 CP949 展开表中的索引。
 * @param row 行号（0-93）。
 * @param col 列号（0-93）。
 * @returns 槽位索引。
 */
function ksSlotIndex(row: number, col: number): number {
    return (0x20 + row) * CP949_COLUMNS + (84 + col);
}

/**
 * 获取 ISO-2022-KR 编解码器。
 * @returns 编解码器。
 */
function getISO2022KRCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const cp949 = buildSlots(CP949_CHUNKS, 126 * CP949_COLUMNS);
    let encodeMap: Map<number, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const map = new Map<number, number>();
                for (let row = 0; row < KS_COLUMNS; row++) {
                    for (let col = 0; col < KS_COLUMNS; col++) {
                        const mapped = cp949[ksSlotIndex(row, col)];
                        if (mapped !== undefined && mapped.length === 1) {
                            const code = mapped.charCodeAt(0);
                            if (!map.has(code)) {
                                map.set(code, ((0x21 + row) << 8) | (0x21 + col));
                            }
                        }
                    }
                }
                encodeMap = map;
            }

            const out = new Uint8Array(text.length * 4 + 8);
            let pos = 0;
            let designated = false;
            let koreanMode = false;
            const toAscii = (): void => {
                if (koreanMode) {
                    out[pos++] = 0x0F;
                    koreanMode = false;
                }
            };

            for (let i = 0; i < text.length;) {
                const codePoint = text.codePointAt(i) as number;
                i += codePoint > 0xFFFF ? 2 : 1;
                if (codePoint < 0x80) {
                    toAscii();
                    out[pos++] = codePoint;
                    continue;
                }

                const packed = codePoint <= 0xFFFF ? encodeMap.get(codePoint) : undefined;
                if (packed === undefined) {
                    toAscii();
                    out[pos++] = 0x3F;
                    continue;
                }

                if (!designated) {
                    out[pos++] = 0x1B;
                    out[pos++] = 0x24;
                    out[pos++] = 0x29;
                    out[pos++] = 0x43;
                    designated = true;
                }
                if (!koreanMode) {
                    out[pos++] = 0x0E;
                    koreanMode = true;
                }
                out[pos++] = (packed >>> 8) & 0xFF;
                out[pos++] = packed & 0xFF;
            }
            toAscii();
            return pos === out.length ? out : out.slice(0, pos);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            let i = start;
            let koreanMode = false;
            while (i < end) {
                const byte = bytes[i];
                if (byte === 0x1B) {
                    if (i + 3 < end && bytes[i + 1] === 0x24 && bytes[i + 2] === 0x29 && bytes[i + 3] === 0x43) {
                        i += 4;
                    } else {
                        units.push(0xFFFD);
                        i++;
                    }
                } else if (byte === 0x0E) {
                    koreanMode = true;
                    i++;
                } else if (byte === 0x0F) {
                    koreanMode = false;
                    i++;
                } else if (koreanMode) {
                    if (byte >= 0x21 && byte <= 0x7E && i + 1 < end && bytes[i + 1] >= 0x21 && bytes[i + 1] <= 0x7E) {
                        const mapped = cp949[ksSlotIndex(byte - 0x21, bytes[i + 1] - 0x21)];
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
 * 表示韩文 ISO-2022-KR 字符编码。
 */
export default class ISO2022KREncoding extends LegacyEncoding {
    static #CODEPAGE = 50225;
    static #NAME = "iso-2022-kr";
    static #DISPLAY_NAME = "Korean (ISO)";
    static #NAMES = ["iso-2022-kr", "iso2022-kr", "iso2022kr", "csiso2022kr"];

    public constructor() {
        super(
            getISO2022KRCodec(),
            ISO2022KREncoding.#CODEPAGE,
            ISO2022KREncoding.#DISPLAY_NAME,
            ISO2022KREncoding.#NAME
        );
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            ISO2022KREncoding.#CODEPAGE,
            ISO2022KREncoding.#DISPLAY_NAME,
            ISO2022KREncoding.#NAME,
            ISO2022KREncoding.#NAMES,
            new ISO2022KREncoding()
        ));
    }
}
