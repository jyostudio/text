import overload from "@jyostudio/overload";
import List, { ReadOnlyList } from "@jyostudio/list";
import EncodingInfo from "./encoding-info.js";

/**
 * 存储已注册的编码信息的列表。
 */
const ENCODINGS = new List<EncodingInfo>(Object as any);

/**
 * 注册表版本号；每次注册新编码时递增，用于让编码识别器等缓存失效。
 */
let registryVersion = 0;

/**
 * [内部]获取当前编码注册表版本号。
 * @returns 注册表版本号。
 */
export function getEncodingRegistryVersion(): number {
    return registryVersion;
}

/**
 * [私有]Encoding 抽象构造函数的参数校验。
 */
const emptyConstructorOverload = overload([], function (): void { }).compile();

/**
 * [私有]注册编码的重载实现。
 */
const registerEncodingOverload = overload([EncodingInfo], function (encodingInfo: EncodingInfo): void {
    ENCODINGS.add(encodingInfo);
    registryVersion++;
}).compile();

/**
 * [私有]按代码页或名称查找编码的重载实现。
 */
const getEncodingOverload = overload()
    .add([Number], function (codePage: number): Encoding {
        if (codePage < 0 || codePage > 65535) {
            throw new RangeError("codePage 超出范围。");
        }

        const targetCodePage = codePage === 0 ? 65001 : codePage;
        for (let i = 0; i < ENCODINGS.length; i++) {
            const encodingInfo = ENCODINGS[i];
            if (encodingInfo !== null && encodingInfo.codePage === targetCodePage) {
                return encodingInfo.getEncoding();
            }
        }

        if (codePage === 0) {
            throw new Error("未找到默认编码（UTF-8）。");
        }
        throw new Error("未找到编码。");
    })
    .add([String], function (name: string): Encoding {
        const _name = name.toLowerCase();
        for (let i = 0; i < ENCODINGS.length; i++) {
            const encodingInfo = ENCODINGS[i];
            if (encodingInfo === null) {
                continue;
            }

            if (encodingInfo.name.toLowerCase() === _name) {
                return encodingInfo.getEncoding();
            }
            const names = encodingInfo.names;
            for (let n = 0; n < names.length; n++) {
                if (names[n].toLowerCase() === _name) {
                    return encodingInfo.getEncoding();
                }
            }
        }

        throw new Error("未找到编码。");
    })
    .compile();

/**
 * [私有]获取全部已注册编码的重载实现。
 */
const getEncodingsOverload = overload([], function (): ReadOnlyList<EncodingInfo> {
    return ENCODINGS.asReadOnly();
}).compile();

/**
 * [私有]获取默认前导码的重载实现。
 */
const getPreambleOverload = overload([], function (): Uint8Array {
    return new Uint8Array(0);
}).compile();

/**
 * 表示字符编码。
 */
export default abstract class Encoding {
    /**
     * 获取 ASCII 格式的编码。
     * @returns ASCII 格式的编码。
     */
    public static get ascii(): Encoding {
        return getEncodingOverload("us-ascii");
    }

    /**
     * 获取 UTF-8 格式的编码。
     * @returns UTF-8 格式的编码。
     */
    public static get utf8(): Encoding {
        return getEncodingOverload("utf-8");
    }

    /**
     * 获取 UTF-32 格式的编码。
     * @returns UTF-32 格式的编码。
     */
    public static get utf32(): Encoding {
        return getEncodingOverload("utf-32");
    }

    /**
     * 获取使用 Little-Endian 字节顺序的 UTF-16 格式的编码。
     * @returns 使用 Little-Endian 字节顺序的 UTF-16 格式的编码。
     */
    public static get unicode(): Encoding {
        return getEncodingOverload("utf-16-le");
    }

    /**
     * 获取使用 Big-Endian 字节顺序的 UTF-16 格式的编码。
     * @returns 使用 Big-Endian 字节顺序的 UTF-16 格式的编码。
     */
    public static get bigEndianUnicode(): Encoding {
        return getEncodingOverload("utf-16-be");
    }

    /**
     * 在派生类中重写时，获取可与邮件代理正文标记一起使用的当前编码的名称。
     * @returns 可与邮件代理正文标记一起使用的当前 Encoding 的名称。 - 或 - 如果当前 Encoding 无法使用，则为空字符串 ("")。
     */
    public get bodyName() {
        return "";
    }

    /**
     * 在派生类中重写时，获取当前 Encoding 的代码页标识符。
     * @returns 当前 Encoding 的代码页标识符。
     */
    public get codePage() {
        return 0;
    }

    /**
     * 在派生类中重写时，获取当前编码的显示名称。
     * @returns 当前 Encoding 的显示名称。
     */
    public get encodingName() {
        return "";
    }

    /**
     * 在派生类中重写时，获取可与邮件代理头标记一起使用的当前编码的名称。
     * @returns 与邮件代理头标记一起使用的当前 Encoding 的名称。 - 或 - 如果当前 Encoding 无法使用，则为空字符串 ("")。
     */
    public get headerName() {
        return "";
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示浏览器客户端是否可以使用当前的编码显示内容。
     * @returns 如果浏览器客户端可以使用当前 Encoding 显示内容，则为 true；否则为 false。
     */
    public get isBrowserDisplay() {
        return true;
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示浏览器客户端是否可以使用当前的编码保存内容。
     * @returns 如果浏览器客户端可以使用当前 Encoding 保存内容，则为 true；否则为 false。
     */
    public get isBrowserSave() {
        return true;
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码显示内容。
     * @returns 如果邮件和新闻客户端可以使用当前 Encoding 显示内容，则为 true；否则为 false。
     */
    public get isMailNewsDisplay() {
        return true;
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示邮件和新闻客户端是否可以使用当前的编码保存内容。
     * @returns 如果邮件和新闻客户端可以使用当前 Encoding 保存内容，则为 true；否则为 false。
     */
    public get isMailNewsSave() {
        return true;
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示当前的编码是否为只读。
     * @returns 如果当前 Encoding 为只读，则为 true；否则为 false。 默认值为 true。
     */
    public get isReadOnly() {
        return true;
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示当前编码是否在本库中真实实现（而非明确不支持的占位）。
     * @returns 如果当前编码受支持，则为 true；否则为 false。
     */
    public get isSupported() {
        return true;
    }

    /**
     * 在派生类中重写时，获取一个值，该值指示当前的编码是否使用单字节码位。
     * @returns 如果当前 Encoding 使用单字节码位，则为 true；否则为 false。
     */
    public get isSingleByte() {
        return false;
    }

    /**
     * 在派生类中重写时，获取与 Internet 分配号机构 (IANA) 注册的编码的名称。
     * @returns 在 Internet 编号分配管理机构 (IANA) 注册的当前编码的名称。 有关 IANA 详细信息，请参阅 www.iana.org。
     */
    public get webName() {
        return "";
    }

    /**
     * 在派生类中重写时，获取当前编码的 Windows 代码页标识符。
     * @returns 与当前编码最紧密对应的 Windows 操作系统代码页。 - 或 - 如果没有对应的代码页，则为 0。
     */
    public get windowsCodePage() {
        return 0;
    }

    /**
     * 初始化 Encoding 类的新实例。
     */
    public constructor();
    public constructor(...params: any) {
        if (new.target === Encoding) {
            throw new EvalError("无法创建抽象类“Encoding”的实例。");
        }
        emptyConstructorOverload.apply(this, params);
    }

    /**
     * 注册一个新的编码。
     * @param encodingInfo 要注册的编码信息。
     */
    public static registerEncoding(encodingInfo: EncodingInfo): void;
    public static registerEncoding(...params: any): any {
        return registerEncodingOverload.apply(this, params);
    }

    /**
     * 将整个字节数组从一种编码转换为另一种编码。
     * @param srcEncoding bytes 的编码格式。
     * @param dstEncoding 目标编码格式。
     * @param bytes 要转换的字节。
     * @returns Uint8类型数组，其中包含将 bytes 从 srcEncoding 转换为 dstEncoding 的结果。
     */
    public static convert(srcEncoding: Encoding, dstEncoding: Encoding, bytes: Uint8Array): Uint8Array;
    /**
     * 将字节数组内某个范围的字节从一种编码转换为另一种编码。
     * @param srcEncoding 源数组 bytes 的编码。
     * @param dstEncoding 输出数组的编码。
     * @param bytes 要转换的字节数组。
     * @param index 要转换的 bytes 中第一个元素的索引。
     * @param count 要转换的字节数。
     * @returns Uint8类型数组，其中包含将 bytes 中某个范围的字节从 srcEncoding 转换为 dstEncoding 的结果。
     */
    public static convert(srcEncoding: Encoding, dstEncoding: Encoding, bytes: Uint8Array, index: number, count: number): Uint8Array;
    public static convert(...params: any): any {
        return convertOverload.apply(this, params);
    }

    /**
     * 返回与指定代码页标识符关联的编码。
     * @param codePage 首选编码的代码页标识符。 可能值均在 Encoding 类主题中出现的表的“代码页”一列中列出。 - 或 - 0（零），使用默认编码。
     * @returns 与指定代码页关联的编码。
     * @throws {RangeError} codePage 小于零或大于 65535。
     * @throws {Error} 未找到编码。
     */
    public static getEncoding(codePage: number): Encoding;
    /**
     * 返回与指定代码页名称关联的编码。
     * @param name 首选编码的代码页名称。 Encoding.webName 属性返回的所有值均有效。 可能值均在 Encoding 类主题中出现的表的“名称”一列中列出。
     * @returns 与指定代码页关联的编码。
     * @throws {Error} name 不是有效的代码页名称。 - 或 - name 指定的代码页不受基础平台支持。
     */
    public static getEncoding(name: string): Encoding;
    public static getEncoding(...params: any): any {
        return getEncodingOverload.apply(this, params);
    }

    /**
     * 返回包含所有已注册编码的集合。
     * @returns 包含所有已注册编码的集合。
     */
    public static getEncodings(): ReadOnlyList<EncodingInfo>;
    public static getEncodings(...params: any): any {
        return getEncodingsOverload.apply(this, params);
    }

    /**
     * 在派生类中重写时，计算对指定字符串中的字符进行编码所产生的字节数。
     * @param s 包含要编码的字符集的字符串。
     * @returns 对指定字符进行编码后生成的字节数。
     */
    public abstract getByteCount(s: string): number;

    /**
     * 在派生类中重写时，将指定字符串中的所有字符编码为一个字节序列。
     * @param s 包含要编码的字符的字符串。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     */
    public abstract getBytes(s: string): Uint8Array;

    /**
     * 在派生类中重写时，将指定字符数组中的一组字符编码为一个字节序列。
     * @param s 包含要编码的字符的字符串。
     * @param index 第一个要编码的字符的索引。
     * @param count 要编码的字符的数目。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     * @throws {RangeError} index 或 count 不可小于零。 - 或 - index 和 count 不表示 s 中的有效范围。
     */
    public abstract getBytes(s: string, index: number, count: number): Uint8Array;

    /**
     * 在派生类中重写时，计算对指定字节数组中的所有字节进行解码所产生的字符数。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @returns 对指定字节序列进行解码所产生的字符数。
     */
    public abstract getCharCount(bytes: Uint8Array): number;

    /**
     * 在派生类中重写时，计算对字节序列（从指定字节数组开始）进行解码所产生的字符数。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @param index 第一个要解码的字节的索引。
     * @param count 要解码的字节数。
     * @returns 对指定字节序列进行解码所产生的字符数。
     * @throws {RangeError} index 或 count 不可小于零。 - 或 - index 和 count 不表示 bytes 中的有效范围。
     */
    public abstract getCharCount(bytes: Uint8Array, index: number, count: number): number;

    /**
     * 在派生类中重写时，返回指定所用编码的字节序列。
     * @returns 一个数组，包含指定所用编码的字节序列。 - 或 - 长度为零的数组（如果不需要前导码）。
     */
    public getPreamble(): Uint8Array;
    public getPreamble(...params: any): any {
        return getPreambleOverload.apply(this, params);
    }

    /**
     * 在派生类中重写时，将指定字节数组中的所有字节解码为一个字符串。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @returns 包含指定字节序列解码结果的字符串。
     */
    public abstract getString(bytes: Uint8Array): string;

    /**
     * 在派生类中重写时，将指定字节数组中的一个字节序列解码为一个字符串。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @param index 第一个要解码的字节的索引。
     * @param count 要解码的字节数。
     * @returns 包含指定字节序列解码结果的字符串。
     * @throws {RangeError} index 或 count 不可小于零。 - 或 - index 和 count 不表示 bytes 中的有效范围。
     */
    public abstract getString(bytes: Uint8Array, index: number, count: number): string;
}

/**
 * [私有]编码转换的重载实现。
 */
const convertOverload = overload()
    .add([Encoding, Encoding, Uint8Array], function (srcEncoding: Encoding, dstEncoding: Encoding, bytes: Uint8Array): Uint8Array {
        return dstEncoding.getBytes(srcEncoding.getString(bytes, 0, bytes.byteLength));
    })
    .add([Encoding, Encoding, Uint8Array, Number, Number], function (srcEncoding: Encoding, dstEncoding: Encoding, bytes: Uint8Array, index: number, count: number): Uint8Array {
        return dstEncoding.getBytes(srcEncoding.getString(bytes, index, count));
    })
    .compile();
