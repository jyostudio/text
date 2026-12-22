import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
    StringBuilder,
    Encoding,
    EncodingInfo,
    ASCIIEncoding,
    UTF8Encoding,
    UnicodeEncoding,
    UTF32Encoding,
    UTF7Encoding,
    GB18030Encoding,
    GBKEncoding,
    GB2312Encoding,
    Big5Encoding,
    Big5HKSCSEncoding,
    Big5ClassicEncoding,
    ShiftJISEncoding,
    CP932Encoding,
    StrictShiftJISEncoding,
    EUCJPEncoding,
    EUCJP0212Encoding,
    ISO2022JPEncoding,
    ISO2022JPKanaEncoding,
    ISO2022JPSOSIEncoding,
    EUCKREncoding,
    StrictEUCKREncoding,
    WansungEncoding,
    EUCCNEncoding,
    Big5EtenEncoding,
    EBCDIC931Encoding,
    UnsupportedEncoding,
    UnsupportedEncodingError,
    HZGB2312Encoding,
    ISO2022KREncoding,
    SingleByteEncoding,
    SINGLE_BYTE_INSTANCES,
    EncodingDetector,
    detectEncoding,
    detectEncodings
} from "../dist/index.js";

const utf8 = new UTF8Encoding();
const utf8Bom = new UTF8Encoding(true);
const utf16le = new UnicodeEncoding(false, true);
const utf16be = new UnicodeEncoding(true, true);
const utf32le = new UTF32Encoding(false, true);
const utf32be = new UTF32Encoding(true, true);
const utf7 = new UTF7Encoding();
const utf7Optionals = new UTF7Encoding(true);
const ascii = new ASCIIEncoding();
const nativeEncoder = new TextEncoder();
const nativeDecoder = new TextDecoder("utf-8");

const bytesOf = (text) => new TextEncoder().encode(text);
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");

test("ASCII 编码/解码与 .NET 语义一致", () => {
    assert.deepEqual(Array.from(ascii.getBytes("Hello")), [72, 101, 108, 108, 111]);
    assert.deepEqual(Array.from(ascii.getBytes("你好😊")), [63, 63, 63, 63]);
    assert.equal(ascii.getString(new Uint8Array([0x41, 0x80, 0xFF])), "A??");
    assert.equal(ascii.getByteCount("你好😊"), 4);
    assert.equal(ascii.getCharCount(new Uint8Array([0x41, 0x80, 0xFF])), 3);

    const base = new Uint8Array([0x41, 0x42, 0x43, 0x44, 0x45, 0x46]);
    const view = base.subarray(2, 5);
    assert.equal(ascii.getString(view), "CDE");
    assert.equal(ascii.getString(view, 1, 2), "DE");
    assert.equal(ascii.getString(view, 1, 2), ascii.getString(new Uint8Array([0x44, 0x45])));
});

test("UTF-8 编码与 TextEncoder 一致（含未配对代理项）", () => {
    for (const s of ["", "abc", "你好世界", "😊", "a😊b", "a\u0000b", "\uD800", "\uDC00", "a\uD83Db", "\uDBFF\uDFFF"]) {
        assert.equal(hex(utf8.getBytes(s)), hex(nativeEncoder.encode(s)), JSON.stringify(s));
        assert.equal(utf8.getByteCount(s), utf8.getBytes(s).length, JSON.stringify(s));
    }
    // 切片把代理对拆开时，未配对的半个代理项也按 U+FFFD 编码
    assert.equal(hex(utf8.getBytes("😊", 0, 1)), "ef bf bd");
});

test("UTF-8 解码与 TextDecoder 的替换语义一致", () => {
    const seqs = [
        [0xC2, 0x80], [0xE4, 0xB8, 0xAD], [0xF0, 0x9F, 0x98, 0x8A],
        [0x80], [0x80, 0x80], [0xC2], [0xE4], [0xE4, 0xB8], [0xF0, 0x9F, 0x98],
        [0xC2, 0x41], [0xE4, 0x41, 0xAD], [0xC0, 0x80], [0xE0, 0x80, 0x80], [0xF0, 0x80, 0x80, 0x80],
        [0xED, 0xA0, 0x80], [0xF4, 0x8F, 0xBF, 0xBF], [0xF4, 0x90, 0x80, 0x80], [0xF5, 0x80, 0x80, 0x80],
        [0xFF], [0xF8, 0x88, 0x80, 0x80], [0xE4, 0xB8, 0x41, 0xE4, 0xB8, 0xAD]
    ];
    for (const arr of seqs) {
        const bytes = new Uint8Array(arr);
        const expected = nativeDecoder.decode(bytes);
        assert.equal(utf8.getString(bytes), expected, hex(bytes));
        assert.equal(utf8.getCharCount(bytes), expected.length, hex(bytes));
    }

    const base = utf8.getBytes("xxABCyy");
    const view = base.subarray(2, 5);
    assert.equal(utf8.getString(view), "ABC");
    assert.equal(utf8.getString(view, 1, 2), "BC");
    assert.equal(utf8.getCharCount(view, 1, 2), 2);
});

test("UTF-16 编解码：字节序、代理项、奇数长度与子视图", () => {
    const expectedLE = (s) => new Uint8Array(Buffer.from(s, "utf16le"));
    const swap = (b) => {
        const out = new Uint8Array(b.length);
        for (let i = 0; i + 1 < b.length; i += 2) {
            out[i] = b[i + 1];
            out[i + 1] = b[i];
        }
        return out;
    };
    for (const s of ["", "abc", "你好", "😊", "a😊b"]) {
        assert.equal(hex(utf16le.getBytes(s)), hex(expectedLE(s)));
        assert.equal(hex(utf16be.getBytes(s)), hex(swap(expectedLE(s))));
        assert.equal(utf16le.getByteCount(s), s.length * 2);
        assert.equal(utf16le.getCharCount(utf16le.getBytes(s)), s.length);
    }
    // 未配对代理项替换为 U+FFFD
    assert.equal(hex(utf16le.getBytes("\uD800")), "fd ff");
    assert.equal(hex(utf16be.getBytes("\uD800")), "ff fd");

    // 奇数长度尾部产生一个替换字符
    assert.equal(utf16le.getString(new Uint8Array([0x41, 0x00, 0x42])), "A\uFFFD");
    assert.equal(utf16le.getString(new Uint8Array([0x00, 0xD8])), "\uFFFD");
    assert.equal(utf16le.getString(new Uint8Array([0x00, 0xD8, 0x00, 0xDC])), "𐀀");
    assert.equal(utf16le.getString(new Uint8Array([0x00, 0xDC, 0x00, 0xD8])), "\uFFFD\uFFFD");

    const base = new Uint8Array([0x00, 0x41, 0x42, 0x43, 0x44, 0x45]);
    const view = base.subarray(2, 6);
    assert.equal(utf16le.getString(view), "䍂䕄");
    assert.equal(utf16le.getString(view, 0, 2), "䍂");
});

test("UTF-32 编解码：字节序、非法码点、非 4 字节对齐与子视图", () => {
    const expected = (s, big) => {
        const units = [];
        for (const cp of Array.from(s, (c) => c.codePointAt(0))) units.push(cp);
        const out = new Uint8Array(units.length * 4);
        const view = new DataView(out.buffer);
        units.forEach((cp, i) => view.setUint32(i * 4, cp, !big));
        return out;
    };
    for (const s of ["", "abc", "你好", "😊", "a😊b"]) {
        assert.equal(hex(utf32le.getBytes(s)), hex(expected(s, false)));
        assert.equal(hex(utf32be.getBytes(s)), hex(expected(s, true)));
        assert.equal(utf32le.getByteCount(s), utf32le.getBytes(s).length);
        assert.equal(utf32le.getCharCount(utf32le.getBytes(s)), s.length);
    }
    assert.equal(hex(utf32le.getBytes("\uD800")), "fd ff 00 00");
    assert.equal(hex(utf32be.getBytes("\uD800")), "00 00 ff fd");

    // 超出 Unicode 范围、代理项码点、尾部不完整都替换为 U+FFFD
    assert.equal(utf32le.getString(new Uint8Array([0x00, 0xD8, 0x00, 0x00])), "\uFFFD");
    assert.equal(utf32le.getString(new Uint8Array([0xFF, 0xFF, 0xFF, 0xFF])), "\uFFFD");
    assert.equal(utf32le.getString(new Uint8Array([0x00, 0x00, 0x11, 0x00])), "\uFFFD");
    assert.equal(utf32le.getString(new Uint8Array([0x41, 0, 0, 0, 0x42])), "A\uFFFD");
    assert.equal(utf32le.getCharCount(new Uint8Array([0x0A, 0xF6, 0x01, 0x00])), 2);

    const base = new Uint8Array([0, 0, 0, 0x41, 0x42, 0, 0, 0, 0x43, 0, 0, 0]);
    const view = base.subarray(4, 12);
    assert.equal(utf32le.getString(view), "BC");
    assert.equal(utf32le.getString(view, 0, 4), "B");
});

test("各编码的 ByteCount / CharCount 与实际结果一致", () => {
    const encodings = [ascii, utf8, utf16le, utf16be, utf32le, utf32be];
    for (const enc of encodings) {
        for (const s of ["", "abc", "你好", "😊", "a😊b", "\uD800"]) {
            const bytes = enc.getBytes(s);
            assert.equal(enc.getByteCount(s), bytes.length, `${enc.webName} ${JSON.stringify(s)}`);
            assert.equal(enc.getCharCount(bytes), enc.getString(bytes).length, `${enc.webName} ${JSON.stringify(s)}`);
        }
    }
});

test("Encoding.convert 正确处理子视图与代理对", () => {
    const bytes = utf8.getBytes("xxABCyy");
    assert.equal(ascii.getString(Encoding.convert(utf8, ascii, bytes.subarray(2, 5))), "ABC");
    assert.equal(ascii.getString(Encoding.convert(utf8, ascii, bytes.subarray(2, 5), 1, 2)), "BC");

    const text = "Hi😊你好";
    const u16 = Encoding.convert(utf8, utf16le, utf8.getBytes(text));
    assert.equal(utf8.getString(Encoding.convert(utf16le, utf8, u16)), text);
    assert.equal(utf32be.getString(Encoding.convert(utf8, utf32be, utf8.getBytes(text))), text);
});

test("BOM 前导码与注册表查询", () => {
    assert.deepEqual(Array.from(utf8.getPreamble()), []);
    assert.deepEqual(Array.from(utf8Bom.getPreamble()), [0xEF, 0xBB, 0xBF]);
    assert.deepEqual(Array.from(utf16le.getPreamble()), [0xFF, 0xFE]);
    assert.deepEqual(Array.from(utf16be.getPreamble()), [0xFE, 0xFF]);
    assert.deepEqual(Array.from(utf32le.getPreamble()), [0xFF, 0xFE, 0x00, 0x00]);
    assert.deepEqual(Array.from(utf32be.getPreamble()), [0x00, 0x00, 0xFE, 0xFF]);

    // GetString 不应剥离数据本身以 BOM 开头的 U+FEFF
    assert.equal(utf8.getString(new Uint8Array([0xEF, 0xBB, 0xBF, 0x41])), "\uFEFFA");
    assert.equal(utf16le.getString(new Uint8Array([0xFF, 0xFE, 0x41, 0x00])), "\uFEFFA");
    assert.equal(utf16be.getString(new Uint8Array([0xFE, 0xFF, 0x00, 0x41])), "\uFEFFA");
    assert.equal(utf32le.getString(new Uint8Array([0xFF, 0xFE, 0x00, 0x00, 0x41, 0, 0, 0])), "\uFEFFA");

    assert.equal(Encoding.getEncoding("UTF-8").webName, "utf-8");
    assert.equal(Encoding.getEncoding("UTF_8").webName, "utf-8");
    assert.equal(Encoding.getEncoding(65001).webName, "utf-8");
    assert.equal(Encoding.getEncoding(0), Encoding.getEncoding("utf-8"));
    assert.equal(Encoding.getEncoding(0).codePage, 65001);
    assert.equal(Encoding.getEncoding("utf-8").codePage, 65001);
    assert.equal(Encoding.getEncoding(1200).codePage, 1200);
    assert.equal(Encoding.getEncoding(1201).codePage, 1201);
    assert.equal(Encoding.getEncoding(12000).codePage, 12000);
    assert.equal(Encoding.getEncoding(12001).codePage, 12001);
    assert.throws(() => Encoding.getEncoding(-1), RangeError);
    assert.throws(() => Encoding.getEncoding(65536), RangeError);
    assert.throws(() => Encoding.getEncoding("nope"), /未找到编码/);

    // EncodingInfo 可独立构造并注册
    const custom = new ASCIIEncoding();
    const info = new EncodingInfo(99999, "Custom", "custom-test", ["custom-test"], custom);
    assert.equal(info.getEncoding(), custom);
});

test("StringBuilder 支持 UTF-16 代理项与 Emoji", () => {
    assert.equal(new StringBuilder().append("😊").toString(), "😊");
    assert.equal(new StringBuilder().append("😊").length, 2);
    assert.equal(new StringBuilder("a").insert(0, "😊").toString(), "😊a");
    assert.equal(new StringBuilder().appendLine("😊").toString(), "😊\r\n");
    assert.equal(new StringBuilder("a").append({ toString: () => "😊" }).toString(), "a😊");
    assert.equal(new StringBuilder("😊").toString(), "😊");
    assert.equal(new StringBuilder("A").append(null).toString(), "A");
    assert.equal(new StringBuilder("A").insert(0, null).toString(), "A");
    assert.throws(() => new StringBuilder("A").replace(null, "x"), RangeError);
});

test("StringBuilder 代理行为与迭代", () => {
    const sb = new StringBuilder("Hello");
    assert.equal(sb.append("!"), sb);
    assert.equal(sb[0], "H");
    assert.equal([...sb].join(""), "Hello!");
    const out = [];
    for (const ch of sb) out.push(ch);
    assert.equal(out.join(""), "Hello!");
    assert.equal(Object.prototype.toString.call(sb), "[object Object]");
    assert.equal(new StringBuilder("a").append("b")[0], "a");

    assert.throws(() => { sb[0] = "XYZ"; }, RangeError);
    assert.throws(() => { sb[0] = ""; }, RangeError);
    assert.throws(() => { sb[0] = 1; }, TypeError);
    assert.throws(() => { sb[sb.length] = "x"; }, RangeError);
    assert.throws(() => { sb[-1] = "x"; }, RangeError);
});

test("StringBuilder 参数校验与容量/长度约束", () => {
    assert.throws(() => new StringBuilder("hello", -1, 3), RangeError);
    assert.throws(() => new StringBuilder("hello", 2, -1), RangeError);
    assert.throws(() => new StringBuilder(NaN), RangeError);
    assert.throws(() => new StringBuilder(Infinity), RangeError);

    const sb = new StringBuilder("a");
    assert.throws(() => sb.append("hello", -2, 2), RangeError);
    assert.throws(() => sb.append("hello", 0, -1), RangeError);
    assert.throws(() => sb.append(["x"], 5, 1), RangeError);
    assert.throws(() => sb.append(["x"], 0, -1), RangeError);
    assert.throws(() => sb.append(["xy"]), RangeError);
    assert.throws(() => sb.append(["", "x"]), RangeError);
    assert.throws(() => sb.append("x", -1), RangeError);
    assert.throws(() => sb.insert(0, "x", -1), RangeError);
    assert.throws(() => sb.insert(5, "x"), RangeError);
    assert.throws(() => sb.insert(0, ["x"], 2, 1), RangeError);
    assert.throws(() => sb.replace("x", "y", 3, 99), RangeError);
    assert.throws(() => sb.replace("x", "y", 0, -1), RangeError);
    assert.throws(() => sb.replace("", "y"), RangeError);
    assert.throws(() => sb.toString(0, 99), RangeError);
    assert.throws(() => sb.copyTo(0, [], 0, 1), RangeError);
    assert.throws(() => sb.copyTo(0, ["a"], -1, 1), RangeError);

    const limited = new StringBuilder(3);
    limited.append("abc");
    assert.throws(() => limited.append("d"), RangeError);
    assert.throws(() => { limited.length = 4; }, RangeError);
    limited.length = 2;
    assert.equal(limited.toString(), "ab");

    const grow = new StringBuilder("hi");
    grow.length = 4;
    grow.append("!");
    assert.equal(grow.length, 5);
    assert.equal(grow.toString(), "hi\u0000\u0000!");
});

test("纯 JS UTF-8 回退实现与 TextEncoder/TextDecoder 一致", () => {
    const entry = new URL("../dist/index.js", import.meta.url).href;
    const script = [
        "globalThis.TextEncoder = undefined;",
        "globalThis.TextDecoder = undefined;",
        `const { UTF8Encoding } = await import(${JSON.stringify(entry)});`,
        "const enc = new UTF8Encoding();",
        "const cases = ['', 'abc', '你好世界', '😊', 'a😊b', '\\uD800', '\\uDC00', 'a\\uD83Db'];",
        "const seqs = [[0x80],[0xC2],[0xE4,0xB8],[0xE4,0x41,0xAD],[0xC0,0x80],[0xF4,0x90,0x80,0x80],[0xED,0xA0,0x80],[0xF4,0x8F,0xBF,0xBF],[0xE4,0xB8,0x41,0xE4,0xB8,0xAD]];",
        "const out = { encode: cases.map((s) => [enc.getByteCount(s), Array.from(enc.getBytes(s))]), decode: seqs.map((a) => { const b = new Uint8Array(a); return [enc.getString(b), enc.getCharCount(b)]; }) };",
        "process.stdout.write(JSON.stringify(out));"
    ].join("\n");
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    const strings = ["", "abc", "你好世界", "😊", "a😊b", "\uD800", "\uDC00", "a\uD83Db"];
    strings.forEach((s, i) => {
        const expected = Array.from(nativeEncoder.encode(s));
        assert.deepEqual(out.encode[i][1], expected, JSON.stringify(s));
        assert.equal(out.encode[i][0], expected.length, JSON.stringify(s));
    });
    const seqs = [[0x80],[0xC2],[0xE4,0xB8],[0xE4,0x41,0xAD],[0xC0,0x80],[0xF4,0x90,0x80,0x80],[0xED,0xA0,0x80],[0xF4,0x8F,0xBF,0xBF],[0xE4,0xB8,0x41,0xE4,0xB8,0xAD]];
    seqs.forEach((arr, i) => {
        const bytes = new Uint8Array(arr);
        assert.equal(out.decode[i][0], nativeDecoder.decode(bytes), hex(bytes));
        assert.equal(out.decode[i][1], nativeDecoder.decode(bytes).length, hex(bytes));
    });
});

test("UTF-7 编解码符合 RFC 2152 且支持 allowOptionals", () => {
    assert.equal(utf7.getString(utf7.getBytes("Hello")), "Hello");
    assert.equal(Buffer.from(utf7.getBytes("日本語")).toString("latin1"), "+ZeVnLIqe-");
    assert.equal(Buffer.from(utf7.getBytes("Item 3 is £1.")).toString("latin1"), "Item 3 is +AKM-1.");
    assert.equal(Buffer.from(utf7Optionals.getBytes("Hi Mom -☺-!")).toString("latin1"), "Hi Mom -+Jjo--!");
    assert.equal(Buffer.from(utf7.getBytes("😊")).toString("latin1"), "+2D3eCg-");
    assert.equal(Buffer.from(utf7.getBytes("a+b")).toString("latin1"), "a+-b");
    assert.equal(Buffer.from(utf7.getBytes("+-")).toString("latin1"), "+--");

    assert.equal(utf7.getString(Buffer.from("A+ImIDkQ.", "latin1")), "A≢Α.");
    assert.equal(utf7.getString(Buffer.from("A+ImIDkQ-.", "latin1")), "A≢Α.");
    assert.equal(utf7.getString(Buffer.from("Hi Mom -+Jjo--!", "latin1")), "Hi Mom -☺-!");
    assert.equal(utf7.getString(Buffer.from("Hi Mom +Jjo-!", "latin1")), "Hi Mom ☺!");
    assert.equal(utf7.getString(Buffer.from("+-", "latin1")), "+");
    assert.equal(utf7.getString(Buffer.from("+Vttm+E6UfZM-", "latin1")), "四書五經");
    assert.equal(utf7.getString(Buffer.from("+2D3eCg-", "latin1")), "😊");

    // 默认不直接输出 Set O；启用 allowOptionals 后直接输出
    assert.notEqual(Buffer.from(utf7.getBytes("!")).toString("latin1"), "!");
    assert.equal(Buffer.from(utf7Optionals.getBytes("!")).toString("latin1"), "!");
    assert.equal(Buffer.from(utf7.getBytes("=")).toString("latin1"), "+AD0-");
    assert.equal(Buffer.from(utf7Optionals.getBytes("=")).toString("latin1"), "=");

    for (const enc of [utf7, utf7Optionals]) {
        for (const s of ["", "Hello", "A≢Α.", "Hi Mom -☺-!", "日本語", "Item 3 is £1.", "1+1=2", "😊", "\uD800", "+-", "\u0000\u007F"]) {
            const bytes = enc.getBytes(s);
            assert.equal(enc.getByteCount(s), bytes.length, JSON.stringify(s));
            assert.equal(enc.getString(bytes), s, JSON.stringify(s));
            assert.equal(enc.getCharCount(bytes), enc.getString(bytes).length, JSON.stringify(s));
        }
    }

    const raw = bytesOf("xx+ZeVnLIqe-yy");
    assert.equal(utf7.getString(raw.subarray(2, 12)), "日本語");
    assert.equal(utf7.getString(raw, 2, 10), "日本語");
    assert.equal(utf7.getCharCount(raw, 2, 10), 3);
    assert.equal(Buffer.from(utf7.getBytes("xx日本語yy", 2, 3)).toString("latin1"), "+ZeVnLIqe-");
    assert.throws(() => utf7.getBytes("abc", 2, 5), RangeError);
    assert.throws(() => utf7.getString(new Uint8Array([0x41]), 1, 1), RangeError);

    // 非法序列按替换字符处理
    assert.equal(utf7.getString(bytesOf("abc+")), "abc\uFFFD");
    assert.equal(utf7.getString(bytesOf("+!")), "\uFFFD!");
    assert.equal(utf7.getString(bytesOf("+B-")), "\uFFFD");
    assert.equal(utf7.getString(new Uint8Array([0x41, 0x80])), "A\uFFFD");

    // 元数据与注册表
    assert.equal(utf7.codePage, 65000);
    assert.equal(utf7.webName, "utf-7");
    assert.equal(utf7.encodingName, "Unicode (UTF-7)");
    assert.deepEqual(Array.from(utf7.getPreamble()), []);
    assert.equal(Encoding.getEncoding(65000).webName, "utf-7");
    assert.equal(Encoding.getEncoding("utf-7").codePage, 65000);
    assert.equal(Encoding.getEncoding("utf7").webName, "utf-7");
    assert.ok(Encoding.getEncoding("utf-7") instanceof UTF7Encoding);
});

test("CJK 传统编码（GB18030/GBK/GB2312/Big5/Shift_JIS/EUC-JP/ISO-2022-JP/EUC-KR）", () => {
    const cases = [
        [new GB18030Encoding(), "gb18030", 54936, "中文测试，你好世界😊€"],
        [new GBKEncoding(), "gbk", 936, "中文测试，你好世界"],
        [new GB2312Encoding(), "gb2312", 20936, "中文测试，你好世界"],
        [new Big5Encoding(), "big5", 950, "繁體中文測試，你好世界"],
        [new ShiftJISEncoding(), "shift_jis", 932, "日本語テスト、こんにちは世界"],
        [new EUCJPEncoding(), "euc-jp", 51932, "日本語テスト、こんにちは世界"],
        [new ISO2022JPEncoding(), "iso-2022-jp", 50220, "日本語テスト、こんにちは世界"],
        [new EUCKREncoding(), "euc-kr", 949, "한국어 테스트, 안녕하세요 세계"]
    ];

    for (const [enc, label, codePage, text] of cases) {
        assert.equal(enc.codePage, codePage);
        assert.equal(enc.webName, label);
        assert.deepEqual(Array.from(enc.getPreamble()), []);
        assert.ok(Encoding.getEncoding(codePage) instanceof enc.constructor, label);
        assert.ok(Encoding.getEncoding(label) instanceof enc.constructor, label);

        const bytes = enc.getBytes(text);
        assert.equal(enc.getByteCount(text), bytes.length, label);
        assert.equal(enc.getString(bytes), text, label);
        assert.equal(enc.getCharCount(bytes), text.length, label);
        // 与 Node/WHATWG TextDecoder 的解码结果一致
        assert.equal(new TextDecoder(label, { ignoreBOM: true }).decode(bytes), text, label);

        // 子视图与范围参数
        const wrapped = new Uint8Array(bytes.length + 2);
        wrapped[0] = 0x41;
        wrapped.set(bytes, 1);
        wrapped[bytes.length + 1] = 0x5A;
        const view = wrapped.subarray(1, bytes.length + 1);
        assert.equal(enc.getString(view), text, label);
        assert.equal(enc.getString(wrapped, 1, bytes.length), text, label);
        assert.equal(enc.getCharCount(wrapped, 1, bytes.length), text.length, label);
        assert.throws(() => enc.getBytes("abc", 2, 5), RangeError);
        assert.throws(() => enc.getString(new Uint8Array([0x41]), 1, 1), RangeError);
    }

    // 代表性字节序列
    const gbk = new GBKEncoding();
    assert.equal(hex(gbk.getBytes("中文")), "d6 d0 ce c4");
    const gb18030 = new GB18030Encoding();
    assert.equal(gb18030.getString(gb18030.getBytes("𠀀😊")), "𠀀😊");
    assert.equal(new ShiftJISEncoding().getString(new Uint8Array([0x93, 0xFA])), "日");
    assert.equal(new EUCJPEncoding().getString(new Uint8Array([0xC6, 0xFC])), "日");
    assert.equal(new EUCKREncoding().getString(new Uint8Array([0xC7, 0xD1, 0xB1, 0xB9, 0xBE, 0xEE])), "한국어");
    assert.equal(
        hex(new ISO2022JPEncoding().getBytes("日本語")),
        "1b 24 42 46 7c 4b 5c 38 6c 1b 28 42"
    );

    // GB2312 是独立的严格字符集，不等于 GBK 超集
    assert.notEqual(GB2312Encoding, GBKEncoding);
    assert.ok(Encoding.getEncoding("gb2312") instanceof GB2312Encoding);
    assert.ok(Encoding.getEncoding(20936) instanceof GB2312Encoding);
    assert.ok(Encoding.getEncoding(936) instanceof GBKEncoding);
    assert.ok(Encoding.getEncoding("cp936") instanceof GBKEncoding);
    assert.ok(Encoding.getEncoding("big5") instanceof Big5Encoding);
    assert.ok(Encoding.getEncoding("cp950") instanceof Big5Encoding);
    assert.ok(Encoding.getEncoding("big5-hkscs") instanceof Big5HKSCSEncoding);
    assert.ok(Encoding.getEncoding("big5-classic") instanceof Big5ClassicEncoding);
    assert.ok(Encoding.getEncoding("shift-jis") instanceof ShiftJISEncoding);
    assert.ok(Encoding.getEncoding("cp932") instanceof CP932Encoding);
    assert.ok(Encoding.getEncoding("shift-jis-strict") instanceof StrictShiftJISEncoding);
    assert.ok(Encoding.getEncoding("euc-kr") instanceof EUCKREncoding);
    assert.ok(Encoding.getEncoding("cp949") instanceof EUCKREncoding);
    assert.ok(Encoding.getEncoding("euc-kr-strict") instanceof StrictEUCKREncoding);
    assert.ok(Encoding.getEncoding("x-cp20949") instanceof WansungEncoding);
    assert.ok(Encoding.getEncoding("euc-cn") instanceof EUCCNEncoding);
    assert.ok(Encoding.getEncoding("euc-jp-0212") instanceof EUCJP0212Encoding);
    assert.ok(Encoding.getEncoding("csISO2022JP") instanceof ISO2022JPKanaEncoding);
    assert.ok(Encoding.getEncoding("iso-2022-jp-so-si") instanceof ISO2022JPSOSIEncoding);
    assert.ok(Encoding.getEncoding("iso2022jp") instanceof ISO2022JPEncoding);
    assert.ok(Encoding.getEncoding("gb18030") instanceof GB18030Encoding);
});

test("GB2312 严格限制在 GB2312-80 字符集范围内", () => {
    const gb2312 = new GB2312Encoding();
    const gbk = new GBKEncoding();

    // GB2312 内有效字符可正常编码
    assert.equal(hex(gb2312.getBytes("中文")), "d6 d0 ce c4");
    assert.equal(gb2312.getString(new Uint8Array([0xD6, 0xD0, 0xCE, 0xC4])), "中文");
    assert.equal(hex(gb2312.getBytes("你好世界，。！？（）；：、")), hex(gbk.getBytes("你好世界，。！？（）；：、")));

    // GBK 扩展字符在 GB2312 下必须替换为 '?'，不能静默写入
    for (const ch of ["镕", "冇", "嘅", "€", "㑇", "😊", "ⅰ"]) {
        const out = gb2312.getBytes(ch);
        assert.equal(hex(out), "3f", ch);
    }
    assert.equal(hex(gbk.getBytes("镕")), "e9 46");
    assert.equal(hex(gbk.getBytes("冇")), "83 d3");
    assert.equal(hex(gbk.getBytes("ⅰ")), "a2 a1");
    assert.equal(hex(gbk.getBytes("①")), "a2 d9");

    // GBK 在 GB2312 码位框内补充的字符，GB2312 解码必须视为非法
    assert.equal(gb2312.getString(new Uint8Array([0xA2, 0xA1])), "\uFFFD");
    assert.equal(gbk.getString(new Uint8Array([0xA2, 0xA1])), "ⅰ");
    assert.equal(gb2312.getString(new Uint8Array([0x80])), "\uFFFD");

    // GB2312 与 GBK 在 a1a4 / a1aa 两处映射不同
    assert.equal(gb2312.getString(new Uint8Array([0xA1, 0xA4])), "\u30FB");
    assert.equal(gbk.getString(new Uint8Array([0xA1, 0xA4])), "\u00B7");
    assert.equal(gb2312.getString(new Uint8Array([0xA1, 0xAA])), "\u2015");
    assert.equal(gbk.getString(new Uint8Array([0xA1, 0xAA])), "\u2014");
    assert.equal(hex(gb2312.getBytes("\u30FB")), "a1 a4");
    assert.equal(hex(gb2312.getBytes("\u2015")), "a1 aa");
    assert.equal(hex(gb2312.getBytes("\u00B7")), "3f");
    assert.equal(hex(gb2312.getBytes("\u2014")), "3f");

    // 解码 GBK 扩展区字节流时不得解码出 GBK 字符
    assert.equal(gb2312.getString(gbk.getBytes("镕")), "\uFFFDF");
    assert.equal(gb2312.getString(gbk.getBytes("冇")), "\uFFFD\uFFFD");
    assert.equal(gb2312.getCharCount(gbk.getBytes("镕")), 2);

    // GB2312 内有效汉字/符号往返一致，Emoji 按单字符 '?' 替换
    const sample = "中华人民共和国①②③④⑤　、。・―～‖…";
    const bytes = gb2312.getBytes(sample);
    assert.equal(gb2312.getString(bytes), sample);
    assert.equal(gb2312.getByteCount(sample), bytes.length);
    assert.equal(gb2312.getCharCount(bytes), sample.length);
    assert.equal(hex(gb2312.getBytes("中文😊")), hex(gb2312.getBytes("中文")) + " 3f");

    // 非法双字节序列：保留可继续解析的 ASCII 尾字节
    assert.equal(gb2312.getString(new Uint8Array([0xC4, 0x41])), "\uFFFDA");
    assert.equal(gb2312.getString(new Uint8Array([0xC4])), "\uFFFD");

    // 子视图与范围参数
    const wrapped = new Uint8Array(6);
    wrapped[0] = 0x41;
    wrapped.set([0xD6, 0xD0, 0xCE, 0xC4], 1);
    wrapped[5] = 0x5A;
    assert.equal(gb2312.getString(wrapped.subarray(1, 5)), "中文");
    assert.equal(gb2312.getString(wrapped, 1, 4), "中文");
    assert.equal(gb2312.getCharCount(wrapped, 1, 4), 2);
});

test("HZ-GB-2312 与 ISO-2022-KR 有状态编码", () => {
    const hz = new HZGB2312Encoding();
    assert.equal(hz.codePage, 52936);
    assert.ok(Encoding.getEncoding("hz-gb-2312") instanceof HZGB2312Encoding);
    assert.ok(Encoding.getEncoding("hz") instanceof HZGB2312Encoding);
    assert.equal(hex(hz.getBytes("中文")), "7e 7b 56 50 4e 44 7e 7d");
    assert.equal(hex(hz.getBytes("Hello 中文 world")), hex(bytesOf("Hello ~{VPND~} world")));
    assert.equal(hex(hz.getBytes("a~b")), "61 7e 7e 62");
    assert.equal(hex(hz.getBytes("镕")), "3f");
    assert.equal(hz.getString(bytesOf("~{VPND~}")), "中文");
    assert.equal(hz.getString(bytesOf("~{VPND~}\n~{J@=g~}")), "中文\n世界");
    assert.equal(hz.getString(bytesOf("a~~b")), "a~b");
    for (const s of ["", "Hello", "中文", "中文，你好！", "中文\n世界", "a~b", "Hello 中文 world"]) {
        const bytes = hz.getBytes(s);
        assert.equal(hz.getString(bytes), s);
        assert.equal(hz.getByteCount(s), bytes.length);
        assert.equal(hz.getCharCount(bytes), s.length);
    }

    const kr = new ISO2022KREncoding();
    assert.equal(kr.codePage, 50225);
    assert.ok(Encoding.getEncoding("iso-2022-kr") instanceof ISO2022KREncoding);
    assert.ok(Encoding.getEncoding("iso2022kr") instanceof ISO2022KREncoding);
    assert.equal(hex(kr.getBytes("한국어")), "1b 24 29 43 0e 47 51 31 39 3e 6e 0f");
    assert.equal(hex(kr.getBytes("Hello 한국어 world")), hex(bytesOf("Hello \x1b$)C\x0eGQ1\x39>n\x0f world")));
    for (const s of ["", "Hello", "한국어", "Hello 한국어 world", "한국어, 안녕하세요 세계"]) {
        const bytes = kr.getBytes(s);
        assert.equal(kr.getString(bytes), s);
        assert.equal(kr.getByteCount(s), bytes.length);
        assert.equal(kr.getCharCount(bytes), s.length);
    }
});

test("单字节代码页（Windows/DOS/ISO-8859/KOI8/Mac）", () => {
    assert.ok(Object.keys(SINGLE_BYTE_INSTANCES).length >= 50);

    const win1252 = Encoding.getEncoding("windows-1252");
    assert.ok(win1252 instanceof SingleByteEncoding);
    assert.equal(win1252.codePage, 1252);
    assert.equal(Encoding.getEncoding("cp1252"), win1252);
    assert.equal(Encoding.getEncoding(1252), win1252);
    assert.equal(hex(win1252.getBytes("€")), "80");
    assert.equal(win1252.getString(new Uint8Array([0x80, 0x41, 0xE9])), "€Aé");
    assert.equal(win1252.getString(new Uint8Array([0x81])), "\uFFFD");
    assert.equal(hex(win1252.getBytes("中")), "3f");

    const latin1 = Encoding.getEncoding("latin1");
    assert.equal(latin1.codePage, 28591);
    assert.equal(latin1.webName, "iso-8859-1");
    assert.equal(latin1.getString(new Uint8Array([0xE9, 0xFF])), "éÿ");
    assert.deepEqual(Array.from(latin1.getBytes("éÿ")), [0xE9, 0xFF]);

    const cp437 = Encoding.getEncoding(437);
    assert.equal(cp437.webName, "ibm437");
    assert.equal(cp437.getString(new Uint8Array([0xC9, 0xBB, 0xC8])), "╔╗╚");
    assert.equal(Encoding.getEncoding("koi8-r").getString(Encoding.getEncoding("koi8-r").getBytes("Привет")), "Привет");
    assert.equal(Encoding.getEncoding("windows-1251").getString(Encoding.getEncoding("windows-1251").getBytes("Привет")), "Привет");
    assert.equal(Encoding.getEncoding("iso-8859-2").getString(Encoding.getEncoding("iso-8859-2").getBytes("Žluťoučký")), "Žluťoučký");
    assert.equal(Encoding.getEncoding("macintosh").getString(Encoding.getEncoding("macintosh").getBytes("café")), "café");

    // EBCDIC 与 .NET 其他单字节代码页
    const ibm037 = Encoding.getEncoding(37);
    assert.equal(ibm037.webName, "ibm037");
    assert.equal(ibm037.codePage, 37);
    assert.equal(hex(ibm037.getBytes("AB1")), "c1 c2 f1");
    assert.equal(ibm037.getString(new Uint8Array([0xC1, 0xC2, 0xF1])), "AB1");
    assert.equal(Encoding.getEncoding(500).getString(Encoding.getEncoding(500).getBytes("HELLO")), "HELLO");
    for (const cp of [37, 500, 1026, 1140, 870, 20273, 20277, 20278, 20280, 20284, 20285, 20290, 20297, 20418, 20420, 20423, 20424, 20871, 20880, 20905]) {
        const enc = Encoding.getEncoding(cp);
        assert.ok(enc instanceof SingleByteEncoding, String(cp));
        assert.equal(enc.getString(enc.getBytes("HELLO")), "HELLO", String(cp));
    }
    assert.equal(Encoding.getEncoding(708).webName, "asmo-708");
    assert.equal(Encoding.getEncoding(708).codePage, 708);
    assert.equal(Encoding.getEncoding(28601).webName, "iso-8859-11");
    assert.equal(Encoding.getEncoding(28601).codePage, 28601);
    // ASMO-708 与 ISO-8859-6 使用独立实例与独立登记（映射表按 iconv/Python 对照一致）
    const asmo = Encoding.getEncoding(708);
    const iso88596 = Encoding.getEncoding(28596);
    assert.notEqual(asmo, iso88596);
    assert.equal(iso88596.codePage, 28596);
    assert.equal(hex(iso88596.getBytes("مرحبا")), "e5 d1 cd c8 c7");
    assert.equal(hex(asmo.getBytes("مرحبا")), "e5 d1 cd c8 c7");

    // ISO-8859-8-I 与 ISO-8859-8 映射相同，但为独立实例且保留自己的代码页/名称
    const logicalHebrew = Encoding.getEncoding(38598);
    assert.notEqual(logicalHebrew, Encoding.getEncoding("iso-8859-8"));
    assert.equal(logicalHebrew.codePage, 38598);
    assert.equal(logicalHebrew.webName, "iso-8859-8-i");
    assert.equal(logicalHebrew.getString(Encoding.getEncoding("iso-8859-8").getBytes("שלום")), "שלום");

    // 单字节参考向量（与 Python 标准库对照）
    assert.equal(hex(Encoding.getEncoding(1251).getBytes("Привет")), "cf f0 e8 e2 e5 f2");
    assert.equal(hex(Encoding.getEncoding("koi8-r").getBytes("Привет")), "f0 d2 c9 d7 c5 d4");
    assert.equal(hex(Encoding.getEncoding("iso-8859-2").getBytes("Žluťoučký")), "ae 6c 75 bb 6f 75 e8 6b fd");

    // T.61 / ISO-6937 / Europa 3 不再退化为 Latin-1：明确不支持
    for (const cp of [20261, 20269, 29001]) {
        const unsupported = Encoding.getEncoding(cp);
        assert.ok(unsupported instanceof UnsupportedEncoding, String(cp));
        assert.equal(unsupported.isSupported, false, String(cp));
        assert.equal(unsupported.codePage, cp, String(cp));
        assert.throws(() => unsupported.getBytes("abc"), UnsupportedEncodingError, String(cp));
        assert.throws(() => unsupported.getString(new Uint8Array([0x41])), /NotSupportedError|未被支持/, String(cp));
    }

    assert.equal(Encoding.getEncoding(10004).webName, "x-mac-arabic");
    assert.equal(Encoding.getEncoding(10005).webName, "x-mac-hebrew");
    assert.equal(Encoding.getEncoding(10017).webName, "x-mac-ukrainian");
    assert.equal(Encoding.getEncoding(10021).webName, "x-mac-thai");

    // 原 154 个官方代码页中语义不同的代码页现在拥有独立的实例、代码页与 webName
    assert.equal(Encoding.getEncoding(20932).webName, "euc-jp-0212");
    assert.equal(Encoding.getEncoding(51949).webName, "euc-kr-strict");
    assert.equal(Encoding.getEncoding(51936).webName, "euc-cn");
    assert.equal(Encoding.getEncoding(50221).webName, "csISO2022JP");
    assert.equal(Encoding.getEncoding(50222).webName, "iso-2022-jp-so-si");
    assert.equal(Encoding.getEncoding(51949).codePage, 51949);
    assert.equal(Encoding.getEncoding(51936).codePage, 51936);
    assert.equal(Encoding.getEncoding(20932).codePage, 20932);

    for (const [webName, enc] of Object.entries(SINGLE_BYTE_INSTANCES)) {
        const all = new Uint8Array(256);
        for (let i = 0; i < 256; i++) all[i] = i;
        const decoded = enc.getString(all);
        assert.equal(decoded.length, 256, webName);
        assert.equal(enc.getCharCount(all), 256, webName);
        for (let i = 0; i < 256; i++) {
            const ch = decoded[i];
            if (ch === "\uFFFD") continue;
            const encoded = enc.getBytes(ch);
            assert.equal(enc.getString(encoded)[0] === ch || enc.getString(encoded) === ch, true, `${webName} byte ${i}`);
        }
        assert.equal(enc.getString(all.subarray(1, 3)), decoded.slice(1, 3), webName);
        assert.equal(enc.getString(all, 0x20, 4), decoded.slice(0x20, 0x24), webName);
        assert.equal(enc.getByteCount("Hi"), 2, webName);
    }
});

test("全部 154 个 .NET 官方代码页标识符与扩展代码页均可解析且元数据一致", () => {
    const officialCodePages = [
        37, 437, 500, 708, 720, 737, 775, 850, 852, 855, 857, 858, 860, 861, 862, 863, 864, 865, 866, 869, 870, 874, 875,
        932, 936, 949, 950, 1026, 1047, 1140, 1141, 1142, 1143, 1144, 1145, 1146, 1147, 1148, 1149,
        1200, 1201, 1250, 1251, 1252, 1253, 1254, 1255, 1256, 1257, 1258, 1361,
        10000, 10001, 10002, 10003, 10004, 10005, 10006, 10007, 10008, 10010, 10017, 10021, 10029, 10079, 10081, 10082,
        12000, 12001, 20000, 20001, 20002, 20003, 20004, 20005, 20105, 20106, 20107, 20108, 20127, 20261, 20269,
        20273, 20277, 20278, 20280, 20284, 20285, 20290, 20297, 20418, 20420, 20423, 20424, 20833, 20838, 20866, 20871,
        20880, 20905, 20924, 20932, 20936, 20949, 21025, 21866, 28591, 28592, 28593, 28594, 28595, 28596, 28597,
        28598, 28599, 28600, 28601, 28603, 28604, 28605, 28606, 29001, 38598, 50220, 50221, 50222, 50225, 50227, 50229, 50930, 50931, 50933,
        50935, 50936, 50937, 50939, 51932, 51936, 51949, 51950, 52936, 54936, 57002, 57003, 57004, 57005, 57006,
        57007, 57008, 57009, 57010, 57011, 65000, 65001
    ];
    assert.equal(officialCodePages.length, 154);
    assert.equal(new Set(officialCodePages).size, 154);
    for (const codePage of officialCodePages) {
        assert.ok(Encoding.getEncoding(codePage), `code page ${codePage}`);
    }

    const extensionCodePages = [951, 952, 953];
    const registered = [];
    const all = Encoding.getEncodings();
    for (let i = 0; i < all.length; i++) registered.push(all[i]);
    const registeredCodePages = registered.map((info) => info.codePage);
    assert.equal(registered.length, 157);
    assert.equal(new Set(registeredCodePages).size, 157);
    for (const codePage of extensionCodePages) {
        assert.ok(registeredCodePages.includes(codePage), `extension code page ${codePage}`);
        assert.ok(Encoding.getEncoding(codePage), `extension code page ${codePage}`);
    }

    const unsupportedCodePages = registered
        .filter((info) => !info.getEncoding().isSupported)
        .map((info) => info.codePage)
        .sort((a, b) => a - b);
    assert.deepEqual(unsupportedCodePages, [20000, 20001, 20003, 20004, 20005, 20261, 20269, 20833, 29001, 50229, 50936]);
    assert.equal(registered.filter((info) => info.getEncoding().isSupported).length, 146);

    // 每个登记项拥有独立实例且 codePage/webName 与登记一致；按 webName（不区分大小写）可查到自身
    assert.equal(new Set(registered.map((info) => info.getEncoding())).size, 157);
    for (const info of registered) {
        const encoding = info.getEncoding();
        assert.equal(encoding.codePage, info.codePage, `codePage ${info.codePage}`);
        assert.equal(encoding.webName, info.name, `webName ${info.codePage}`);
        assert.equal(Encoding.getEncoding(info.codePage), encoding, `getEncoding(${info.codePage})`);
        const byName = Encoding.getEncoding(encoding.webName);
        assert.equal(byName.codePage, info.codePage, `getEncoding(${JSON.stringify(encoding.webName)})`);
    }

    // 大小写混合的别名也能解析（原 x_Chinese-Eten / x-Chinese_CNS 回归）
    assert.equal(Encoding.getEncoding("x_Chinese-Eten").codePage, 20002);
    assert.equal(Encoding.getEncoding("x_chinese-eten").codePage, 20002);
    assert.equal(Encoding.getEncoding("X_CHINESE-ETEN").codePage, 20002);
    assert.equal(Encoding.getEncoding("x-Chinese_CNS").codePage, 20000);
    assert.equal(Encoding.getEncoding("x-chinese-cns").codePage, 20000);
    assert.equal(Encoding.getEncoding("x-ebcdic-koreanextended").codePage, 20833);
    assert.equal(Encoding.getEncoding("x-ebcdic-japanese-us").codePage, 50931);
});

test("EncodingInfo.names 不暴露内部可变数组", () => {
    const encodings = Encoding.getEncodings();
    const info = encodings[0];
    const before = info.names.slice();
    const leaked = info.names;
    leaked.push("mutated-alias");
    assert.deepEqual(info.names, before);
    assert.equal(info.names.includes("mutated-alias"), false);
    assert.throws(() => Encoding.getEncoding("mutated-alias"), /未找到编码/);
    // 修改每次返回的数组不影响后续读取
    const second = info.names;
    second.splice(0, second.length);
    assert.deepEqual(info.names, before);

    const inputNames = ["x-mut-test", "x-mut-alias"];
    const custom = new ASCIIEncoding();
    const customInfo = new EncodingInfo(65401, "Mutation Test", "x-mut-test", inputNames, custom);
    inputNames.push("x-mut-late");
    assert.deepEqual(customInfo.names, ["x-mut-test", "x-mut-alias"]);
});

test("Mac CJK、Johab、EUC-TW、ISO-2022-CN 与 EBCDIC DBCS", () => {
    const cases = [
        [10001, "日本語", "93 fa 96 7b 8c ea"],
        [10002, "繁體中文", "c1 63 c5 e9 a4 a4 a4 e5"],
        [10008, "中文", "d6 d0 ce c4"],
        [10003, "한국어", "c7 d1 b1 b9 be ee"],
        [1361, "한국어", "d0 65 8a 82 b4 e1"],
        [20002, "中文", "a4 a4 a4 e5"],
        [51950, "繁體中文", "f4 ed fc d5 c4 e3 c5 c6"],
        [50930, "日本語", "0e 45 62 45 66 48 e7 0f"],
        [50933, "한국어", "0e d0 65 8a 82 b4 e1 0f"],
        [50935, "中文", "0e 5b cf 57 c3 0f"],
        [50939, "日本語", "0e 45 62 45 66 48 e7 0f"]
    ];
    for (const [codePage, text, expected] of cases) {
        const enc = Encoding.getEncoding(codePage);
        assert.ok(enc, `code page ${codePage}`);
        assert.equal(hex(enc.getBytes(text)), expected, String(codePage));
        assert.equal(enc.getString(enc.getBytes(text)), text, String(codePage));
    }

    const eucTW = Encoding.getEncoding(51950);
    assert.equal(eucTW.getString(new Uint8Array([0x8E, 0xAF, 0xA1, 0xA1])), "𠀂");
    assert.equal(hex(eucTW.getBytes("𠀂")), "8e af a1 a1");
    // 20000 x-Chinese_CNS 缺权威映射，不再复用 EUC-TW 实例
    assert.notEqual(Encoding.getEncoding(20000), eucTW);
    assert.ok(Encoding.getEncoding(20000) instanceof UnsupportedEncoding);
    assert.throws(() => Encoding.getEncoding(20000).getBytes("中文"), UnsupportedEncodingError);

    const cn = Encoding.getEncoding(50227);
    assert.equal(hex(cn.getBytes("中文")), "1b 24 29 41 0e 56 50 4e 44 0f");
    for (const text of ["中文", "繁體中文", "測試", "ABC", "Hello 中文 繁體中文"]) {
        assert.equal(cn.getString(cn.getBytes(text)), text);
    }
    // 50229 缺权威映射，明确不支持
    assert.ok(Encoding.getEncoding(50229) instanceof UnsupportedEncoding);
    assert.throws(() => Encoding.getEncoding(50229).getString(new Uint8Array([0x41])), UnsupportedEncodingError);

    // EBCDIC DBCS：930/931/933/935/937/939 由 ICU 表独立实现；20833/50936 缺权威映射，明确不支持
    for (const cp of [50930, 50931, 50933, 50935, 50937, 50939]) {
        const enc = Encoding.getEncoding(cp);
        assert.equal(enc.codePage, cp);
        assert.equal(enc.isSupported, true);
    }
    assert.equal(Encoding.getEncoding(50937).getString(Encoding.getEncoding(50937).getBytes("繁體中文")), "繁體中文");
    assert.equal(Encoding.getEncoding(50931).getString(Encoding.getEncoding(50931).getBytes("日本語")), "日本語");
    assert.equal(hex(Encoding.getEncoding(50931).getBytes("日本語")), "0e 45 62 45 66 48 e7 0f");
    for (const cp of [20833, 50936]) {
        assert.ok(Encoding.getEncoding(cp) instanceof UnsupportedEncoding, String(cp));
        assert.throws(() => Encoding.getEncoding(cp).getBytes("中文"), UnsupportedEncodingError, String(cp));
    }

    // Big5-Eten 是独立实例；20001/20003/20004/20005 不再伪别名到 Eten
    assert.ok(Encoding.getEncoding(20002) instanceof Big5EtenEncoding);
    for (const cp of [20001, 20003, 20004, 20005]) {
        const enc = Encoding.getEncoding(cp);
        assert.ok(enc instanceof UnsupportedEncoding, String(cp));
        assert.notEqual(enc, Encoding.getEncoding(20002));
        assert.throws(() => enc.getBytes("中文"), UnsupportedEncodingError, String(cp));
    }
});

test("ISCII 全部脚本与 IA5 国家变体", () => {
    const words = {
        57002: "नमस्ते",
        57003: "নমস্কার",
        57004: "தமிழ்",
        57005: "తెలుగు",
        57006: "নমস্কার",
        57007: "ଓଡ଼ିଆ",
        57008: "ಕನ್ನಡ",
        57009: "മലയാളം",
        57010: "ગુજરાતી",
        57011: "ਨਮਸਤੇ"
    };
    for (const [codePage, word] of Object.entries(words)) {
        const enc = Encoding.getEncoding(Number(codePage));
        assert.ok(enc instanceof SingleByteEncoding, codePage);
        assert.equal(enc.getString(enc.getBytes(word)), word, codePage);
        assert.equal(enc.getString(enc.getBytes("ABC")), "ABC", codePage);
    }
    assert.equal(hex(Encoding.getEncoding(20106).getBytes("ÄÖÜäöüß")), "5b 5c 5d 7b 7c 7d 7e");
    assert.equal(Encoding.getEncoding(20105).getString(new Uint8Array([0x41, 0x42, 0x43])), "ABC");
    assert.equal(Encoding.getEncoding(20107).webName, "x-ia5-swedish");
    assert.equal(Encoding.getEncoding(20108).webName, "x-ia5-norwegian");
});

test("编码识别：BOM、UTF、CJK、单字节与 EBCDIC", () => {
    const encoder = new TextEncoder();
    const expect = (label, bytes, webName, codePage) => {
        const result = detectEncoding(bytes);
        assert.ok(result, label);
        assert.equal(result.webName, webName, label);
        if (codePage !== undefined) assert.equal(result.codePage, codePage, label);
        assert.ok(result.confidence > 0 && result.confidence <= 1, label);
        assert.ok(result.encoding.getString(bytes).length > 0, label);
        return result;
    };

    expect("utf8", encoder.encode("你好世界 Hello 😊"), "utf-8", 65001);
    expect("ascii", encoder.encode("Hello, world!"), "utf-8");
    expect("utf8-bom", new Uint8Array([0xEF, 0xBB, 0xBF, 0xE4, 0xB8, 0xAD]), "utf-8", 65001);
    expect("utf16le-bom", new Uint8Array([0xFF, 0xFE, 0x6C, 0x00, 0x6C, 0x00]), "utf-16", 1200);
    expect("utf16be-bom", new Uint8Array([0xFE, 0xFF, 0x00, 0x6C, 0x00, 0x6C]), "utf-16BE", 1201);
    expect("utf16le", new Uint8Array([0x48, 0x00, 0x65, 0x00, 0x6C, 0x00, 0x6C, 0x00, 0x6F, 0x00]), "utf-16", 1200);
    expect("utf16be", new Uint8Array([0x00, 0x48, 0x00, 0x65, 0x00, 0x6C, 0x00, 0x6C, 0x00, 0x6F]), "utf-16BE", 1201);
    expect("utf32le", new Uint8Array([0x48, 0x00, 0x00, 0x00, 0x69, 0x00, 0x00, 0x00]), "utf-32", 12000);
    expect("utf32be", new Uint8Array([0x00, 0x00, 0x00, 0x48, 0x00, 0x00, 0x00, 0x69]), "utf-32BE", 12001);
    expect("utf32le-bom", new Uint8Array([0xFF, 0xFE, 0x00, 0x00, 0x48, 0x00, 0x00, 0x00]), "utf-32", 12000);

    const byEncoding = (codePage, text) => Encoding.getEncoding(codePage).getBytes(text);

    // GBK 与 GB18030 对常规中文字节完全相同，按更宽的超集优先返回
    const gbkBytes = byEncoding(936, "你好世界，中文测试");
    const gbkResult = expect("gbk", gbkBytes, "gb18030", 54936);
    assert.equal(gbkResult.encoding.getString(gbkBytes), "你好世界，中文测试");
    const gbkCandidates = detectEncodings(gbkBytes, { limit: 5 });
    assert.ok(gbkCandidates.some((r) => r.webName === "gbk" && r.codePage === 936));
    assert.ok(gbkCandidates.some((r) => r.webName === "gb2312" && r.codePage === 20936));

    const gb18030Text = "你好世界，中文测试😊";
    expect("gb18030", byEncoding(54936, gb18030Text), "gb18030", 54936);
    expect("big5", byEncoding(950, "繁體中文測試，你好世界"), "big5", 950);
    expect("shift_jis", byEncoding(932, "日本語テスト、こんにちは世界"), "shift_jis", 932);
    expect("euc-jp", byEncoding(51932, "日本語テスト、こんにちは世界"), "euc-jp", 51932);
    expect("iso-2022-jp", byEncoding(50220, "日本語テスト、こんにちは世界"), "iso-2022-jp", 50220);
    expect("euc-kr", byEncoding(949, "한국어 테스트, 안녕하세요 세계"), "euc-kr", 949);
    expect("johab", byEncoding(1361, "한국어 테스트"), "johab", 1361);
    expect("hz", byEncoding(52936, "中文测试，你好世界"), "hz-gb-2312", 52936);
    expect("iso-2022-kr", byEncoding(50225, "한국어 테스트"), "iso-2022-kr", 50225);
    expect("iso-2022-cn", byEncoding(50227, "中文测试，繁體中文"), "x-cp50227", 50227);
    expect("euc-tw", byEncoding(51950, "繁體中文測試"), "euc-tw", 51950);
    expect("utf7", byEncoding(65000, "Hello 你好世界"), "utf-7", 65000);
    expect("windows-1252", byEncoding(1252, "Café € naïve résumé"), "windows-1252", 1252);
    expect("koi8-r", byEncoding(20866, "Привет мир"), "koi8-r", 20866);
    expect("windows-1251", byEncoding(1251, "Привет мир"), "windows-1251", 1251);
    expect("ibm037", byEncoding(37, "HELLO WORLD"), "ibm037", 37);
    expect("ebcdic930", byEncoding(50930, "日本語テスト ABC"), "x-ebcdic-japanese", 50930);
    expect("ebcdic933", byEncoding(50933, "한국어 테스트 ABC"), "x-ebcdic-korean", 50933);
    expect("ebcdic935", byEncoding(50935, "中文测试 ABC"), "x-ebcdic-chinese-simplified", 50935);

    const detector = new EncodingDetector(gbkBytes);
    assert.equal(detector.best.webName, "gb18030");
    assert.ok(detector.candidates.length >= 3);
    assert.ok(detector.candidates.every((r, i, arr) => i === 0 || arr[i - 1].confidence >= r.confidence));

    // 字节不被修改，非法 UTF-8 也能识别到旧式编码
    const invalidUtf8 = new Uint8Array([0xC4, 0xE3, 0xBA, 0xC3]);
    const snapshot = Array.from(invalidUtf8);
    const result = detectEncoding(invalidUtf8);
    assert.deepEqual(Array.from(invalidUtf8), snapshot);
    assert.equal(result.encoding.getString(invalidUtf8), "你好");
});


test("编码识别回归：ESC/NUL UTF-8、C++-style、UTF-7 收紧与最低置信度", () => {
    const encoder = new TextEncoder();
    // 审计复现：C++-style 不能因 "+...-" 被误判为 windows-1252
    let r = detectEncoding(encoder.encode("C++-style"));
    assert.equal(r.webName, "utf-8");
    assert.equal(r.codePage, 65001);
    // 含 ESC 的合法 UTF-8（ANSI 转义/控制字节）不能被判为 ibm037
    r = detectEncoding(encoder.encode("\x1b你好，世界"));
    assert.equal(r.webName, "utf-8");
    assert.equal(r.codePage, 65001);
    // 含 NUL 的合法 UTF-8 不能被判为 ibm037
    r = detectEncoding(encoder.encode("\u0000你好\u0000世界"));
    assert.equal(r.webName, "utf-8");
    assert.equal(r.codePage, 65001);
    // 真正的 ISO-2022-JP / HZ 仍能识别
    const iso2022jp = new ISO2022JPEncoding().getBytes("日本語テスト");
    assert.equal(detectEncoding(iso2022jp).webName, "iso-2022-jp");
    const hz = new HZGB2312Encoding().getBytes("中文测试");
    assert.equal(detectEncoding(hz).webName, "hz-gb-2312");
    // UTF-7 签名收紧：普通含加号文本仍走 UTF-8/ASCII；真正 UTF-7 仍可识别
    assert.equal(detectEncoding(encoder.encode("a+b-c is not utf-7")).webName, "utf-8");
    const utf7Bytes = new UTF7Encoding().getBytes("Hi 日本語 😊");
    assert.equal(detectEncoding(utf7Bytes).webName, "utf-7");
    // minConfidence 过滤
    assert.deepEqual(detectEncodings(encoder.encode("Hello"), { minConfidence: 0.99 }), []);
    assert.ok(detectEncodings(encoder.encode("Hello"), { minConfidence: 0.7 }).length >= 1);
});

test("编码注册后编码识别器候选缓存失效", () => {
    const bytes = new Uint8Array([0x41, 0x80, 0x42]);
    const before = detectEncodings(bytes, { limit: 500 }).map((x) => x.webName);
    assert.equal(before.includes("x-test-65400"), false);

    const table = Array.from({ length: 256 }, (_, b) => b < 0x80 ? String.fromCharCode(b) : "\uFFFD").join("");
    const custom = new SingleByteEncoding({
        codePage: 65400,
        webName: "x-test-65400",
        displayName: "Test Single Byte 65400",
        names: ["x-test-65400", "test-65400"],
        table
    });
    custom.getBytes("hello"); // 触发实例内部编码表初始化
    Encoding.registerEncoding(new EncodingInfo(
        65400,
        "Test Single Byte 65400",
        "x-test-65400",
        ["x-test-65400", "test-65400"],
        custom
    ));
    assert.equal(Encoding.getEncoding(65400), custom);
    assert.equal(Encoding.getEncoding("x-test-65400"), custom);
    const after = detectEncodings(bytes, { limit: 500 }).map((x) => x.webName);
    assert.equal(after.includes("x-test-65400"), true);
    assert.ok(detectEncodings(bytes, { limit: 500 }).some((x) => x.codePage === 65400));
});

test("固定参考向量：Big5 / Shift_JIS / EUC-KR / EUC-JP / ISO-2022-JP 家族（Python 标准库对照）", () => {
    const big5 = Encoding.getEncoding(950);
    const hkscs = Encoding.getEncoding(951);
    const classic = Encoding.getEncoding(952);
    // Big5 classic
    assert.equal(hex(classic.getBytes("繁體中文")), "c1 63 c5 e9 a4 a4 a4 e5");
    assert.equal(hex(classic.getBytes("十")), "a4 51");
    assert.equal(hex(classic.getBytes("€")), "3f");
    assert.equal(hex(classic.getBytes("䏰")), "3f");
    // CP950 主映射
    assert.equal(hex(big5.getBytes("繁體中文")), "c1 63 c5 e9 a4 a4 a4 e5");
    assert.equal(hex(big5.getBytes("€")), "a3 e1");
    assert.equal(hex(big5.getBytes("①")), "c7 e9");
    assert.equal(hex(big5.getBytes("ヾ")), "c6 a1");
    assert.equal(big5.getString(new Uint8Array([0xc6, 0xa1])), "ヾ");
    // Big5-HKSCS 独立表
    assert.equal(hex(hkscs.getBytes("䏰")), "87 40");
    assert.equal(hex(hkscs.getBytes("①")), "c6 a1");
    assert.equal(hex(hkscs.getBytes("𠮟")), "8d 40");
    assert.equal(hkscs.getString(new Uint8Array([0xc6, 0xa1])), "①");

    // Shift_JIS strict vs CP932
    const cp932 = Encoding.getEncoding(932);
    const sjis = Encoding.getEncoding(953);
    assert.equal(hex(cp932.getBytes("日本語")), "93 fa 96 7b 8c ea");
    assert.equal(hex(cp932.getBytes("①")), "87 40");
    assert.equal(hex(sjis.getBytes("日本語")), "93 fa 96 7b 8c ea");
    assert.equal(hex(sjis.getBytes("①")), "3f");
    assert.equal(hex(sjis.getBytes("〜")), "81 60");

    // EUC-KR strict vs CP949
    const cp949 = Encoding.getEncoding(949);
    const euckr = Encoding.getEncoding(51949);
    assert.equal(hex(cp949.getBytes("한국어")), "c7 d1 b1 b9 be ee");
    assert.equal(hex(cp949.getBytes("똠")), "8c 63");
    assert.equal(hex(euckr.getBytes("한국어")), "c7 d1 b1 b9 be ee");
    assert.equal(hex(euckr.getBytes("똠")), "3f");
    assert.notEqual(euckr.getString(new Uint8Array([0x8c, 0x63])), "똠");
    assert.equal(euckr.getString(new Uint8Array([0xb0, 0xa1])), "가");
    assert.equal(hex(Encoding.getEncoding(20949).getBytes("한국어")), "c7 d1 b1 b9 be ee");

    // EUC-JP base (51932) vs JIS X 0212 (20932)
    const eucjp = Encoding.getEncoding(51932);
    const eucjp0212 = Encoding.getEncoding(20932);
    assert.equal(hex(eucjp.getBytes("日本語")), "c6 fc cb dc b8 ec");
    assert.equal(hex(eucjp.getBytes("ｱ")), "8e b1");
    assert.equal(hex(eucjp.getBytes("丂")), "3f");
    assert.equal(hex(eucjp0212.getBytes("丂")), "8f b0 a1");
    assert.equal(eucjp0212.getString(new Uint8Array([0x8f, 0xb0, 0xa1])), "丂");
    assert.equal(eucjp.getString(new Uint8Array([0x8f, 0xb0, 0xa1])), "\uFFFD");
    assert.equal(hex(Encoding.getEncoding(51936).getBytes("中文")), "d6 d0 ce c4");

    // ISO-2022-JP 50220/50221/50222
    const jp50220 = Encoding.getEncoding(50220);
    const jp50221 = Encoding.getEncoding(50221);
    const jp50222 = Encoding.getEncoding(50222);
    assert.equal(hex(jp50220.getBytes("日本語")), "1b 24 42 46 7c 4b 5c 38 6c 1b 28 42");
    assert.equal(hex(jp50220.getBytes("¥‾")), "1b 28 4a 5c 7e 1b 28 42");
    assert.equal(hex(jp50220.getBytes("ｱｲｳ")), "3f 3f 3f");
    assert.equal(hex(jp50221.getBytes("ｱｲｳ")), "1b 28 49 31 32 33 1b 28 42");
    assert.equal(jp50221.getString(new Uint8Array([0x1b, 0x28, 0x49, 0x31, 0x32, 0x33, 0x1b, 0x28, 0x42])), "ｱｲｳ");
    assert.notEqual(jp50220.getString(new Uint8Array([0x1b, 0x28, 0x49, 0x31, 0x32, 0x33, 0x1b, 0x28, 0x42])), "ｱｲｳ");
    assert.equal(hex(jp50222.getBytes("日本語ｱｲｳ")), "1b 24 42 46 7c 4b 5c 38 6c 1b 28 42 0e 31 32 33 0f");
    assert.equal(jp50222.getString(new Uint8Array([0x0e, 0x31, 0x32, 0x33, 0x0f])), "ｱｲｳ");
    assert.equal(jp50222.getString(new Uint8Array([0x1b, 0x28, 0x49, 0x31, 0x32, 0x33, 0x1b, 0x28, 0x42])), "ｱｲｳ");

    // Big5-Eten / EUC-TW / ISO-2022-CN 固定字节
    assert.equal(hex(Encoding.getEncoding(20002).getBytes("中文")), "a4 a4 a4 e5");
    assert.equal(hex(Encoding.getEncoding(51950).getBytes("繁體中文")), "f4 ed fc d5 c4 e3 c5 c6");
    assert.equal(hex(Encoding.getEncoding(50227).getBytes("中文")), "1b 24 29 41 0e 56 50 4e 44 0f");
});

test("多码点映射最长匹配（CP950 / Big5-HKSCS / Mac 系列）", () => {
    const cp950 = Encoding.getEncoding(950);
    for (const [text, expected] of [["Ê̄", "88 62"], ["Ê̌", "88 64"], ["ê̄", "88 a3"], ["ê̌", "88 a5"]]) {
        const bytes = cp950.getBytes(text);
        assert.equal(hex(bytes), expected, text);
        assert.equal(cp950.getString(bytes), text, text);
    }
    assert.equal(cp950.getString(new Uint8Array([0x88, 0x62])), "Ê̄");

    const hkscs = Encoding.getEncoding(951);
    assert.equal(hkscs.getString(hkscs.getBytes("Ê̄")), "Ê̄");
    assert.equal(hkscs.getString(hkscs.getBytes("䏰")), "䏰");

    // MacKorean 多码点槽位 0：U+300C U+F87F -> A1 41
    const macKorean = Encoding.getEncoding(10003);
    const multi = "\u300c\uf87f";
    assert.equal(hex(macKorean.getBytes(multi)), "a1 41");
    assert.equal(macKorean.getString(new Uint8Array([0xa1, 0x41])), multi);

    // MacChineseSimplified 多码点槽位 526 -> A6 D9
    const macSimp = Encoding.getEncoding(10008);
    const simpMulti = "\uff0c\uf87e";
    assert.equal(hex(macSimp.getBytes(simpMulti)), "a6 d9");
    assert.equal(macSimp.getString(new Uint8Array([0xa6, 0xd9])), simpMulti);

    // 混合文本中的最长匹配不吞掉后续普通字符
    assert.equal(cp950.getString(cp950.getBytes("AÊ̄B䏰C")), "AÊ̄B䏰C");
});
