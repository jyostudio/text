import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import { GB2312_TABLE } from "./gb2312-table.js";

const GB2312_LEAD_MIN = 0xA1;
const GB2312_LEAD_MAX = 0xF7;
const GB2312_TRAIL_MIN = 0xA1;
const GB2312_TRAIL_MAX = 0xFE;
const GB2312_COLUMNS = 94;

let encodeMap: Map<number, number> | null = null;

/**
 * 获取 GB2312 的 Unicode 码元到表索引的反向映射。
 * @returns 反向映射表。
 */
function getEncodeMap(): Map<number, number> {
    if (encodeMap === null) {
        const map = new Map<number, number>();
        for (let i = 0; i < GB2312_TABLE.length; i++) {
            const code = GB2312_TABLE.charCodeAt(i);
            if (code !== 0) {
                map.set(code, i);
            }
        }
        encodeMap = map;
    }
    return encodeMap;
}

/**
 * 将字符串严格编码为 GB2312-80 字节序列。超出 GB2312 字符集的字符按 `?` 替换。
 * @param text 待编码的字符串。
 * @returns 编码后的字节数组。
 */
function encodeGB2312(text: string): Uint8Array {
    const map = getEncodeMap();
    const out = new Uint8Array(text.length * 2);
    let pos = 0;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code < 0x80) {
            out[pos++] = code;
            continue;
        }

        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
            const next = text.charCodeAt(i + 1);
            if (next >= 0xDC00 && next <= 0xDFFF) {
                out[pos++] = 0x3F;
                i++;
                continue;
            }
        }

        const index = map.get(code);
        if (index === undefined) {
            out[pos++] = 0x3F;
        } else {
            out[pos++] = Math.floor(index / GB2312_COLUMNS) + GB2312_LEAD_MIN;
            out[pos++] = (index % GB2312_COLUMNS) + GB2312_TRAIL_MIN;
        }
    }
    return pos === out.length ? out : out.slice(0, pos);
}

/**
 * 将 GB2312-80 字节序列严格解码为字符串。非法字节序列替换为 U+FFFD。
 * @param bytes 源字节数组。
 * @param start 起始字节位置。
 * @param count 要解码的字节数。
 * @returns 解码后的字符串。
 */
function decodeGB2312(bytes: Uint8Array, start: number, count: number): string {
    const end = start + count;
    const units: number[] = [];
    let result = "";
    let i = start;
    while (i < end) {
        const first = bytes[i];
        if (first < 0x80) {
            units.push(first);
            i++;
        } else if (first >= GB2312_LEAD_MIN && first <= GB2312_LEAD_MAX && i + 1 < end) {
            const second = bytes[i + 1];
            if (second >= GB2312_TRAIL_MIN && second <= GB2312_TRAIL_MAX) {
                const mapped = GB2312_TABLE.charCodeAt((first - GB2312_LEAD_MIN) * GB2312_COLUMNS + (second - GB2312_TRAIL_MIN));
                units.push(mapped === 0 ? 0xFFFD : mapped);
                i += 2;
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

/**
 * 创建严格 GB2312-80 编解码器。
 * @returns 编解码器。
 */
function createGB2312Codec(): LegacyCodec {
    return {
        encode: encodeGB2312,
        decode: decodeGB2312
    };
}

/**
 * 表示简体中文 GB2312-80 字符编码。
 * 只允许 GB2312 字符集内的字符；GBK 扩展字符按 `?` 替换，解码时视为非法序列。
 */
export default class GB2312Encoding extends LegacyEncoding {
    static #CODEPAGE = 20936;
    static #NAME = "gb2312";
    static #DISPLAY_NAME = "Chinese Simplified (GB2312-80)";
    static #NAMES = [
        "gb2312",
        "gb_2312",
        "gb_2312-80",
        "csgb2312",
        "csiso58gb231280",
        "iso-ir-58",
        "x-cp20936"
    ];

    public constructor() {
        super(
            createGB2312Codec(),
            GB2312Encoding.#CODEPAGE,
            GB2312Encoding.#DISPLAY_NAME,
            GB2312Encoding.#NAME
        );
    }

    static {
        const encoding = new GB2312Encoding();
        Encoding.registerEncoding(new EncodingInfo(
            GB2312Encoding.#CODEPAGE,
            GB2312Encoding.#DISPLAY_NAME,
            GB2312Encoding.#NAME,
            GB2312Encoding.#NAMES,
            encoding
        ));
    }
}

/**
 * 表示简体中文 EUC-CN 字符编码（.NET 代码页 51936，与 GB2312-80 使用相同映射但为独立实例）。
 */
export class EUCCNEncoding extends LegacyEncoding {
    static readonly #CODEPAGE = 51936;
    static readonly #NAME = "euc-cn";
    static readonly #DISPLAY_NAME = "Chinese Simplified (EUC-CN)";
    static readonly #NAMES = ["euc-cn", "euccn", "x-cp51936", "51936"];

    public constructor() {
        super(createGB2312Codec(), EUCCNEncoding.#CODEPAGE, EUCCNEncoding.#DISPLAY_NAME, EUCCNEncoding.#NAME);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            EUCCNEncoding.#CODEPAGE,
            EUCCNEncoding.#DISPLAY_NAME,
            EUCCNEncoding.#NAME,
            EUCCNEncoding.#NAMES,
            new EUCCNEncoding()
        ));
    }
}
