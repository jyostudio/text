import LegacyEncoding from "./legacy-encoding.js";
/**
 * 表示韩文 CP949 / EUC-KR（.NET 代码页 949，含 CP949 扩展）字符编码。
 */
export default class EUCKREncoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示严格 EUC-KR（仅 KS X 1001，使用 Python euc_kr 表，不接受也不产生 CP949 扩展）字符编码。
 */
export declare class StrictEUCKREncoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示韩文 Wansung（KS X 1001，.NET 代码页 20949，x-cp20949）字符编码。
 */
export declare class WansungEncoding extends LegacyEncoding {
    #private;
    constructor();
}
