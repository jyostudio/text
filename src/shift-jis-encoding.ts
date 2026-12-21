import Encoding from "./encoding";
import EncodingInfo from "./encoding-info";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding";
import { CP932_CHUNKS, CP932_OVERRIDES, CP932_SINGLE_CHUNKS } from "./shift-jis-tables";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec";

const CP932_COLUMNS = 188;

let cachedCodec: LegacyCodec | null = null;

/**
 * 将 CP932 首字节转换为行号。
 * @param byte 首字节。
 * @returns 行号；不是双字节首字节时返回 -1。
 */
function cp932LeadIndex(byte: number): number {
    if (byte >= 0x81 && byte <= 0x9F) {
        return byte - 0x81;
    }
    if (byte >= 0xE0 && byte <= 0xFC) {
        return 31 + (byte - 0xE0);
    }
    return -1;
}

/**
 * 将 CP932 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function cp932TrailIndex(byte: number): number {
    if (byte >= 0x40 && byte <= 0x7E) {
        return byte - 0x40;
    }
    if (byte >= 0x80 && byte <= 0xFC) {
        return 63 + (byte - 0x80);
    }
    return -1;
}

/**
 * 将 CP932 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function cp932PackIndex(index: number): number {
    const row = Math.floor(index / CP932_COLUMNS);
    const col = index % CP932_COLUMNS;
    const lead = row < 31 ? 0x81 + row : 0xE0 + (row - 31);
    const trail = col < 63 ? 0x40 + col : 0x80 + (col - 63);
    return (lead << 8) | trail;
}

/**
 * 获取 Shift_JIS / CP932 编解码器。
 * @returns 编解码器。
 */
function getShiftJISCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const single = buildSlots(CP932_SINGLE_CHUNKS, 256);
    const slots = buildSlots(CP932_CHUNKS, 60 * CP932_COLUMNS);
    const table: DbcsTable = {
        single,
        slots,
        columns: CP932_COLUMNS,
        leadIndex: cp932LeadIndex,
        trailIndex: cp932TrailIndex
    };
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 256; i++) {
                    const value = single[i];
                    if (value !== undefined && !initial.has(value)) {
                        initial.set(value, i);
                    }
                }
                encodeMap = buildEncodeMap(slots, cp932PackIndex, CP932_OVERRIDES, initial);
            }
            return encodeWithMap(text, encodeMap, 2);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            return decodeDbcs(bytes, start, count, table);
        }
    };
    return cachedCodec;
}

/**
 * 表示日文 Shift_JIS / CP932 字符编码。
 */
export default class ShiftJISEncoding extends LegacyEncoding {
    static #CODEPAGE = 932;
    static #NAME = "shift_jis";
    static #DISPLAY_NAME = "Japanese (Shift-JIS)";
    static #NAMES = [
        "shift_jis",
        "shift-jis",
        "shiftjis",
        "sjis",
        "csshiftjis",
        "ms_kanji",
        "mskanji",
        "x-sjis",
        "ms932",
        "windows-31j",
        "cp932",
        "windows932"
    ];

    public constructor() {
        super(
            getShiftJISCodec(),
            ShiftJISEncoding.#CODEPAGE,
            ShiftJISEncoding.#DISPLAY_NAME,
            ShiftJISEncoding.#NAME
        );
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            ShiftJISEncoding.#CODEPAGE,
            ShiftJISEncoding.#DISPLAY_NAME,
            ShiftJISEncoding.#NAME,
            ShiftJISEncoding.#NAMES,
            new ShiftJISEncoding()
        ));
    }
}
