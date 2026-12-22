import overload from "@jyostudio/overload";
import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";

/**
 * 计算字符串按 UTF-32 编码后的标量值数量。
 * @param str 待计算的字符串。
 * @returns 标量值数量。
 */
function codePointCount(str: string): number {
    let count = 0;
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF) {
            const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
            if (next >= 0xDC00 && next <= 0xDFFF) {
                i++;
            }
        }
        count++;
    }
    return count;
}

/**
 * 表示 Unicode 字符的 UTF-32 字符编码。
 */
export default class UTF32Encoding extends Encoding {
    /**
     * [私有]构造函数的重载实现。
     */
    private static readonly constructorOverload = overload()
        .add([], function (this: UTF32Encoding): UTF32Encoding {
            return UTF32Encoding.constructorOverload.call(this, false, true);
        })
        .add([Boolean, Boolean], function (this: UTF32Encoding, bigEndian: boolean, byteOrderMark: boolean): UTF32Encoding {
            this.#bigEndian = bigEndian;
            this.#byteOrderMark = byteOrderMark;
            return this;
        })
        .compile();

    /**
     * [私有]计算编码字节数的重载实现。
     */
    private static readonly getByteCountOverload = overload([String], function (s: string): number {
        return codePointCount(s) * 4;
    }).compile();

    /**
     * [私有]编码字符串的重载实现。
     */
    private static readonly getBytesOverload = overload()
        .add([String], function (this: UTF32Encoding, s: string): Uint8Array {
            return UTF32Encoding.#stringToUint32Array(s, this.#bigEndian);
        })
        .add([String, Number, Number], function (this: UTF32Encoding, s: string, index: number, count: number): Uint8Array {
            if (index < 0 || count < 0 || index + count > s.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return UTF32Encoding.#stringToUint32Array(s.substring(index, index + count), this.#bigEndian);
        })
        .compile();

    /**
     * [私有]计算解码字符数的重载实现。
     */
    private static readonly getCharCountOverload = overload()
        .add([Uint8Array], function (this: UTF32Encoding, bytes: Uint8Array): number {
            return UTF32Encoding.#charCount(bytes, this.#bigEndian, 0, bytes.byteLength);
        })
        .add([Uint8Array, Number, Number], function (this: UTF32Encoding, bytes: Uint8Array, index: number, count: number): number {
            if (index < 0 || count < 0 || index + count > bytes.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return UTF32Encoding.#charCount(bytes, this.#bigEndian, index, count);
        })
        .compile();

    /**
     * [私有]获取 UTF-32 前导码的重载实现。
     */
    private static readonly getPreambleOverload = overload([], function (this: UTF32Encoding): Uint8Array {
        if (this.#byteOrderMark) {
            return this.#bigEndian
                ? new Uint8Array([0x00, 0x00, 0xFE, 0xFF])
                : new Uint8Array([0xFF, 0xFE, 0x00, 0x00]);
        }
        return new Uint8Array(0);
    }).compile();

    /**
     * [私有]解码字节数组的重载实现。
     */
    private static readonly getStringOverload = overload()
        .add([Uint8Array], function (this: UTF32Encoding, bytes: Uint8Array): string {
            return UTF32Encoding.#uint32ArrayToString(bytes, this.#bigEndian);
        })
        .add([Uint8Array, Number, Number], function (this: UTF32Encoding, bytes: Uint8Array, index: number, count: number): string {
            if (index < 0 || count < 0 || index + count > bytes.byteLength) {
                throw new RangeError("索引或数量超出范围。");
            }

            return UTF32Encoding.#uint32ArrayToString(bytes, this.#bigEndian, index, count);
        })
        .compile();

    /**
     * [私有]UTF-32 Little-Endian 编码的代码页标识符。
     */
    static #UTF32_LE_CODEPAGE = 12000;

    /**
     * [私有]UTF-32 Big-Endian 编码的代码页标识符。
     */
    static #UTF32_BE_CODEPAGE = 12001;

    /**
     * [私有]UTF-32 编码的名称。
     */
    static #NAME = "utf-32";

    /**
     * [私有]UTF-32 编码的用户可读说明。
     */
    static #DISPLAY_NAME = "Unicode (UTF-32)";

    /**
     * [私有]UTF-32 编码的别名名称列表。
     */
    static #NAMES = ["utf-32", "utf32", "utf_32"];

    /**
     * [私有]指示是否使用大端字节序。
     */
    #bigEndian = false;

    /**
     * [私有]指示是否提供一个 Unicode 字节顺序标记 (BOM)。
     */
    #byteOrderMark = true;

    /**
     * 获取 UTF-32 编码的代码页标识符。
     * @returns UTF-32 编码的代码页标识符。根据字节序返回相应的代码页标识符。
     */
    public override get codePage() {
        return this.#bigEndian ? UTF32Encoding.#UTF32_BE_CODEPAGE : UTF32Encoding.#UTF32_LE_CODEPAGE;
    }

    /**
     * 获取 UTF-32 编码的名称。
     * @returns UTF-32 编码的名称。
     */
    public override get bodyName() {
        return UTF32Encoding.#NAME;
    }

    /**
     * 获取 UTF-32 编码的显示名称。
     * @returns UTF-32 编码的显示名称。
     */
    public override get encodingName() {
        return UTF32Encoding.#DISPLAY_NAME;
    }

    /**
     * 获取与邮件代理头标记一起使用的当前编码的名称。
     * @return 与邮件代理头标记一起使用的当前 Encoding 的名称。 - 或 - 如果当前 Encoding 无法使用，则为空字符串 ("")。
     */
    public override get headerName() {
        return UTF32Encoding.#NAME;
    }

    /**
     * 获取一个值，该值指示浏览器客户端是否可以使用当前的编码显示内容。
     * @returns 如果浏览器客户端可以使用当前编码显示内容，则为 true；否则为 false。
     */
    public override get isBrowserDisplay() {
        return false;
    }

    /**
     * 获取一个值，该值指示浏览器客户端是否可以使用当前的编码保存内容。
     * @returns 如果浏览器客户端可以使用当前编码保存内容，则为 true；否则为 false。
     */
    public override get isBrowserSave() {
        return false;
    }

    /**
     * 获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码显示内容。
     * @returns 如果邮件和新闻客户端可以使用当前编码显示内容，则为 true；否则为 false。
     */
    public override get isMailNewsDisplay() {
        return false;
    }

    /**
     * 获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码保存内容。
     * @returns 如果邮件和新闻客户端可以使用当前编码保存内容，则为 true；否则为 false。
     */
    public override get isMailNewsSave() {
        return false;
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
        return this.#bigEndian ? "utf-32BE" : UTF32Encoding.#NAME;
    }

    /**
     * 获取当前编码的 Windows 代码页标识符。
     * @returns 与当前编码最紧密对应的 Windows 操作系统代码页。 - 或 - 如果没有对应的代码页，则为 0。
     */
    public override get windowsCodePage() {
        return 1200;
    }

    /**
     * 初始化 UTF32Encoding 类的新实例。
     */
    public constructor();

    /**
     * 使用指定的大端字节序和字节顺序标记初始化 UTF32Encoding 类的新实例。
     * @param bigEndian 指示是否使用大端字节序；如果为 true，则使用大端字节序，否则使用小端字节序。
     * @param byteOrderMark 指示是否提供一个 Unicode 字节顺序标记 (BOM)。
     */
    public constructor(bigEndian: boolean, byteOrderMark: boolean);

    public constructor(...params: any) {
        super();
        UTF32Encoding.constructorOverload.apply(this, params);
    }

    /**
     * 将字符串转换为 UTF-32 格式的 Uint8Array。
     * @param str 要转换的字符串。
     * @param isBig 是否使用大端字节序。
     * @returns 包含字符串编码结果的 Uint8Array。
     */
    static #stringToUint32Array(str: string, isBig: boolean): Uint8Array {
        const buffer = new Uint8Array(codePointCount(str) * 4);
        let pos = 0;
        for (let i = 0; i < str.length; i++) {
            let code = str.charCodeAt(i);
            if (code >= 0xD800 && code <= 0xDBFF) {
                const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
                if (next >= 0xDC00 && next <= 0xDFFF) {
                    code = 0x10000 + ((code - 0xD800) << 10) + (next - 0xDC00);
                    i++;
                } else {
                    code = 0xFFFD;
                }
            } else if (code >= 0xDC00 && code <= 0xDFFF) {
                code = 0xFFFD;
            }
            if (isBig) {
                buffer[pos++] = code >>> 24;
                buffer[pos++] = (code >>> 16) & 0xFF;
                buffer[pos++] = (code >>> 8) & 0xFF;
                buffer[pos++] = code & 0xFF;
            } else {
                buffer[pos++] = code & 0xFF;
                buffer[pos++] = (code >>> 8) & 0xFF;
                buffer[pos++] = (code >>> 16) & 0xFF;
                buffer[pos++] = (code >>> 24) & 0xFF;
            }
        }
        return buffer;
    }

    /**
     * 将 UTF-32 格式的 Uint8Array 转换为字符串。
     * @param arr 要转换的 Uint8Array。
     * @param isBig 是否使用大端字节序。
     * @param start 要解码的起始字节位置。
     * @param count 要解码的字节数。
     * @returns 包含字符串解码结果的字符串。
     */
    static #uint32ArrayToString(arr: Uint8Array, isBig: boolean, start = 0, count = arr.byteLength): string {
        const end = start + count;
        const out = new Uint16Array(Math.ceil(count / 4) * 2 + 1);
        let pos = 0;
        let i = start;
        while (i + 4 <= end) {
            const code = isBig
                ? ((arr[i] << 24) | (arr[i + 1] << 16) | (arr[i + 2] << 8) | arr[i + 3]) >>> 0
                : (arr[i] | (arr[i + 1] << 8) | (arr[i + 2] << 16) | (arr[i + 3] << 24)) >>> 0;
            i += 4;
            if (code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF)) {
                out[pos++] = 0xFFFD;
            } else if (code > 0xFFFF) {
                const value = code - 0x10000;
                out[pos++] = 0xD800 + (value >> 10);
                out[pos++] = 0xDC00 + (value & 0x3FF);
            } else {
                out[pos++] = code;
            }
        }
        if (i < end) {
            out[pos++] = 0xFFFD;
        }

        let result = "";
        for (let j = 0; j < pos; j += 4096) {
            result += String.fromCharCode.apply(null, out.subarray(j, Math.min(j + 4096, pos)) as any);
        }
        return result;
    }

    /**
     * 计算 UTF-32 字节序列解码后的 UTF-16 码元数。
     * @param arr 源字节数组。
     * @param isBig 是否使用大端字节序。
     * @param start 起始字节位置。
     * @param count 字节数。
     * @returns UTF-16 码元数。
     */
    static #charCount(arr: Uint8Array, isBig: boolean, start: number, count: number): number {
        const end = start + count;
        let chars = 0;
        let i = start;
        while (i + 4 <= end) {
            const code = isBig
                ? ((arr[i] << 24) | (arr[i + 1] << 16) | (arr[i + 2] << 8) | arr[i + 3]) >>> 0
                : (arr[i] | (arr[i + 1] << 8) | (arr[i + 2] << 16) | (arr[i + 3] << 24)) >>> 0;
            i += 4;
            if (code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF)) {
                chars += 1;
            } else {
                chars += code > 0xFFFF ? 2 : 1;
            }
        }
        if (i < end) {
            chars += 1;
        }
        return chars;
    }

    /**
     * 计算对指定 String 中的字符进行编码时所产生的字节数。
     * @param s 包含要编码的字符集的字符串。
     * @returns 对指定字符进行编码后生成的字节数。
     */
    public override getByteCount(s: string): number;

    public getByteCount(...params: any): any {
        return UTF32Encoding.getByteCountOverload.apply(this, params);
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
        return UTF32Encoding.getBytesOverload.apply(this, params);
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
        return UTF32Encoding.getCharCountOverload.apply(this, params);
    }

    /**
     * 返回对应于当前编码的 UTF-32 格式的前导码。
     * @returns 如果在构造函数中请求了字节顺序标记，则该字节数组包含相应的 UTF-32 BOM（大端序为 0x00, 0x00, 0xFE, 0xFF；小端序为 0xFF, 0xFE, 0x00, 0x00）；否则此方法返回一个长度为零的字节数组。
     */
    public override getPreamble(): Uint8Array;

    public getPreamble(...params: any): any {
        return UTF32Encoding.getPreambleOverload.apply(this, params);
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
        return UTF32Encoding.getStringOverload.apply(this, params);
    }

    static {
        // 注册 UTF-32 Little-Endian 编码
        Encoding.registerEncoding(new EncodingInfo(
            UTF32Encoding.#UTF32_LE_CODEPAGE,
            UTF32Encoding.#DISPLAY_NAME + " (Little-Endian)",
            UTF32Encoding.#NAME,
            UTF32Encoding.#NAMES.concat(["utf32le", "utf32-le", "utf32_le", "utf-32le", "utf-32-le", "utf_32_le", "utf-32_le", "utf_32-le"]),
            new UTF32Encoding(false, true)
        ));

        // 注册 UTF-32 Big-Endian 编码
        Encoding.registerEncoding(new EncodingInfo(
            UTF32Encoding.#UTF32_BE_CODEPAGE,
            UTF32Encoding.#DISPLAY_NAME + " (Big-Endian)",
            "utf-32BE",
            UTF32Encoding.#NAMES.concat(["utf32be", "utf32-be", "utf32_be", "utf-32be", "utf-32-be", "utf_32_be", "utf-32_be", "utf_32-be"]),
            new UTF32Encoding(true, true)
        ));
    }
}
