import LegacyEncoding from "./legacy-encoding.js";
/**
 * 表示日文 EUC-JP 字符编码（JIS X 0208 + JIS X 0201 半角片假名，不含 JIS X 0212）。
 */
export default class EUCJPEncoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示包含 JIS X 0212（0x8F 前缀）的 EUC-JP 字符编码（.NET 代码页 20932）。
 */
export declare class EUCJP0212Encoding extends LegacyEncoding {
    #private;
    constructor();
}
