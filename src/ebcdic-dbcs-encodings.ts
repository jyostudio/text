import Encoding from "./encoding.js";
import EncodingInfo from "./encoding-info.js";
import LegacyEncoding, { LegacyCodec } from "./legacy-encoding.js";
import UnsupportedEncoding from "./unsupported-encoding.js";
import {
    EBCDIC_930_CHUNKS, EBCDIC_930_EXTRAS, EBCDIC_930_SINGLE,
    EBCDIC_931_CHUNKS, EBCDIC_931_EXTRAS, EBCDIC_931_SINGLE,
    EBCDIC_933_CHUNKS, EBCDIC_933_EXTRAS, EBCDIC_933_SINGLE,
    EBCDIC_935_CHUNKS, EBCDIC_935_EXTRAS, EBCDIC_935_SINGLE,
    EBCDIC_937_CHUNKS, EBCDIC_937_EXTRAS, EBCDIC_937_SINGLE,
    EBCDIC_939_CHUNKS, EBCDIC_939_EXTRAS, EBCDIC_939_SINGLE
} from "./legacy-multibyte-tables.js";
import { appendUnits, buildEncodeMap, buildSlots } from "./dbcs-codec.js";

const LEAD_MIN = 0x40;
const MAX_BYTE = 0xFE;
const COLUMNS = 191;

function createEbcdicDbcsCodec(
    singleArray: (string | null)[],
    chunks: (string | number)[][],
    extras: [number, string][]
): LegacyCodec {
    const single: (string | undefined)[] = singleArray.map((v) => v === null ? undefined : v);
    const slots = buildSlots(chunks, COLUMNS * COLUMNS, extras);
    let encodeMap: Map<string, number> | null = null;
    let questionByte = 0x3F;

    return {
        encode(text: string): Uint8Array {
            if (encodeMap === null) {
                const initial = new Map<string, number>();
                for (let i = 0; i < 256; i++) {
                    const value = single[i];
                    if (value !== undefined && !initial.has(value)) {
                        initial.set(value, i);
                    }
                }
                questionByte = initial.get("?") ?? 0x3F;
                encodeMap = buildEncodeMap(
                    slots,
                    (index) => ((LEAD_MIN + Math.floor(index / COLUMNS)) << 8) | (LEAD_MIN + (index % COLUMNS)),
                    undefined,
                    initial
                );
            }
            const out = new Uint8Array(text.length * 4 + 8);
            let pos = 0;
            let shifted = false;
            const toAscii = (): void => {
                if (shifted) {
                    out[pos++] = 0x0F;
                    shifted = false;
                }
            };
            for (let i = 0; i < text.length;) {
                const cp = text.codePointAt(i) as number;
                const ch = cp > 0xFFFF ? text.slice(i, i + 2) : text[i];
                i += cp > 0xFFFF ? 2 : 1;
                const code = encodeMap.get(ch);
                if (code === undefined) {
                    toAscii();
                    out[pos++] = questionByte;
                } else if (code <= 0xFF) {
                    toAscii();
                    out[pos++] = code;
                } else {
                    if (!shifted) {
                        out[pos++] = 0x0E;
                        shifted = true;
                    }
                    out[pos++] = (code >>> 8) & 0xFF;
                    out[pos++] = code & 0xFF;
                }
            }
            toAscii();
            return pos === out.length ? out : out.slice(0, pos);
        },
        decode(bytes: Uint8Array, start: number, count: number): string {
            const end = start + count;
            const units: number[] = [];
            let result = "";
            let shifted = false;
            let i = start;
            while (i < end) {
                const byte = bytes[i];
                if (byte === 0x0E) {
                    shifted = true;
                    i++;
                    continue;
                }
                if (byte === 0x0F) {
                    shifted = false;
                    i++;
                    continue;
                }
                if (!shifted) {
                    const value = single[byte];
                    if (value !== undefined) {
                        appendUnits(units, value);
                    } else {
                        units.push(0xFFFD);
                    }
                    i++;
                } else if (i + 1 < end && byte >= LEAD_MIN && byte <= MAX_BYTE && bytes[i + 1] >= LEAD_MIN && bytes[i + 1] <= MAX_BYTE) {
                    const mapped = slots[(byte - LEAD_MIN) * COLUMNS + (bytes[i + 1] - LEAD_MIN)];
                    if (mapped !== undefined) {
                        appendUnits(units, mapped);
                    } else {
                        units.push(0xFFFD);
                    }
                    i += 2;
                } else {
                    units.push(0xFFFD);
                    i++;
                }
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

function memo(factory: () => LegacyCodec): () => LegacyCodec {
    let cached: LegacyCodec | null = null;
    return () => cached ??= factory();
}

const codec930 = memo(() => createEbcdicDbcsCodec(EBCDIC_930_SINGLE, EBCDIC_930_CHUNKS, EBCDIC_930_EXTRAS));
const codec931 = memo(() => createEbcdicDbcsCodec(EBCDIC_931_SINGLE, EBCDIC_931_CHUNKS, EBCDIC_931_EXTRAS));
const codec933 = memo(() => createEbcdicDbcsCodec(EBCDIC_933_SINGLE, EBCDIC_933_CHUNKS, EBCDIC_933_EXTRAS));
const codec935 = memo(() => createEbcdicDbcsCodec(EBCDIC_935_SINGLE, EBCDIC_935_CHUNKS, EBCDIC_935_EXTRAS));
const codec937 = memo(() => createEbcdicDbcsCodec(EBCDIC_937_SINGLE, EBCDIC_937_CHUNKS, EBCDIC_937_EXTRAS));
const codec939 = memo(() => createEbcdicDbcsCodec(EBCDIC_939_SINGLE, EBCDIC_939_CHUNKS, EBCDIC_939_EXTRAS));

function registerReal(
    codePage: number,
    displayName: string,
    webName: string,
    names: string[],
    instance: LegacyEncoding
): void {
    Encoding.registerEncoding(new EncodingInfo(codePage, displayName, webName, names, instance));
}

function registerUnsupported(
    codePage: number,
    displayName: string,
    webName: string,
    names: string[]
): void {
    Encoding.registerEncoding(new EncodingInfo(
        codePage,
        displayName,
        webName,
        names,
        new UnsupportedEncoding(codePage, displayName, webName)
    ));
}

export class EBCDIC930Encoding extends LegacyEncoding {
    public constructor() {
        super(codec930(), 50930, "Japanese (EBCDIC Katakana Extended)", "x-ebcdic-japanese");
    }
    static {
        registerReal(50930, "Japanese (EBCDIC Katakana Extended)", "x-ebcdic-japanese", ["x-ebcdic-japanese", "ibm-930", "ibm930", "cp930", "930"], new EBCDIC930Encoding());
    }
}

export class EBCDIC931Encoding extends LegacyEncoding {
    public constructor() {
        super(codec931(), 50931, "Japanese (EBCDIC US-Canada Extended)", "x-ebcdic-japanese-us");
    }
    static {
        registerReal(50931, "Japanese (EBCDIC US-Canada Extended)", "x-ebcdic-japanese-us", ["x-ebcdic-japanese-us", "ibm-931", "ibm931", "cp931", "50931"], new EBCDIC931Encoding());
    }
}

export class EBCDIC933Encoding extends LegacyEncoding {
    public constructor() {
        super(codec933(), 50933, "Korean (EBCDIC Extended)", "x-ebcdic-korean");
    }
    static {
        registerReal(50933, "Korean (EBCDIC Extended)", "x-ebcdic-korean", ["x-ebcdic-korean", "ibm-933", "ibm933", "cp933", "933"], new EBCDIC933Encoding());
        registerUnsupported(20833, "IBM EBCDIC Korean Extended", "x-EBCDIC-KoreanExtended", ["x-EBCDIC-KoreanExtended", "x-ebcdic-koreanextended", "20833"]);
    }
}

export class EBCDIC935Encoding extends LegacyEncoding {
    public constructor() {
        super(codec935(), 50935, "Chinese Simplified (EBCDIC Extended)", "x-ebcdic-chinese-simplified");
    }
    static {
        registerReal(50935, "Chinese Simplified (EBCDIC Extended)", "x-ebcdic-chinese-simplified", ["x-ebcdic-chinese-simplified", "ibm-935", "ibm935", "cp935", "935"], new EBCDIC935Encoding());
        registerUnsupported(50936, "Chinese Simplified (EBCDIC)", "x-ebcdic-chinese", ["x-ebcdic-chinese", "50936"]);
    }
}

export class EBCDIC937Encoding extends LegacyEncoding {
    public constructor() {
        super(codec937(), 50937, "Chinese Traditional (EBCDIC)", "x-ebcdic-chinese-traditional");
    }
    static {
        registerReal(50937, "Chinese Traditional (EBCDIC)", "x-ebcdic-chinese-traditional", ["x-ebcdic-chinese-traditional", "ibm-937", "ibm937", "cp937", "937"], new EBCDIC937Encoding());
    }
}

export class EBCDIC939Encoding extends LegacyEncoding {
    public constructor() {
        super(codec939(), 50939, "Japanese (EBCDIC Latin Extended)", "x-ebcdic-japanese-latin");
    }
    static {
        registerReal(50939, "Japanese (EBCDIC Latin Extended)", "x-ebcdic-japanese-latin", ["x-ebcdic-japanese-latin", "ibm-939", "ibm939", "cp939", "939"], new EBCDIC939Encoding());
    }
}
