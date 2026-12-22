import Encoding from "./encoding.js";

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
    /**
     * [私有]底层编解码器。
     */
    readonly #codec: LegacyCodec;

    /**
     * [私有]代码页标识符。
     */
    readonly #codePage: number;

    /**
     * [私有]编码名称。
     */
    readonly #name: string;

    /**
     * [私有]编码显示名称。
     */
    readonly #displayName: string;

    protected constructor(codec: LegacyCodec, codePage: number, displayName: string, name: string) {
        super();
        this.#codec = codec;
        this.#codePage = codePage;
        this.#displayName = displayName;
        this.#name = name;
    }

    /**
     * 获取当前编码的代码页标识符。
     */
    public override get codePage(): number {
        return this.#codePage;
    }

    /**
     * 获取编码名称。
     */
    public override get bodyName(): string {
        return this.#name;
    }

    /**
     * 获取编码的显示名称。
     */
    public override get encodingName(): string {
        return this.#displayName;
    }

    /**
     * 获取与邮件代理头标记一起使用的编码名称。
     */
    public override get headerName(): string {
        return this.#name;
    }

    /**
     * 获取编码的 IANA 名称。
     */
    public override get webName(): string {
        return this.#name;
    }

    /**
     * 获取当前编码对应的 Windows 代码页。
     */
    public override get windowsCodePage(): number {
        return this.#codePage;
    }

    /**
     * 计算对指定字符串中的字符进行编码时所产生的字节数。
     * @param s 包含要编码的字符集的字符串。
     * @returns 对指定字符进行编码后生成的字节数。
     */
    public override getByteCount(s: string): number {
        return this.#codec.encode(s).length;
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

    public override getBytes(...params: any): any {
        if (params.length === 1) {
            return this.#codec.encode(params[0]);
        }
        if (params.length === 3) {
            const s: string = params[0];
            const index: number = params[1];
            const count: number = params[2];
            if (index < 0 || count < 0 || index + count > s.length) {
                throw new RangeError("索引或数量超出范围。");
            }
            return this.#codec.encode(s.substring(index, index + count));
        }
        throw new TypeError("参数数量不正确。");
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

    public override getCharCount(...params: any): any {
        if (params.length === 1) {
            const bytes: Uint8Array = params[0];
            return this.#codec.decode(bytes, 0, bytes.byteLength).length;
        }
        if (params.length === 3) {
            const bytes: Uint8Array = params[0];
            const index: number = params[1];
            const count: number = params[2];
            if (index < 0 || count < 0 || index + count > bytes.byteLength) {
                throw new RangeError("索引或数量超出范围。");
            }
            return this.#codec.decode(bytes, index, count).length;
        }
        throw new TypeError("参数数量不正确。");
    }

    /**
     * 获取前导码。传统 CJK 编码没有前导码。
     * @returns 长度为零的字节数组。
     */
    public override getPreamble(): Uint8Array {
        return new Uint8Array(0);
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

    public override getString(...params: any): any {
        if (params.length === 1) {
            const bytes: Uint8Array = params[0];
            return this.#codec.decode(bytes, 0, bytes.byteLength);
        }
        if (params.length === 3) {
            const bytes: Uint8Array = params[0];
            const index: number = params[1];
            const count: number = params[2];
            if (index < 0 || count < 0 || index + count > bytes.byteLength) {
                throw new RangeError("索引或数量超出范围。");
            }
            return this.#codec.decode(bytes, index, count);
        }
        throw new TypeError("参数数量不正确。");
    }
}
