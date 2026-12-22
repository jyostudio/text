import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import UnsupportedEncoding from "./unsupported-encoding.js";
import { SINGLE_BYTE_ENCODINGS, SingleByteDescriptor } from "./sbcs-tables.js";

/**
 * 创建单字节代码页编解码器。
 * @param table 256 个字节对应的 Unicode 映射字符串，未定义位置为 U+FFFD。
 * @returns 编解码器。
 */
function createSingleByteCodec(table: string): LegacyCodec {
    let encodeMap: Map<number, number> | null = null;
    return {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const map = new Map<number, number>();
                for (let byte = 0; byte < 256; byte++) {
                    const code = table.charCodeAt(byte);
                    if (code !== 0xFFFD && !map.has(code)) {
                        map.set(code, byte);
                    }
                }
                encodeMap = map;
            }

            const out = new Uint8Array(text.length);
            let pos = 0;
            for (let i = 0; i < text.length; i++) {
                const code = text.charCodeAt(i);
                if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
                    const next = text.charCodeAt(i + 1);
                    if (next >= 0xDC00 && next <= 0xDFFF) {
                        out[pos++] = 0x3F;
                        i++;
                        continue;
                    }
                }
                const byte = encodeMap.get(code);
                out[pos++] = byte === undefined ? 0x3F : byte;
            }
            return pos === out.length ? out : out.slice(0, pos);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            for (let i = start; i < end; i++) {
                units.push(table.charCodeAt(bytes[i]));
                if (units.length >= 4096) {
                    result += String.fromCharCode.apply(null, units);
                    units.length = 0;
                }
            }
            if (units.length > 0) {
                result += String.fromCharCode.apply(null, units);
            }
            return result;
        }
    };
}

/**
 * 表示单字节代码页编码（Windows、DOS、ISO-8859、KOI8、Mac 等）。
 */
export class SingleByteEncoding extends LegacyEncoding {
    public constructor(descriptor: SingleByteDescriptor) {
        super(
            createSingleByteCodec(descriptor.table),
            descriptor.codePage,
            descriptor.displayName,
            descriptor.webName
        );
    }

    /**
     * 单字节代码页使用单字节码位。
     */
    public override get isSingleByte(): boolean {
        return true;
    }
}

const instances: Record<string, SingleByteEncoding> = {};
for (const descriptor of SINGLE_BYTE_ENCODINGS) {
    const instance = new SingleByteEncoding(descriptor);
    instances[descriptor.webName] = instance;
    Encoding.registerEncoding(new EncodingInfo(
        descriptor.codePage,
        descriptor.displayName,
        descriptor.webName,
        descriptor.names,
        instance
    ));
}

// ISO-8859-8-I 与 ISO-8859-8 字节映射相同，只是逻辑/视觉方向不同；使用独立实例以保留自己的代码页与名称。
{
    const base = SINGLE_BYTE_ENCODINGS.find((descriptor) => descriptor.codePage === 28598);
    if (base !== undefined) {
        const logicalDescriptor: SingleByteDescriptor = {
            codePage: 38598,
            webName: "iso-8859-8-i",
            displayName: "Hebrew (ISO-Logical)",
            names: ["iso-8859-8-i", "iso-8859-8i", "logical"],
            table: base.table
        };
        const logical = new SingleByteEncoding(logicalDescriptor);
        instances[logicalDescriptor.webName] = logical;
        Encoding.registerEncoding(new EncodingInfo(
            logicalDescriptor.codePage,
            logicalDescriptor.displayName,
            logicalDescriptor.webName,
            logicalDescriptor.names,
            logical
        ));
    }
}

/**
 * 按 Web 名称索引的单字节编码实例。
 */
export const SINGLE_BYTE_INSTANCES: Readonly<Record<string, SingleByteEncoding>> = Object.freeze(instances);

// 以下 .NET 代码页缺少可用的权威单字节映射表：保留登记与元数据，但编解码一律抛出 NotSupportedError，
// 不再静默复用 Latin-1 表。
const UNSUPPORTED_SINGLE_BYTE: SingleByteDescriptor[] = [
    {
        codePage: 20261,
        webName: "x-cp20261",
        displayName: "T.61",
        names: ["x-cp20261", "t61", "t.61", "20261"],
        table: ""
    },
    {
        codePage: 20269,
        webName: "x-cp20269",
        displayName: "ISO 6937 Non-Spacing Accent",
        names: ["x-cp20269", "iso-6937", "iso6937", "20269"],
        table: ""
    },
    {
        codePage: 29001,
        webName: "x-Europa",
        displayName: "Europa 3",
        names: ["x-Europa", "x-europa", "europa", "29001"],
        table: ""
    }
];
for (const descriptor of UNSUPPORTED_SINGLE_BYTE) {
    Encoding.registerEncoding(new EncodingInfo(
        descriptor.codePage,
        descriptor.displayName,
        descriptor.webName,
        descriptor.names,
        new UnsupportedEncoding(descriptor.codePage, descriptor.displayName, descriptor.webName, true)
    ));
}
