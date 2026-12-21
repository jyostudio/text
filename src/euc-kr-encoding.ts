import Encoding from "./encoding";
import EncodingInfo from "./encoding-info";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding";
import { CP949_CHUNKS, CP949_OVERRIDES } from "./euc-kr-tables";
import { DbcsTable, buildEncodeMap, buildSlots, decodeDbcs, encodeWithMap } from "./dbcs-codec";

const CP949_LEAD_MIN = 0x81;
const CP949_LEAD_MAX = 0xFE;
const CP949_COLUMNS = 178;

let cachedCodec: LegacyCodec | null = null;

/**
 * 将 CP949 尾字节转换为列号。
 * @param byte 尾字节。
 * @returns 列号；非法时返回 -1。
 */
function cp949TrailIndex(byte: number): number {
    if (byte >= 0x41 && byte <= 0x5A) {
        return byte - 0x41;
    }
    if (byte >= 0x61 && byte <= 0x7A) {
        return 26 + (byte - 0x61);
    }
    if (byte >= 0x81 && byte <= 0xFE) {
        return 52 + (byte - 0x81);
    }
    return -1;
}

/**
 * 将 CP949 槽位索引转换为打包后的双字节。
 * @param index 槽位索引。
 * @returns 打包字节。
 */
function cp949PackIndex(index: number): number {
    const row = Math.floor(index / CP949_COLUMNS);
    const col = index % CP949_COLUMNS;
    const lead = CP949_LEAD_MIN + row;
    const trail = col < 26 ? 0x41 + col : col < 52 ? 0x61 + (col - 26) : 0x81 + (col - 52);
    return (lead << 8) | trail;
}

/**
 * 获取 EUC-KR / CP949 编解码器。
 * @returns 编解码器。
 */
function getEUCKRCodec(): LegacyCodec {
    if (cachedCodec !== null) {
        return cachedCodec;
    }

    const slots = buildSlots(CP949_CHUNKS, 126 * CP949_COLUMNS);
    const single: (string | undefined)[] = new Array(256);
    for (let i = 0; i < 0x80; i++) {
        single[i] = String.fromCharCode(i);
    }
    const table: DbcsTable = {
        single,
        slots,
        columns: CP949_COLUMNS,
        leadIndex: (byte) => (byte >= CP949_LEAD_MIN && byte <= CP949_LEAD_MAX ? byte - CP949_LEAD_MIN : -1),
        trailIndex: cp949TrailIndex
    };
    let encodeMap: Map<string, number> | null = null;

    cachedCodec = {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 0x80; i++) {
                    initial.set(String.fromCharCode(i), i);
                }
                encodeMap = buildEncodeMap(slots, cp949PackIndex, CP949_OVERRIDES, initial);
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
 * 表示韩文 EUC-KR / CP949 字符编码。
 */
export default class EUCKREncoding extends LegacyEncoding {
    static #CODEPAGE = 949;
    static #NAME = "euc-kr";
    static #DISPLAY_NAME = "Korean (EUC)";
    static #NAMES = [
        "euc-kr",
        "euckr",
        "euc_kr",
        "x-euc-kr",
        "cp949",
        "ms949",
        "windows-949",
        "ks_c_5601-1987",
        "ksc5601",
        "ksc_5601",
        "korean",
        "cseuckr",
        "csksc56011987",
        "iso-ir-149"
    ];

    public constructor() {
        super(
            getEUCKRCodec(),
            EUCKREncoding.#CODEPAGE,
            EUCKREncoding.#DISPLAY_NAME,
            EUCKREncoding.#NAME
        );
    }

    static {
        const encoding = new EUCKREncoding();
        Encoding.registerEncoding(new EncodingInfo(
            EUCKREncoding.#CODEPAGE,
            EUCKREncoding.#DISPLAY_NAME,
            EUCKREncoding.#NAME,
            EUCKREncoding.#NAMES,
            encoding
        ));
        Encoding.registerEncoding(new EncodingInfo(
            51949,
            EUCKREncoding.#DISPLAY_NAME,
            EUCKREncoding.#NAME,
            ["euc-kr", "euckr"],
            encoding
        ));
        Encoding.registerEncoding(new EncodingInfo(
            20949,
            "Korean (Wansung)",
            "x-cp20949",
            ["x-cp20949", "ks_c_5601-1987", "ksc5601"],
            encoding
        ));
    }
}
