import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import { GBK_CHUNKS, GBK_OVERRIDES } from "./gbk-tables.js";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec.js";

const GBK_LEAD_MIN = 0x81;
const GBK_LEAD_MAX = 0xFE;
const GBK_COLUMNS = 190;

let cachedCodec: LegacyCodec | null = null;

/**
 * 将 GBK 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function gbkTrailIndex(byte: number): number {
    if (byte >= 0x40 && byte <= 0x7E) {
        return byte - 0x40;
    }
    if (byte >= 0x80 && byte <= 0xFE) {
        return 63 + (byte - 0x80);
    }
    return -1;
}

/**
 * 将 GBK 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function gbkPackIndex(index: number): number {
    const row = Math.floor(index / GBK_COLUMNS);
    const col = index % GBK_COLUMNS;
    const lead = GBK_LEAD_MIN + row;
    const trail = col < 63 ? 0x40 + col : 0x80 + (col - 63);
    return (lead << 8) | trail;
}

/**
 * 获取 GBK 编解码器。
 * @returns 编解码器。
 */
function getGBKCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const slots = buildSlots(GBK_CHUNKS, 126 * GBK_COLUMNS);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    single[0x80] = "€";
    const table: DbcsTable = {
        single,
        slots,
        columns: GBK_COLUMNS,
        leadIndex: (byte) => (byte >= GBK_LEAD_MIN && byte <= GBK_LEAD_MAX ? byte - GBK_LEAD_MIN : -1),
        trailIndex: gbkTrailIndex
    };
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 0x80; i++) {
                    initial.set(String.fromCharCode(i), i);
                }
                encodeMap = buildEncodeMap(slots, gbkPackIndex, GBK_OVERRIDES, initial);
                encodeMap.set("€", 0x80);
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
 * 表示简体中文 GBK / GB2312 字符编码。
 */
export default class GBKEncoding extends LegacyEncoding {
    static #CODEPAGE = 936;
    static #NAME = "gbk";
    static #DISPLAY_NAME = "Chinese Simplified (GBK)";
    static #NAMES = [
        "gbk",
        "cp936",
        "ms936",
        "windows-936",
        "x-gbk"
    ];

    public constructor() {
        super(
            getGBKCodec(),
            GBKEncoding.#CODEPAGE,
            GBKEncoding.#DISPLAY_NAME,
            GBKEncoding.#NAME
        );
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            GBKEncoding.#CODEPAGE,
            GBKEncoding.#DISPLAY_NAME,
            GBKEncoding.#NAME,
            GBKEncoding.#NAMES,
            new GBKEncoding()
        ));
    }
}
