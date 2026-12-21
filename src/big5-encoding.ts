import Encoding from "./encoding";
import EncodingInfo from "./encoding-info";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding";
import { BIG5_CHUNKS, BIG5_EXTRAS, BIG5_OVERRIDES } from "./big5-tables";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec";

const BIG5_LEAD_MIN = 0x81;
const BIG5_LEAD_MAX = 0xFE;
const BIG5_COLUMNS = 157;

let cachedCodec: LegacyCodec | null = null;

/**
 * 将 Big5 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function big5TrailIndex(byte: number): number {
    if (byte >= 0x40 && byte <= 0x7E) {
        return byte - 0x40;
    }
    if (byte >= 0xA1 && byte <= 0xFE) {
        return 63 + (byte - 0xA1);
    }
    return -1;
}

/**
 * 将 Big5 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function big5PackIndex(index: number): number {
    const row = Math.floor(index / BIG5_COLUMNS);
    const col = index % BIG5_COLUMNS;
    const lead = BIG5_LEAD_MIN + row;
    const trail = col < 63 ? 0x40 + col : 0xA1 + (col - 63);
    return (lead << 8) | trail;
}

/**
 * 获取 Big5 编解码器。
 * @returns 编解码器。
 */
function getBig5Codec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const slots = buildSlots(BIG5_CHUNKS, 126 * BIG5_COLUMNS, BIG5_EXTRAS);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    const table: DbcsTable = {
        single,
        slots,
        columns: BIG5_COLUMNS,
        leadIndex: (byte) => (byte >= BIG5_LEAD_MIN && byte <= BIG5_LEAD_MAX ? byte - BIG5_LEAD_MIN : -1),
        trailIndex: big5TrailIndex
    };
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 0x80; i++) {
                    initial.set(String.fromCharCode(i), i);
                }
                encodeMap = buildEncodeMap(slots, big5PackIndex, BIG5_OVERRIDES, initial);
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
 * 表示繁体中文 Big5（含 Big5-HKSCS）字符编码。
 */
export default class Big5Encoding extends LegacyEncoding {
    static #CODEPAGE = 950;
    static #NAME = "big5";
    static #DISPLAY_NAME = "Traditional Chinese (Big5)";
    static #NAMES = [
        "big5",
        "big-5",
        "big5-hkscs",
        "big5hkscs",
        "cp950",
        "ms950",
        "windows-950",
        "csbig5",
        "cnbig5",
        "xxbig5",
        "x-x-big5"
    ];

    public constructor() {
        super(
            getBig5Codec(),
            Big5Encoding.#CODEPAGE,
            Big5Encoding.#DISPLAY_NAME,
            Big5Encoding.#NAME
        );
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            Big5Encoding.#CODEPAGE,
            Big5Encoding.#DISPLAY_NAME,
            Big5Encoding.#NAME,
            Big5Encoding.#NAMES,
            new Big5Encoding()
        ));
    }
}
