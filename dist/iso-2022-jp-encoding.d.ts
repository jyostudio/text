import LegacyEncoding from "./legacy-encoding.js";
/**
 * 表示日文 ISO-2022-JP 字符编码（.NET 代码页 50220：不允许半角片假名）。
 */
export default class ISO2022JPEncoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示允许通过 ESC ( I 使用 JIS X 0201 半角片假名的 ISO-2022-JP（.NET 代码页 50221）。
 */
export declare class ISO2022JPKanaEncoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示允许通过 SO/SI 切换 JIS X 0201 半角片假名的 ISO-2022-JP（.NET 代码页 50222）。
 */
export declare class ISO2022JPSOSIEncoding extends LegacyEncoding {
    #private;
    constructor();
}
