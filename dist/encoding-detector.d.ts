import Encoding from "./encoding.js";
import type EncodingInfo from "./encoding-info.js";
/**
 * 编码识别选项。
 */
export interface EncodingDetectOptions {
    /** 最多返回的候选数量，默认为 5。 */
    limit?: number;
    /** 是否包含单字节代码页候选，默认为 true。 */
    includeSingleByte?: boolean;
    /** 最低置信度过滤阈值（0 到 1），默认为 0（不过滤）。 */
    minConfidence?: number;
}
/**
 * 编码识别结果。
 */
export interface EncodingDetectionResult {
    /** 可直接用于解码该字节序列的 Encoding 实例。 */
    encoding: Encoding;
    /** 对应的编码信息。 */
    info: EncodingInfo;
    /** 置信度，范围 0 到 1。 */
    confidence: number;
    /** 代码页标识符。 */
    codePage: number;
    /** Web 名称。 */
    webName: string;
    /** 显示名称。 */
    displayName: string;
}
/**
 * 编码识别器。可通过 BOM、UTF 合法性与字符统计特征识别文本编码。
 */
export default class EncodingDetector {
    #private;
    constructor(bytes: Uint8Array, options?: EncodingDetectOptions);
    /**
     * 获取按置信度排序的全部候选。
     * @returns 编码识别结果列表。
     */
    static detectAll(bytes: Uint8Array, options?: EncodingDetectOptions): EncodingDetectionResult[];
    /**
     * 识别最可能的编码。
     * @param bytes 待识别的字节数组。
     * @param options 识别选项。
     * @returns 最可能的编码识别结果；没有候选时返回 null。
     */
    static detect(bytes: Uint8Array, options?: EncodingDetectOptions): EncodingDetectionResult | null;
    /**
     * 获取按置信度排序的候选结果。
     * @returns 候选识别结果列表。
     */
    get candidates(): EncodingDetectionResult[];
    /**
     * 获取最可能的编码识别结果。
     * @returns 最可能的识别结果或 null。
     */
    get best(): EncodingDetectionResult | null;
}
/**
 * 识别字节序列最可能的编码。
 * @param bytes 待识别的字节数组。
 * @param options 识别选项。
 * @returns 识别结果或 null。
 */
export declare function detectEncoding(bytes: Uint8Array, options?: EncodingDetectOptions): EncodingDetectionResult | null;
/**
 * 获取按置信度排序的编码识别候选。
 * @param bytes 待识别的字节数组。
 * @param options 识别选项。
 * @returns 候选识别结果列表。
 */
export declare function detectEncodings(bytes: Uint8Array, options?: EncodingDetectOptions): EncodingDetectionResult[];
