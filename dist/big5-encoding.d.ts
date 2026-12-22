import LegacyEncoding from "./legacy-encoding.js";
/**
 * 表示繁体中文 Big5（.NET 代码页 950 / Windows CP950，未定义槽位兼容 Big5-HKSCS 回退）字符编码。
 */
export default class Big5Encoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示 Big5-HKSCS（Python big5hkscs 表）字符编码。
 * 使用扩展代码页标识符 951，以便与 .NET 代码页 950（CP950）区分。
 */
export declare class Big5HKSCSEncoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示经典 Big5（Python big5 表，不含 CP950 与 HKSCS 扩展）字符编码。
 * 使用扩展代码页标识符 952，以便与 .NET 代码页 950 区分。
 */
export declare class Big5ClassicEncoding extends LegacyEncoding {
    #private;
    constructor();
}
