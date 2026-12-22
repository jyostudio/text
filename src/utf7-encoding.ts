import overload from "@jyostudio/overload";
import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_BYTES = new Uint8Array(64);
const BASE64_VALUES = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) {
    const code = BASE64_ALPHABET.charCodeAt(i);
    BASE64_BYTES[i] = code;
    BASE64_VALUES[code] = i;
}

/**
 * UTF-7 Set D：可直接编码的 ASCII 字符。
 */
const DIRECT_SET = new Uint8Array(128);
for (let code = 0x30; code <= 0x39; code++) DIRECT_SET[code] = 1;
for (let code = 0x41; code <= 0x5A; code++) DIRECT_SET[code] = 1;
for (let code = 0x61; code <= 0x7A; code++) DIRECT_SET[code] = 1;
for (const ch of "'(),-./:?") DIRECT_SET[ch.charCodeAt(0)] = 1;
DIRECT_SET[0x09] = 1;
DIRECT_SET[0x0A] = 1;
DIRECT_SET[0x0D] = 1;
DIRECT_SET[0x20] = 1;

/**
 * UTF-7 Set O：allowOptionals 为 true 时可直接编码的 ASCII 字符。
 */
const OPTIONAL_SET = new Uint8Array(128);
for (const ch of "!\"#$%&*;<=>@[]^_`{|}") OPTIONAL_SET[ch.charCodeAt(0)] = 1;

/**
 * 判断 ASCII 码点是否可直接编码。
 * @param code 待判断的码点。
 * @param allowOptionals 是否允许 Set O 中的可选直接字符。
 * @returns 是否可直接编码。
 */
function isDirect(code: number, allowOptionals: boolean): boolean {
    return code < 0x80 && (DIRECT_SET[code] === 1 || (allowOptionals && OPTIONAL_SET[code] === 1));
}

/**
 * 将字符串编码为 UTF-7 字节数组。
 * @param str 待编码的字符串。
 * @param allowOptionals 是否允许可选直接字符直接输出。
 * @returns UTF-7 编码后的字节数组。
 */
function encodeUTF7(str: string, allowOptionals: boolean): Uint8Array {
    const out = new Uint8Array(str.length * 4 + 2);
    let pos = 0;
    let bits = 0;
    let bitCount = -1;

    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (isDirect(code, allowOptionals)) {
            if (bitCount >= 0) {
                if (bitCount > 0) {
                    out[pos++] = BASE64_BYTES[(bits << (6 - bitCount)) & 0x3F];
                }
                out[pos++] = 0x2D;
                bitCount = -1;
                bits = 0;
            }
            out[pos++] = code;
        } else if (bitCount < 0 && code === 0x2B) {
            out[pos++] = 0x2B;
            out[pos++] = 0x2D;
        } else {
            if (bitCount < 0) {
                out[pos++] = 0x2B;
                bitCount = 0;
                bits = 0;
            }

            bits = (bits << 16) | code;
            bitCount += 16;
            while (bitCount >= 6) {
                bitCount -= 6;
                out[pos++] = BASE64_BYTES[(bits >>> bitCount) & 0x3F];
            }
            bits &= (1 << bitCount) - 1;
        }
    }

    if (bitCount >= 0) {
        if (bitCount > 0) {
            out[pos++] = BASE64_BYTES[(bits << (6 - bitCount)) & 0x3F];
        }
        out[pos++] = 0x2D;
    }

    return pos === out.length ? out : out.slice(0, pos);
}

/**
 * 计算字符串 UTF-7 编码后的字节数。
 * @param str 待计算的字符串。
 * @param allowOptionals 是否允许可选直接字符直接输出。
 * @returns 编码后的字节数。
 */
function utf7ByteCount(str: string, allowOptionals: boolean): number {
    let count = 0;
    let bitCount = -1;
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (isDirect(code, allowOptionals)) {
            if (bitCount >= 0) {
                if (bitCount > 0) count++;
                count++;
                bitCount = -1;
            }
            count++;
        } else if (bitCount < 0 && code === 0x2B) {
            count += 2;
        } else {
            if (bitCount < 0) {
                count++;
                bitCount = 0;
            }
            bitCount += 16;
            while (bitCount >= 6) {
                bitCount -= 6;
                count++;
            }
        }
    }
    if (bitCount >= 0) {
        if (bitCount > 0) count++;
        count++;
    }
    return count;
}

/**
 * 按 UTF-7 规则解码字节序列，并通过回调输出 UTF-16 码元。
 * @param bytes 源字节数组。
 * @param start 起始位置。
 * @param end 结束位置（不含）。
 * @param emit 输出码元的回调。
 */
function decodeUTF7(bytes: Uint8Array, start: number, end: number, emit: (code: number) => void): void {
    let i = start;
    let shifted = false;
    let bits = 0;
    let bitCount = 0;
    let shiftChars = 0;

    while (i < end) {
        const byte = bytes[i];
        if (!shifted) {
            if (byte === 0x2B) {
                if (i + 1 < end && bytes[i + 1] === 0x2D) {
                    emit(0x2B);
                    i += 2;
                    continue;
                }
                shifted = true;
                bits = 0;
                bitCount = 0;
                shiftChars = 0;
                i++;
                continue;
            }
            emit(byte < 0x80 ? byte : 0xFFFD);
            i++;
            continue;
        }

        if (byte === 0x2D) {
            if (shiftChars === 0 || bits !== 0) {
                emit(0xFFFD);
            }
            shifted = false;
            bits = 0;
            bitCount = 0;
            shiftChars = 0;
            i++;
            continue;
        }

        const value = byte < 0x80 ? BASE64_VALUES[byte] : -1;
        if (value >= 0) {
            shiftChars++;
            bits = (bits << 6) | value;
            bitCount += 6;
            if (bitCount >= 16) {
                bitCount -= 16;
                emit((bits >>> bitCount) & 0xFFFF);
                bits &= (1 << bitCount) - 1;
            }
            i++;
            continue;
        }

        if (shiftChars === 0 || bits !== 0) {
            emit(0xFFFD);
        }
        shifted = false;
        bits = 0;
        bitCount = 0;
        shiftChars = 0;
    }

    if (shifted && (shiftChars === 0 || bits !== 0)) {
        emit(0xFFFD);
    }
}

/**
 * 将字节数组解码为字符串。
 * @param bytes 源字节数组。
 * @param start 起始位置。
 * @param end 结束位置（不含）。
 * @returns 解码后的字符串。
 */
function decodeUTF7String(bytes: Uint8Array, start: number, end: number): string {
    const units: number[] = [];
    let result = "";
    decodeUTF7(bytes, start, end, (code) => {
        units.push(code);
        if (units.length === 4096) {
            result += String.fromCharCode.apply(null, units);
            units.length = 0;
        }
    });
    if (units.length > 0) {
        result += String.fromCharCode.apply(null, units);
    }
    return result;
}

/**
 * 计算字节数组解码后的 UTF-16 码元数。
 * @param bytes 源字节数组。
 * @param start 起始位置。
 * @param end 结束位置（不含）。
 * @returns 解码后的 UTF-16 码元数。
 */
function utf7CharCount(bytes: Uint8Array, start: number, end: number): number {
    let count = 0;
    decodeUTF7(bytes, start, end, () => {
        count++;
    });
    return count;
}

/**
 * 表示 Unicode 字符的 UTF-7 字符编码。
 */
export default class UTF7Encoding extends Encoding {
    /**
     * [私有]构造函数的重载实现。
     */
    private static readonly constructorOverload = overload()
        .add([], function (this: UTF7Encoding) {
            this.#allowOptionals = false;
        })
        .add([Boolean], function (this: UTF7Encoding, allowOptionals: boolean) {
            this.#allowOptionals = allowOptionals;
        })
        .compile();

    /**
     * [私有]计算编码字节数的重载实现。
     */
    private static readonly getByteCountOverload = overload([String], function (this: UTF7Encoding, s: string): number {
        return utf7ByteCount(s, this.#allowOptionals);
    }).compile();

    /**
     * [私有]编码字符串的重载实现。
     */
    private static readonly getBytesOverload = overload()
        .add([String], function (this: UTF7Encoding, s: string): Uint8Array {
            return encodeUTF7(s, this.#allowOptionals);
        })
        .add([String, Number, Number], function (this: UTF7Encoding, s: string, index: number, count: number): Uint8Array {
            if (index < 0 || count < 0 || index + count > s.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return encodeUTF7(s.substring(index, index + count), this.#allowOptionals);
        })
        .compile();

    /**
     * [私有]计算解码字符数的重载实现。
     */
    private static readonly getCharCountOverload = overload()
        .add([Uint8Array], function (bytes: Uint8Array): number {
            return utf7CharCount(bytes, 0, bytes.byteLength);
        })
        .add([Uint8Array, Number, Number], function (bytes: Uint8Array, index: number, count: number): number {
            if (index < 0 || count < 0 || index + count > bytes.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return utf7CharCount(bytes, index, index + count);
        })
        .compile();

    /**
     * [私有]获取前导码的重载实现。UTF-7 没有前导码。
     */
    private static readonly getPreambleOverload = overload([], function (): Uint8Array {
        return new Uint8Array(0);
    }).compile();

    /**
     * [私有]解码字节数组的重载实现。
     */
    private static readonly getStringOverload = overload()
        .add([Uint8Array], function (bytes: Uint8Array): string {
            return decodeUTF7String(bytes, 0, bytes.byteLength);
        })
        .add([Uint8Array, Number, Number], function (bytes: Uint8Array, index: number, count: number): string {
            if (index < 0 || count < 0 || index + count > bytes.byteLength) {
                throw new RangeError("索引或数量超出范围。");
            }

            return decodeUTF7String(bytes, index, index + count);
        })
        .compile();

    /**
     * [私有]UTF-7 编码的代码页标识符。
     */
    static #UTF7_CODEPAGE = 65000;

    /**
     * [私有]UTF-7 编码的名称。
     */
    static #NAME = "utf-7";

    /**
     * [私有]UTF-7 编码的用户可读说明。
     */
    static #DISPLAY_NAME = "Unicode (UTF-7)";

    /**
     * [私有]UTF-7 编码的别名名称列表。
     */
    static #NAMES = ["utf-7", "utf7", "utf_7", "unicode-1-1-utf-7"];

    /**
     * [私有]是否允许可选直接字符（Set O）直接输出。
     */
    #allowOptionals = false;

    /**
     * 获取 UTF-7 编码的代码页标识符。
     * @returns UTF-7 编码的代码页标识符。
     */
    public override get codePage(): number {
        return UTF7Encoding.#UTF7_CODEPAGE;
    }

    /**
     * 获取 UTF-7 编码的名称。
     * @returns UTF-7 编码的名称。
     */
    public override get bodyName(): string {
        return UTF7Encoding.#NAME;
    }

    /**
     * 获取 UTF-7 编码的显示名称。
     * @returns UTF-7 编码的显示名称。
     */
    public override get encodingName(): string {
        return UTF7Encoding.#DISPLAY_NAME;
    }

    /**
     * 获取与邮件代理头标记一起使用的当前编码的名称。
     * @returns UTF-7 编码的名称。
     */
    public override get headerName(): string {
        return UTF7Encoding.#NAME;
    }

    /**
     * 获取一个值，该值指示浏览器客户端是否可以使用当前的编码显示内容。
     * @returns 恒为 true。
     */
    public override get isBrowserDisplay(): boolean {
        return true;
    }

    /**
     * 获取一个值，该值指示浏览器客户端是否可以使用当前的编码保存内容。
     * @returns 恒为 true。
     */
    public override get isBrowserSave(): boolean {
        return true;
    }

    /**
     * 获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码显示内容。
     * @returns 恒为 true。
     */
    public override get isMailNewsDisplay(): boolean {
        return true;
    }

    /**
     * 获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码保存内容。
     * @returns 恒为 true。
     */
    public override get isMailNewsSave(): boolean {
        return true;
    }

    /**
     * 获取一个值，该值指示当前的编码是否为只读。
     * @returns 恒为 true。
     */
    public override get isReadOnly(): boolean {
        return true;
    }

    /**
     * 获取一个值，该值指示当前的编码是否使用单字节码位。
     * @returns 恒为 false。
     */
    public override get isSingleByte(): boolean {
        return false;
    }

    /**
     * 获取与 Internet 分配号机构 (IANA) 注册的编码的名称。
     * @returns UTF-7 编码的名称。
     */
    public override get webName(): string {
        return UTF7Encoding.#NAME;
    }

    /**
     * 获取当前编码的 Windows 代码页标识符。
     * @returns UTF-7 的代码页。
     */
    public override get windowsCodePage(): number {
        return UTF7Encoding.#UTF7_CODEPAGE;
    }

    /**
     * 初始化 UTF7Encoding 类的新实例。
     */
    public constructor();

    /**
     * 使用指定的可选直接字符策略初始化 UTF7Encoding 类的新实例。
     * @param allowOptionals 指示是否允许 Set O 中的可选字符直接编码。
     */
    public constructor(allowOptionals: boolean);

    public constructor(...params: any) {
        super();
        UTF7Encoding.constructorOverload.apply(this, params);
    }

    /**
     * 计算对指定字符串中的字符进行编码时所产生的字节数。
     * @param s 包含要编码的字符集的字符串。
     * @returns 对指定字符进行编码后生成的字节数。
     */
    public override getByteCount(s: string): number;

    public getByteCount(...params: any): any {
        return UTF7Encoding.getByteCountOverload.apply(this, params);
    }

    /**
     * 将指定字符串中的所有字符编码为一个字节序列。
     * @param s 包含要编码的字符集的字符串。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     */
    public override getBytes(s: string): Uint8Array;

    /**
     * 将指定字符串中的一组字符编码为一个字节序列。
     * @param s 包含要编码的字符集的字符串。
     * @param index 第一个要编码的字符的索引。
     * @param count 要编码的字符的数目。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     * @throws {RangeError} index 或 count 不可小于零，或不表示 s 中的有效范围。
     */
    public override getBytes(s: string, index: number, count: number): Uint8Array;

    public getBytes(...params: any): any {
        return UTF7Encoding.getBytesOverload.apply(this, params);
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
     */
    public override getCharCount(bytes: Uint8Array, index: number, count: number): number;

    public getCharCount(...params: any): any {
        return UTF7Encoding.getCharCountOverload.apply(this, params);
    }

    /**
     * 返回 UTF-7 的前导码（为空）。
     * @returns 长度为零的字节数组。
     */
    public override getPreamble(): Uint8Array;

    public getPreamble(...params: any): any {
        return UTF7Encoding.getPreambleOverload.apply(this, params);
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
     */
    public override getString(bytes: Uint8Array, index: number, count: number): string;

    public getString(...params: any): any {
        return UTF7Encoding.getStringOverload.apply(this, params);
    }

    static {
        Encoding.registerEncoding(new EncodingInfo(
            UTF7Encoding.#UTF7_CODEPAGE,
            UTF7Encoding.#DISPLAY_NAME,
            UTF7Encoding.#NAME,
            UTF7Encoding.#NAMES,
            new UTF7Encoding()
        ));
    }
}
