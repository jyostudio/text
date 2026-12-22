import Encoding from "./encoding.js";

/**
 * 当尝试使用当前库不支持的编码时抛出的错误。
 */
export class UnsupportedEncodingError extends Error {
    public readonly codePage: number;
    public readonly encodingName: string;

    public constructor(codePage: number, displayName: string, name: string) {
        super(`代码页 ${codePage}（${name}，${displayName}）未被支持：当前库缺少该编码的权威映射表。`);
        this.name = "NotSupportedError";
        this.codePage = codePage;
        this.encodingName = name;
    }
}

/**
 * 表示已知代码页标识符、但没有权威映射表而明确不支持的编码。
 * 所有编解码入口都会抛出 {@link UnsupportedEncodingError}，不会静默退化为其他编码。
 */
export default class UnsupportedEncoding extends Encoding {
    readonly #codePage: number;
    readonly #displayName: string;
    readonly #name: string;
    readonly #singleByte: boolean;

    public constructor(codePage: number, displayName: string, name: string, singleByte = false) {
        super();
        this.#codePage = codePage;
        this.#displayName = displayName;
        this.#name = name;
        this.#singleByte = singleByte;
    }

    public override get bodyName(): string {
        return this.#name;
    }

    public override get codePage(): number {
        return this.#codePage;
    }

    public override get encodingName(): string {
        return this.#displayName;
    }

    public override get headerName(): string {
        return this.#name;
    }

    public override get isSupported(): boolean {
        return false;
    }

    public override get isSingleByte(): boolean {
        return this.#singleByte;
    }

    public override get webName(): string {
        return this.#name;
    }

    public override get windowsCodePage(): number {
        return this.#codePage;
    }

    #unsupported(): never {
        throw new UnsupportedEncodingError(this.#codePage, this.#displayName, this.#name);
    }

    public override getByteCount(s: string): number;
    public override getByteCount(...params: any): any {
        return this.#unsupported();
    }

    public override getBytes(s: string): Uint8Array;
    public override getBytes(s: string, index: number, count: number): Uint8Array;
    public override getBytes(...params: any): any {
        return this.#unsupported();
    }

    public override getCharCount(bytes: Uint8Array): number;
    public override getCharCount(bytes: Uint8Array, index: number, count: number): number;
    public override getCharCount(...params: any): any {
        return this.#unsupported();
    }

    public override getString(bytes: Uint8Array): string;
    public override getString(bytes: Uint8Array, index: number, count: number): string;
    public override getString(...params: any): any {
        return this.#unsupported();
    }
}
