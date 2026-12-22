import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import { GB18030_CHUNKS, GB18030_OVERRIDES, GB18030_RANGES } from "./gbk-tables.js";
import { buildEncodeMap, buildSlots, appendUnits } from "./dbcs-codec.js";

const GB_LEAD_MIN = 0x81;
const GB_LEAD_MAX = 0xFE;
const GB_COLUMNS = 190;

let cachedCodec: LegacyCodec | null = null;

/**
 * 将 GB18030 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function gbTrailIndex(byte: number): number {
    if (byte >= 0x40 && byte <= 0x7E) {
        return byte - 0x40;
    }
    if (byte >= 0x80 && byte <= 0xFE) {
        return 63 + (byte - 0x80);
    }
    return -1;
}

/**
 * 将 GB 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function gbPackIndex(index: number): number {
    const row = Math.floor(index / GB_COLUMNS);
    const col = index % GB_COLUMNS;
    const lead = GB_LEAD_MIN + row;
    const trail = col < 63 ? 0x40 + col : 0x80 + (col - 63);
    return (lead << 8) | trail;
}

/**
 * 根据四字节指针查找 Unicode 范围。
 * @param pointer 四字节指针。
 * @returns 范围项 `[pointerStart, codePointStart, length]` 或 null。
 */
function findRangeByPointer(pointer: number): number[] | null {
    let low = 0;
    let high = GB18030_RANGES.length - 1;
    while (low <= high) {
        const mid = (low + high) >> 1;
        const range = GB18030_RANGES[mid];
        if (pointer < range[0]) {
            high = mid - 1;
        } else if (pointer >= range[0] + range[2]) {
            low = mid + 1;
        } else {
            return range;
        }
    }
    return null;
}

/**
 * 根据 Unicode 码点查找四字节范围。
 * @param codePoint Unicode 码点。
 * @returns 范围项 `[pointerStart, codePointStart, length]` 或 null。
 */
function findRangeByCodePoint(codePoint: number): number[] | null {
    let low = 0;
    let high = GB18030_RANGES.length - 1;
    while (low <= high) {
        const mid = (low + high) >> 1;
        const range = GB18030_RANGES[mid];
        if (codePoint < range[1]) {
            high = mid - 1;
        } else if (codePoint >= range[1] + range[2]) {
            low = mid + 1;
        } else {
            return range;
        }
    }
    return null;
}

/**
 * 获取 GB18030 编解码器。
 * @returns 编解码器。
 */
function getGB18030Codec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const slots = buildSlots(GB18030_CHUNKS, 126 * GB_COLUMNS);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    single[0x80] = "€";
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                encodeMap = buildEncodeMap(slots, gbPackIndex, GB18030_OVERRIDES);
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

                const packed = encodeMap.get(ch);
                if (packed !== undefined) {
                    out[pos++] = (packed >>> 8) & 0xFF;
                    out[pos++] = packed & 0xFF;
                    continue;
                }

                const range = findRangeByCodePoint(codePoint);
                if (range === null) {
                    out[pos++] = 0x3F;
                    continue;
                }

                let pointer = range[0] + (codePoint - range[1]);
                const d4 = pointer % 10;
                pointer = Math.floor(pointer / 10);
                const b3 = (pointer % 126) + 0x81;
                pointer = Math.floor(pointer / 126);
                const d2 = pointer % 10;
                const b1 = Math.floor(pointer / 10) + 0x81;
                out[pos++] = b1;
                out[pos++] = 0x30 + d2;
                out[pos++] = b3;
                out[pos++] = 0x30 + d4;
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
                const singleValue = single[first];
                if (singleValue !== undefined) {
                    appendUnits(units, singleValue);
                    i++;
                } else if (first >= GB_LEAD_MIN && first <= GB_LEAD_MAX) {
                    if (i + 1 < end) {
                        const second = bytes[i + 1];
                        if (second >= 0x30 && second <= 0x39) {
                            if (i + 3 < end) {
                                const third = bytes[i + 2];
                                const fourth = bytes[i + 3];
                                if (third >= 0x81 && third <= 0xFE && fourth >= 0x30 && fourth <= 0x39) {
                                    const pointer = (((first - 0x81) * 10 + (second - 0x30)) * 126 + (third - 0x81)) * 10 + (fourth - 0x30);
                                    const range = findRangeByPointer(pointer);
                                    if (range !== null) {
                                        const codePoint = range[1] + (pointer - range[0]);
                                        if (codePoint > 0xFFFF) {
                                            const value = codePoint - 0x10000;
                                            units.push(0xD800 + (value >> 10), 0xDC00 + (value & 0x3FF));
                                        } else {
                                            units.push(codePoint);
                                        }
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
                        } else {
                            const col = gbTrailIndex(second);
                            const mapped = col >= 0 ? slots[(first - GB_LEAD_MIN) * GB_COLUMNS + col] : undefined;
                            if (mapped !== undefined) {
                                appendUnits(units, mapped);
                                i += 2;
                            } else {
                                units.push(0xFFFD);
                                if (second < 0x80) {
                                    i++;
                                } else {
                                    i += 2;
                                }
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
 * 表示简体中文 GB18030 字符编码。
 */
export default class GB18030Encoding extends LegacyEncoding {
    static #CODEPAGE = 54936;
    static #NAME = "gb18030";
    static #DISPLAY_NAME = "Chinese Simplified (GB18030)";
    static #NAMES = ["gb18030", "gb-18030", "gb_18030", "csgb18030"];

    public constructor() {
        super(
            getGB18030Codec(),
            GB18030Encoding.#CODEPAGE,
            GB18030Encoding.#DISPLAY_NAME,
            GB18030Encoding.#NAME
        );
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            GB18030Encoding.#CODEPAGE,
            GB18030Encoding.#DISPLAY_NAME,
            GB18030Encoding.#NAME,
            GB18030Encoding.#NAMES,
            new GB18030Encoding()
        ));
    }
}
