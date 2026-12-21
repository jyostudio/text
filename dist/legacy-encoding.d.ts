import Encoding from "./encoding";
/**
 * 传统编码的底层编解码器。
 */
export interface LegacyCodec {
    /**
     * 将字符串编码为字节数组。
     * @param text 待编码的字符串。
     * @returns 编码后的字节数组。
     */
    encode(text: string): Uint8Array;
    /**
     * 将字节序列解码为字符串。
     * @param bytes 源字节数组。
     * @param start 起始字节位置。
     * @param count 要解码的字节数。
     * @returns 解码后的字符串。
     */
    decode(bytes: Uint8Array, start: number, count: number): string;
}
/**
 * 传统多字节编码的公共基类。
 */
export default abstract class LegacyEncoding extends Encoding {
    #private;
    protected constructor(codec: LegacyCodec, codePage: number, displayName: string, name: string);
    /**
     * 获取当前编码的代码页标识符。
     */
    get codePage(): number;
    /**
     * 获取编码名称。
     */
    get bodyName(): string;
    /**
     * 获取编码的显示名称。
     */
    get encodingName(): string;
    /**
     * 获取与邮件代理头标记一起使用的编码名称。
     */
    get headerName(): string;
    /**
     * 获取编码的 IANA 名称。
     */
    get webName(): string;
    /**
     * 获取当前编码对应的 Windows 代码页。
     */
    get windowsCodePage(): number;
    /**
     * 计算对指定字符串中的字符进行编码时所产生的字节数。
     * @param s 包含要编码的字符集的字符串。
     * @returns 对指定字符进行编码后生成的字节数。
     */
    getByteCount(s: string): number;
    /**
     * 将指定字符串中的所有字符编码为一个字节序列。
     * @param s 包含要编码的字符集的字符串。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     */
    getBytes(s: string): Uint8Array;
    /**
     * 将指定字符串中的一组字符编码为一个字节序列。
     * @param s 包含要编码的字符集的字符串。
     * @param index 第一个要编码的字符的索引。
     * @param count 要编码的字符的数目。
     * @returns 一个字节数组，包含对指定的字符集进行编码的结果。
     * @throws {RangeError} index 或 count 不可小于零，或不表示 s 中的有效范围。
     */
    getBytes(s: string, index: number, count: number): Uint8Array;
    /**
     * 计算对指定字节数组中的所有字节进行解码所产生的字符数。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @returns 对指定字节序列进行解码所产生的字符数。
     */
    getCharCount(bytes: Uint8Array): number;
    /**
     * 计算对字节序列（从指定字节数组开始）进行解码所产生的字符数。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @param index 第一个要解码的字节的索引。
     * @param count 要解码的字节数。
     * @returns 对指定字节序列进行解码所产生的字符数。
     */
    getCharCount(bytes: Uint8Array, index: number, count: number): number;
    /**
     * 获取前导码。传统 CJK 编码没有前导码。
     * @returns 长度为零的字节数组。
     */
    getPreamble(): Uint8Array;
    /**
     * 将指定字节数组中的所有字节解码为一个字符串。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @returns 解码后的字符串。
     */
    getString(bytes: Uint8Array): string;
    /**
     * 将指定字节数组中的一个字节序列解码为一个字符串。
     * @param bytes 包含要解码的字节序列的字节数组。
     * @param index 第一个要解码的字节的索引。
     * @param count 要解码的字节数。
     * @returns 解码后的字符串。
     */
    getString(bytes: Uint8Array, index: number, count: number): string;
}
//# sourceMappingURL=legacy-encoding.d.ts.map