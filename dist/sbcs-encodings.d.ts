import LegacyEncoding from "./legacy-encoding.js";
import { SingleByteDescriptor } from "./sbcs-tables.js";
/**
 * 表示单字节代码页编码（Windows、DOS、ISO-8859、KOI8、Mac 等）。
 */
export declare class SingleByteEncoding extends LegacyEncoding {
    constructor(descriptor: SingleByteDescriptor);
    /**
     * 单字节代码页使用单字节码位。
     */
    get isSingleByte(): boolean;
}
/**
 * 按 Web 名称索引的单字节编码实例。
 */
export declare const SINGLE_BYTE_INSTANCES: Readonly<Record<string, SingleByteEncoding>>;
