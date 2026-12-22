import LegacyEncoding from "./legacy-encoding.js";
/**
 * 表示简体中文 GB2312-80 字符编码。
 * 只允许 GB2312 字符集内的字符；GBK 扩展字符按 `?` 替换，解码时视为非法序列。
 */
export default class GB2312Encoding extends LegacyEncoding {
    #private;
    constructor();
}
/**
 * 表示简体中文 EUC-CN 字符编码（.NET 代码页 51936，与 GB2312-80 使用相同映射但为独立实例）。
 */
export declare class EUCCNEncoding extends LegacyEncoding {
    #private;
    constructor();
}
