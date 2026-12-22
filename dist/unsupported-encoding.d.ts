import Encoding from "./encoding.js";
/**
 * 当尝试使用当前库不支持的编码时抛出的错误。
 */
export declare class UnsupportedEncodingError extends Error {
    readonly codePage: number;
    readonly encodingName: string;
    constructor(codePage: number, displayName: string, name: string);
}
/**
 * 表示已知代码页标识符、但没有权威映射表而明确不支持的编码。
 * 所有编解码入口都会抛出 {@link UnsupportedEncodingError}，不会静默退化为其他编码。
 */
export default class UnsupportedEncoding extends Encoding {
    #private;
    constructor(codePage: number, displayName: string, name: string, singleByte?: boolean);
    get bodyName(): string;
    get codePage(): number;
    get encodingName(): string;
    get headerName(): string;
    get isSupported(): boolean;
    get isSingleByte(): boolean;
    get webName(): string;
    get windowsCodePage(): number;
    getByteCount(s: string): number;
    getBytes(s: string): Uint8Array;
    getBytes(s: string, index: number, count: number): Uint8Array;
    getCharCount(bytes: Uint8Array): number;
    getCharCount(bytes: Uint8Array, index: number, count: number): number;
    getString(bytes: Uint8Array): string;
    getString(bytes: Uint8Array, index: number, count: number): string;
}
