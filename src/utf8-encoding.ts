import overload from "@jyostudio/overload";
import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";

const nativeTextEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
const nativeTextDecoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8", { ignoreBOM: true }) : null;

/**
 * 将 UTF-16 码元数组转换为字符串。
 * @param units 待转换的 UTF-16 码元。
 * @returns 转换后的字符串。
 */
function codeUnitsToString(units: number[]): string {
    let result = "";
    for (let i = 0; i < units.length; i += 4096) {
        result += String.fromCharCode.apply(null, units.slice(i, i + 4096));
    }
    return result;
}

/**
 * 计算字符串的 UTF-8 字节数。未配对的代理项按 U+FFFD 计入。
 * @param str 待计算的字符串。
 * @returns UTF-8 编码后的字节数。
 */
function utf8ByteCount(str: string): number {
    let count = 0;
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code < 0x80) {
            count += 1;
        } else if (code < 0x800) {
            count += 2;
        } else if (code >= 0xD800 && code <= 0xDBFF) {
            const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
            if (next >= 0xDC00 && next <= 0xDFFF) {
                count += 4;
                i++;
            } else {
                count += 3;
            }
        } else {
            count += 3;
        }
    }
    return count;
}

/**
 * 将字符串编码为 UTF-8。
 * @param str 待编码的字符串。
 * @returns UTF-8 字节数组。
 */
function encodeUTF8(str: string): Uint8Array {
    const out = new Uint8Array(str.length * 3);
    let pos = 0;
    for (let i = 0; i < str.length; i++) {
        let code = str.charCodeAt(i);
        if (code < 0x80) {
            out[pos++] = code;
        } else if (code < 0x800) {
            out[pos++] = 0xC0 | (code >> 6);
            out[pos++] = 0x80 | (code & 0x3F);
        } else if (code >= 0xD800 && code <= 0xDBFF) {
            const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
            if (next >= 0xDC00 && next <= 0xDFFF) {
                code = 0x10000 + ((code - 0xD800) << 10) + (next - 0xDC00);
                out[pos++] = 0xF0 | (code >> 18);
                out[pos++] = 0x80 | ((code >> 12) & 0x3F);
                out[pos++] = 0x80 | ((code >> 6) & 0x3F);
                out[pos++] = 0x80 | (code & 0x3F);
                i++;
            } else {
                out[pos++] = 0xEF;
                out[pos++] = 0xBF;
                out[pos++] = 0xBD;
            }
        } else if (code >= 0xDC00 && code <= 0xDFFF) {
            out[pos++] = 0xEF;
            out[pos++] = 0xBF;
            out[pos++] = 0xBD;
        } else {
            out[pos++] = 0xE0 | (code >> 12);
            out[pos++] = 0x80 | ((code >> 6) & 0x3F);
            out[pos++] = 0x80 | (code & 0x3F);
        }
    }
    return pos === out.length ? out : out.slice(0, pos);
}

/**
 * 按 WHATWG 替换语义解码 UTF-8。
 * @param bytes 源字节数组。
 * @param start 起始位置。
 * @param end 结束位置（不含）。
 * @returns 解码后的字符串。
 */
function decodeUTF8(bytes: Uint8Array, start: number, end: number): string {
    const units: number[] = [];
    let codePoint = 0;
    let needed = 0;
    let lower = 0x80;
    let upper = 0xBF;
    let i = start;

    const emit = (cp: number): void => {
        if (cp > 0xFFFF) {
            const value = cp - 0x10000;
            units.push(0xD800 + (value >> 10), 0xDC00 + (value & 0x3FF));
        } else {
            units.push(cp);
        }
    };

    while (i < end) {
        const byte = bytes[i];
        if (needed === 0) {
            i++;
            if (byte <= 0x7F) {
                emit(byte);
            } else if (byte >= 0xC2 && byte <= 0xDF) {
                needed = 1;
                codePoint = byte & 0x1F;
                lower = 0x80;
                upper = 0xBF;
            } else if (byte >= 0xE0 && byte <= 0xEF) {
                needed = 2;
                codePoint = byte & 0x0F;
                lower = byte === 0xE0 ? 0xA0 : 0x80;
                upper = byte === 0xED ? 0x9F : 0xBF;
            } else if (byte >= 0xF0 && byte <= 0xF4) {
                needed = 3;
                codePoint = byte & 0x07;
                lower = byte === 0xF0 ? 0x90 : 0x80;
                upper = byte === 0xF4 ? 0x8F : 0xBF;
            } else {
                emit(0xFFFD);
            }
        } else if (byte < lower || byte > upper) {
            needed = 0;
            codePoint = 0;
            lower = 0x80;
            upper = 0xBF;
            emit(0xFFFD);
        } else {
            codePoint = (codePoint << 6) | (byte & 0x3F);
            needed--;
            lower = 0x80;
            upper = 0xBF;
            i++;
            if (needed === 0) {
                emit(codePoint);
                codePoint = 0;
            }
        }
    }

    if (needed !== 0) {
        emit(0xFFFD);
    }
    return codeUnitsToString(units);
}

/**
 * 按替换语义计算 UTF-8 字节序列解码后的 UTF-16 码元数。
 * @param bytes 源字节数组。
 * @param start 起始位置。
 * @param end 结束位置（不含）。
 * @returns 解码后的 UTF-16 码元数。
 */
function utf8CharCount(bytes: Uint8Array, start: number, end: number): number {
    let count = 0;
    let codePoint = 0;
    let needed = 0;
    let lower = 0x80;
    let upper = 0xBF;
    let i = start;

    while (i < end) {
        const byte = bytes[i];
        if (needed === 0) {
            i++;
            if (byte <= 0x7F) {
                count += 1;
            } else if (byte >= 0xC2 && byte <= 0xDF) {
                needed = 1;
                codePoint = byte & 0x1F;
                lower = 0x80;
                upper = 0xBF;
            } else if (byte >= 0xE0 && byte <= 0xEF) {
                needed = 2;
                codePoint = byte & 0x0F;
                lower = byte === 0xE0 ? 0xA0 : 0x80;
                upper = byte === 0xED ? 0x9F : 0xBF;
            } else if (byte >= 0xF0 && byte <= 0xF4) {
                needed = 3;
                codePoint = byte & 0x07;
                lower = byte === 0xF0 ? 0x90 : 0x80;
                upper = byte === 0xF4 ? 0x8F : 0xBF;
            } else {
                count += 1;
            }
        } else if (byte < lower || byte > upper) {
            needed = 0;
            codePoint = 0;
            lower = 0x80;
            upper = 0xBF;
            count += 1;
        } else {
            codePoint = (codePoint << 6) | (byte & 0x3F);
            needed--;
            lower = 0x80;
            upper = 0xBF;
            i++;
            if (needed === 0) {
                count += codePoint > 0xFFFF ? 2 : 1;
                codePoint = 0;
            }
        }
    }

    if (needed !== 0) {
        count += 1;
    }
    return count;
}

/**
 * 表示 Unicode 字符的 UTF-8 字符编码。
 */
export default class UTF8Encoding extends Encoding {
    /**
     * [私有]构造函数的重载实现。
     */
    private static readonly constructorOverload = overload()
        .add([], function (this: UTF8Encoding) {
            this.#emitUTF8Identifier = false;
        })
        .add([Boolean], function (this: UTF8Encoding, encoderShouldEmitUTF8Identifier: boolean) {
            this.#emitUTF8Identifier = encoderShouldEmitUTF8Identifier;
        })
        .compile();

    /**
     * [私有]计算编码字节数的重载实现。
     */
    private static readonly getByteCountOverload = overload([String], function (s: string): number {
        return utf8ByteCount(s);
    }).compile();

    /**
     * [私有]编码字符串的重载实现。
     */
    private static readonly getBytesOverload = overload()
        .add([String], function (s: string): Uint8Array {
            return UTF8Encoding.#stringToUnit8Array(s);
        })
        .add([String, Number, Number], function (s: string, index: number, count: number): Uint8Array {
            if (index < 0 || count < 0 || index + count > s.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return UTF8Encoding.#stringToUnit8Array(s.substring(index, index + count));
        })
        .compile();

    /**
     * [私有]计算解码字符数的重载实现。
     */
    private static readonly getCharCountOverload = overload()
        .add([Uint8Array], function (bytes: Uint8Array): number {
            return utf8CharCount(bytes, 0, bytes.byteLength);
        })
        .add([Uint8Array, Number, Number], function (bytes: Uint8Array, index: number, count: number): number {
            if (index < 0 || count < 0 || index + count > bytes.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return utf8CharCount(bytes, index, index + count);
        })
        .compile();

    /**
     * [私有]获取 UTF-8 前导码的重载实现。
     */
    private static readonly getPreambleOverload = overload([], function (this: UTF8Encoding): Uint8Array {
        return this.#emitUTF8Identifier ? new Uint8Array([0xEF, 0xBB, 0xBF]) : new Uint8Array(0);
    }).compile();

    /**
     * [私有]解码字节数组的重载实现。
     */
    private static readonly getStringOverload = overload()
        .add([Uint8Array], function (bytes: Uint8Array): string {
            return UTF8Encoding.#uint8ArrayToString(bytes);
        })
        .add([Uint8Array, Number, Number], function (bytes: Uint8Array, index: number, count: number): string {
            if (index < 0 || count < 0 || index + count > bytes.byteLength) {
                throw new RangeError("索引或数量超出范围。");
            }

            return UTF8Encoding.#uint8ArrayToString(bytes, index, count);
        })
        .compile();

    /**
     * [私有]UTF-8 编码的代码页标识符。
     */
    static #UTF8_CODEPAGE = 65001;

    /**
     * [私有]UTF-8 编码的名称。
     */
    static #NAME = "utf-8";

    /**
     * [私有]UTF-8 编码的用户可读说明。
     */
    static #DISPLAY_NAME = "Unicode (UTF-8)";

    /**
     * [私有]UTF-8 编码的别名名称列表。
     */
    static #NAMES = ["utf-8", "utf8", "utf_8"];

    /**
     * [私有]指示是否提供一个 Unicode 字节顺序标记 (BOM)。
     */
    #emitUTF8Identifier = false;

    /**
     * 获取 UTF-8 编码的代码页标识符。
     * @returns UTF-8 编码的代码页标识符。
     */
    public override get codePage() {
        return UTF8Encoding.#UTF8_CODEPAGE;
    }

    /**
     * 获取 UTF-8 编码的名称。
     * @returns UTF-8 编码的名称。
     */
    public override get bodyName() {
        return UTF8Encoding.#NAME;
    }

    /**
     * 获取 UTF-8 编码的显示名称。
     * @returns UTF-8 编码的显示名称。
     */
    public override get encodingName() {
        return UTF8Encoding.#DISPLAY_NAME;
    }

    /**
     * 获取与邮件代理头标记一起使用的当前编码的名称。
     * @return 与邮件代理头标记一起使用的当前 Encoding 的名称。 - 或 - 如果当前 Encoding 无法使用，则为空字符串 ("")。
     */
    public override get headerName() {
        return UTF8Encoding.#NAME;
    }

    /**
     * 获取一个值，该值指示浏览器客户端是否可以使用当前的编码显示内容。
     * @returns 如果浏览器客户端可以使用当前编码显示内容，则为 true；否则为 false。
     */
    public override get isBrowserDisplay() {
        return true;
    }

    /**
     * 获取一个值，该值指示浏览器客户端是否可以使用当前的编码保存内容。
     * @returns 如果浏览器客户端可以使用当前编码保存内容，则为 true；否则为 false。
     */
    public override get isBrowserSave() {
        return true;
    }

    /**
     * 获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码显示内容。
     * @returns 如果邮件和新闻客户端可以使用当前编码显示内容，则为 true；否则为 false。
     */
    public override get isMailNewsDisplay() {
        return true;
    }

    /**
     * 获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码保存内容。
     * @returns 如果邮件和新闻客户端可以使用当前编码保存内容，则为 true；否则为 false。
     */
    public override get isMailNewsSave() {
        return true;
    }

    /**
     * 获取一个值，该值指示当前的编码是否为只读。
     * @returns 如果当前编码为只读，则为 true；否则为 false。默认值为 true。
     */
    public override get isReadOnly() {
        return true;
    }

    /**
     * 获取一个值，该值指示当前的编码是否使用单字节码位。
     * @returns 如果当前编码使用单字节码位，则为 true；否则为 false。
     */
    public override get isSingleByte() {
        return false;
    }

    /**
     * 获取与 Internet 分配号机构 (IANA) 注册的编码的名称。
     * @returns 与 IANA 注册的编码的名称。
     */
    public override get webName() {
        return UTF8Encoding.#NAME;
    }

    /**
     * 获取当前编码的 Windows 代码页标识符。
     * @returns 与当前编码最紧密对应的 Windows 操作系统代码页。 - 或 - 如果没有对应的代码页，则为 0。
     */
    public override get windowsCodePage() {
        return 1200;
    }

    /**
     * 初始化 UTF8Encoding 类的新实例。
     */
    public constructor();

    /**
     * 使用指定的参数初始化 UTF8Encoding 类的新实例。
     * @param encoderShouldEmitUTF8Identifier 指示是否提供一个 Unicode 字节顺序标记 (BOM)。
     */
    public constructor(encoderShouldEmitUTF8Identifier: boolean);

    public constructor(...params: any) {
        super();
        UTF8Encoding.constructorOverload.apply(this, params);
    }

    /**
     * 将字符串转换为 Uint8Array。
     * @param str 要转换的字符串。
     * @returns 包含字符串编码结果的 Uint8Array。
     */
    static #stringToUnit8Array(str: string): Uint8Array {
        return nativeTextEncoder !== null ? nativeTextEncoder.encode(str) : encodeUTF8(str);
    }

    /**
     * 将 Uint8Array 转换为字符串。
     * @param arr 要转换的 Uint8Array。
     * @param start 要解码的起始字节位置。
     * @param count 要解码的字节数。
     * @returns 包含字符串解码结果的字符串。
     */
    static #uint8ArrayToString(arr: Uint8Array, start = 0, count = arr.byteLength): string {
        if (nativeTextDecoder !== null) {
            return nativeTextDecoder.decode(arr.subarray(start, start + count));
        }
        return decodeUTF8(arr, start, start + count);
    }

    /**
     * 计算对指定 String 中的字符进行编码时所产生的字节数。
     * @param s 包含要编码的字符集的字符串。
     * @returns 对指定字符进行编码后生成的字节数。
     */
    public override getByteCount(s: string): number;

    public getByteCount(...params: any): any {
        return UTF8Encoding.getByteCountOverload.apply(this, params);
    }

    /**
     * 将指定字符串中的所有字符编码为一个字节序列。
     * @param s 包含要编码的字符的字符串。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     */
    public override getBytes(s: string): Uint8Array;

    /**
     * 将指定字符串中的一组字符编码为一个字节序列。
     * @param s 包含要编码的字符的字符串。
     * @param index 第一个要编码的字符的索引。
     * @param count 要编码的字符的数目。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     * @throws {RangeError} index 或 count 也不可小于零。 - 或 - index 和 count 不表示 s 中的有效范围。
     */
    public override getBytes(s: string, index: number, count: number): Uint8Array;

    public getBytes(...params: any): any {
        return UTF8Encoding.getBytesOverload.apply(this, params);
    }

    /**
     * 计算对指定字节数组中的所有字节进行解码所产生的字符数。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @returns 对指定字节序列进行解码所产生的字符数。
     */
    public override getCharCount(bytes: Uint8Array): number;

    /**
     * 计算对字节序列（从指定字节数组开始）进行解码所产生的字符数。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @param index 第一个要解码的字节的索引。
     * @param count 要解码的字节数。
     * @returns 对指定字节序列进行解码所产生的字符数。
     * @throws {RangeError} index 或 count 也不可小于零。 - 或 - index 和 count 不表示 bytes 中的有效范围。
     */
    public override getCharCount(bytes: Uint8Array, index: number, count: number): number;

    public getCharCount(...params: any): any {
        return UTF8Encoding.getCharCountOverload.apply(this, params);
    }

    /**
     * 返回对应于当前编码的 UTF-8 格式的前导码。
     * @returns 如果在构造函数中请求了 UTF-8 标识符，则该字节数组包含 UTF-8 BOM；否则此方法返回一个长度为零的字节数组。
     */
    public override getPreamble(): Uint8Array;

    public getPreamble(...params: any): any {
        return UTF8Encoding.getPreambleOverload.apply(this, params);
    }

    /**
     * 将指定字节数组中的所有字节解码为一个字符串。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @returns 解码后的字符串。
     */
    public override getString(bytes: Uint8Array): string;

    /**
     * 将指定字节数组中的一个字节序列解码为一个字符串。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @param index 第一个要解码的字节的索引。
     * @param count 要解码的字节数。
     * @returns 解码后的字符串。
     * @throws {RangeError} index 或 count 也不可小于零。 - 或 - index 和 count 不表示 bytes 中的有效范围。
     */
    public override getString(bytes: Uint8Array, index: number, count: number): string;

    public getString(...params: any): any {
        return UTF8Encoding.getStringOverload.apply(this, params);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            UTF8Encoding.#UTF8_CODEPAGE,
            UTF8Encoding.#DISPLAY_NAME,
            UTF8Encoding.#NAME,
            UTF8Encoding.#NAMES,
            new UTF8Encoding()
        ));
    }
}
