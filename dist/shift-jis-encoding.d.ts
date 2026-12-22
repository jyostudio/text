import LegacyEncoding from "./legacy-encoding.js";
/**
 * 表示 Microsoft CP932 映射的日文 Shift_JIS 编码（.NET 代码页 932）。
 */
export declare class CP932Encoding extends LegacyEncoding {
    #private;
    constructor();
    /** 获取默认 CP932 兼容元数据（供子类注册使用）。 */
    static get codePage(): number;
    /** 获取默认 CP932 显示名称。 */
    static get displayName(): string;
    /** 获取默认 CP932 Web 名称。 */
    static get webName(): string;
    /** 获取默认 CP932 别名列表。 */
    static get names(): string[];
}
/**
 * 表示日文 Shift_JIS / CP932 字符编码（.NET 代码页 932 对应 Microsoft CP932 映射）。
 */
export default class ShiftJISEncoding extends CP932Encoding {
}
/**
 * 表示严格 JIS X 0208 的 Shift_JIS（Python shift_jis 表，不含 CP932 扩展）字符编码。
 * 使用扩展代码页标识符 953，以便与 .NET 代码页 932（CP932）区分。
 */
export declare class StrictShiftJISEncoding extends LegacyEncoding {
    #private;
    constructor();
}
