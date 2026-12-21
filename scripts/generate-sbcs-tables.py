#!/usr/bin/env python3
"""Generate single-byte code page mapping tables from Python's standard codecs."""
import codecs
import ctypes
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"

entries = []

def add(codec, code_page, web_name, display, names):
    try:
        codecs.lookup(codec)
    except LookupError:
        return
    chars = []
    for b in range(256):
        try:
            s = bytes([b]).decode(codec)
            if len(s) != 1:
                raise ValueError
            chars.append(s)
        except Exception:
            chars.append("\uFFFD")
    entries.append({
        "codePage": code_page,
        "webName": web_name,
        "displayName": display,
        "names": names,
        "table": "".join(chars),
    })


def add_iconv(iconv_name, code_page, web_name, display, names):
    """Fallback for code pages not provided by Python's standard codec set."""
    if shutil.which("iconv") is None:
        return
    chars = []
    for b in range(256):
        result = subprocess.run(
            ["iconv", "-f", iconv_name, "-t", "UTF-8"],
            input=bytes([b]),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        if result.returncode != 0:
            chars.append("\uFFFD")
            continue
        try:
            s = result.stdout.decode("utf-8")
            chars.append(s if len(s) == 1 else "\uFFFD")
        except UnicodeDecodeError:
            chars.append("\uFFFD")
    entries.append({
        "codePage": code_page,
        "webName": web_name,
        "displayName": display,
        "names": names,
        "table": "".join(chars),
    })


_icu = None


def _load_icu():
    global _icu
    if _icu is not None:
        return _icu
    try:
        lib = ctypes.CDLL("/usr/lib/libicucore.A.dylib")
        lib.ucnv_open.argtypes = [ctypes.c_char_p, ctypes.POINTER(ctypes.c_int32)]
        lib.ucnv_open.restype = ctypes.c_void_p
        lib.ucnv_toUChars.argtypes = [
            ctypes.c_void_p, ctypes.POINTER(ctypes.c_uint16), ctypes.c_int32,
            ctypes.c_char_p, ctypes.c_int32, ctypes.POINTER(ctypes.c_int32),
        ]
        lib.ucnv_toUChars.restype = ctypes.c_int32
        lib.ucnv_reset.argtypes = [ctypes.c_void_p]
        lib.ucnv_close.argtypes = [ctypes.c_void_p]
        _icu = lib
    except Exception:
        _icu = False
    return _icu


def add_icu(icu_name, code_page, web_name, display, names):
    """Fallback using the platform's ICU converter data at generation time."""
    lib = _load_icu()
    if not lib:
        return
    status = ctypes.c_int32(0)
    conv = lib.ucnv_open(icu_name.encode(), ctypes.byref(status))
    if not conv or status.value != 0:
        return
    chars = []
    for b in range(256):
        lib.ucnv_reset(conv)
        status = ctypes.c_int32(0)
        dest = (ctypes.c_uint16 * 8)()
        length = lib.ucnv_toUChars(conv, dest, 8, bytes([b]), 1, ctypes.byref(status))
        if status.value > 0 or length != 1:
            chars.append("\uFFFD")
        else:
            chars.append(chr(dest[0]))
    lib.ucnv_close(conv)
    entries.append({
        "codePage": code_page,
        "webName": web_name,
        "displayName": display,
        "names": names,
        "table": "".join(chars),
    })

# Windows ANSI code pages
win_displays = {
    1250: "Central European (Windows)",
    1251: "Cyrillic (Windows)",
    1252: "Western European (Windows)",
    1253: "Greek (Windows)",
    1254: "Turkish (Windows)",
    1255: "Hebrew (Windows)",
    1256: "Arabic (Windows)",
    1257: "Baltic (Windows)",
    1258: "Vietnamese (Windows)",
    874: "Thai (Windows)",
}
for cp, display in win_displays.items():
    codec = "cp874" if cp == 874 else f"cp{cp}"
    names = [f"windows-{cp}", f"cp{cp}", f"x-cp{cp}", f"ms{cp}"]
    if cp == 874:
        names += ["tis-620", "iso-8859-11", "windows-874"]
    add(codec, cp, f"windows-{cp}", display, names)

# DOS OEM code pages
dos = [
    (437, "ibm437", "OEM United States", ["ibm437", "cp437", "437", "oem437", "cspc8codepage437"]),
    (737, "ibm737", "OEM Greek", ["ibm737", "cp737", "737"]),
    (775, "ibm775", "OEM Baltic", ["ibm775", "cp775", "775"]),
    (850, "ibm850", "Western European (DOS)", ["ibm850", "cp850", "850", "oem850"]),
    (852, "ibm852", "Central European (DOS)", ["ibm852", "cp852", "852"]),
    (855, "ibm855", "OEM Cyrillic", ["ibm855", "cp855", "855"]),
    (857, "ibm857", "Turkish (DOS)", ["ibm857", "cp857", "857"]),
    (858, "ibm00858", "Western European (DOS) with Euro", ["ibm00858", "cp858", "858"]),
    (860, "ibm860", "Portuguese (DOS)", ["ibm860", "cp860", "860"]),
    (861, "ibm861", "Icelandic (DOS)", ["ibm861", "cp861", "861"]),
    (862, "dos-862", "Hebrew (DOS)", ["dos-862", "ibm862", "cp862", "862"]),
    (863, "ibm863", "French Canadian (DOS)", ["ibm863", "cp863", "863"]),
    (864, "ibm864", "Arabic (DOS)", ["ibm864", "cp864", "864"]),
    (865, "ibm865", "Nordic (DOS)", ["ibm865", "cp865", "865"]),
    (866, "ibm866", "Cyrillic (DOS)", ["ibm866", "cp866", "866"]),
    (869, "ibm869", "Modern Greek (DOS)", ["ibm869", "cp869", "869"]),
    (720, "dos-720", "Arabic (DOS)", ["dos-720", "cp720", "720"]),
]
for cp, web, display, names in dos:
    add(f"cp{cp}", cp, web, display, names)

# ISO-8859 series
iso_map = {
    1: 28591, 2: 28592, 3: 28593, 4: 28594, 5: 28595, 6: 28596, 7: 28597,
    8: 28598, 9: 28599, 10: 28600, 13: 28603, 14: 28604, 15: 28605, 16: 28606,
}
for part, cp in iso_map.items():
    names = [f"iso-8859-{part}", f"iso8859-{part}", f"iso_8859-{part}", f"iso8859_{part}", f"l{part}"]
    if part == 1:
        names += ["latin1", "latin-1", "iso-ir-100", "cp819"]
    add(f"iso8859_{part}", cp, f"iso-8859-{part}", f"ISO-8859-{part}", names)

# KOI8
add("koi8_r", 20866, "koi8-r", "Cyrillic (KOI8-R)", ["koi8-r", "koi8r", "cskoi8r", "koi8"])
add("koi8_u", 21866, "koi8-u", "Cyrillic (KOI8-U)", ["koi8-u", "koi8u", "koi8-ru"])

# Macintosh code pages
macs = [
    ("mac_roman", 10000, "macintosh", "Western European (Mac)", ["macintosh", "mac", "macroman", "x-mac-roman"]),
    ("mac_cyrillic", 10007, "x-mac-cyrillic", "Cyrillic (Mac)", ["x-mac-cyrillic", "mac-cyrillic", "maccyrillic"]),
    ("mac_greek", 10006, "x-mac-greek", "Greek (Mac)", ["x-mac-greek", "mac-greek", "macgreek"]),
    ("mac_turkish", 10081, "x-mac-turkish", "Turkish (Mac)", ["x-mac-turkish", "mac-turkish", "macturkish"]),
    ("mac_latin2", 10029, "x-mac-ce", "Central European (Mac)", ["x-mac-ce", "mac-latin2", "maclatin2"]),
    ("mac_croatian", 10082, "x-mac-croatian", "Croatian (Mac)", ["x-mac-croatian", "mac-croatian"]),
    ("mac_iceland", 10079, "x-mac-icelandic", "Icelandic (Mac)", ["x-mac-icelandic", "mac-icelandic"]),
    ("mac_romanian", 10010, "x-mac-romanian", "Romanian (Mac)", ["x-mac-romanian", "mac-romanian"]),
    ("mac_arabic", 10004, "x-mac-arabic", "Arabic (Mac)", ["x-mac-arabic", "mac-arabic"]),
]
for codec, cp, web, display, names in macs:
    add(codec, cp, web, display, names)

# EBCDIC code pages available from Python standard library
ebcdic_python = [
    ("cp037", 37, "ibm037", "IBM EBCDIC (US-Canada)", ["ibm037", "cp037", "037", "ebcdic-cp-us"]),
    ("cp500", 500, "ibm500", "IBM EBCDIC (International)", ["ibm500", "cp500", "500", "ebcdic-cp-be", "ebcdic-cp-ch"]),
    ("cp273", 20273, "ibm273", "IBM EBCDIC (German)", ["ibm273", "cp273", "20273"]),
    ("cp424", 20424, "ibm424", "IBM EBCDIC (Hebrew)", ["ibm424", "cp424", "20424"]),
    ("cp875", 875, "ibm875", "IBM EBCDIC (Greek Modern)", ["ibm875", "cp875", "875"]),
    ("cp1026", 1026, "ibm1026", "IBM EBCDIC (Turkish Latin-5)", ["ibm1026", "cp1026", "1026"]),
    ("cp1140", 1140, "ibm01140", "IBM EBCDIC (US-Canada-Euro)", ["ibm01140", "cp1140", "1140"]),
]
for codec, cp, web, display, names in ebcdic_python:
    add(codec, cp, web, display, names)

# EBCDIC / Mac / Arabic single-byte code pages available via system iconv at generation time
iconv_entries = [
    ("CP870", 870, "ibm870", "IBM EBCDIC (Multilingual Latin-2)", ["ibm870", "cp870", "870"]),
    ("CP277", 20277, "ibm277", "IBM EBCDIC (Danish-Norwegian)", ["ibm277", "cp277", "20277"]),
    ("CP278", 20278, "ibm278", "IBM EBCDIC (Finnish-Swedish)", ["ibm278", "cp278", "20278"]),
    ("CP280", 20280, "ibm280", "IBM EBCDIC (Italian)", ["ibm280", "cp280", "20280"]),
    ("CP284", 20284, "ibm284", "IBM EBCDIC (Spanish IBM)", ["ibm284", "cp284", "20284"]),
    ("CP285", 20285, "ibm285", "IBM EBCDIC (UK)", ["ibm285", "cp285", "20285"]),
    ("CP290", 20290, "ibm290", "IBM EBCDIC (Japanese Katakana)", ["ibm290", "cp290", "20290"]),
    ("CP297", 20297, "ibm297", "IBM EBCDIC (French)", ["ibm297", "cp297", "20297"]),
    ("CP420", 20420, "ibm420", "IBM EBCDIC (Arabic)", ["ibm420", "cp420", "20420"]),
    ("CP423", 20423, "ibm423", "IBM EBCDIC (Greek)", ["ibm423", "cp423", "20423"]),
    ("CP871", 20871, "ibm871", "IBM EBCDIC (Icelandic)", ["ibm871", "cp871", "20871"]),
    ("CP880", 20880, "ibm880", "IBM EBCDIC (Cyrillic Russian)", ["ibm880", "cp880", "20880"]),
    ("CP905", 20905, "ibm905", "IBM EBCDIC (Turkish)", ["ibm905", "cp905", "20905"]),
    ("CP918", 20418, "ibm918", "IBM EBCDIC (Urdu)", ["ibm918", "cp918", "20418"]),
    ("ASMO-708", 708, "asmo-708", "Arabic (ASMO 708)", ["asmo-708", "708"]),
    ("ISO-8859-11", 28601, "iso-8859-11", "Thai (ISO)", ["iso-8859-11", "iso8859-11", "iso_8859-11"]),
    ("MACHEBREW", 10005, "x-mac-hebrew", "Hebrew (Mac)", ["x-mac-hebrew", "mac-hebrew"]),
    ("MACUKRAINE", 10017, "x-mac-ukrainian", "Ukrainian (Mac)", ["x-mac-ukrainian", "mac-ukrainian"]),
    ("MACTHAI", 10021, "x-mac-thai", "Thai (Mac)", ["x-mac-thai", "mac-thai"]),
]
for iconv_name, cp, web, display, names in iconv_entries:
    add_iconv(iconv_name, cp, web, display, names)

# Remaining .NET EBCDIC/Thai single-byte code pages from ICU data
add_icu("ibm-1047_P100-1995", 1047, "ibm01047", "IBM EBCDIC (Latin 1/Open System)", ["ibm01047", "cp1047", "1047"])
add_icu("ibm-1025_P100-1995", 21025, "cp1025", "IBM EBCDIC (Cyrillic Serbian-Bulgarian)", ["cp1025", "ibm1025", "21025"])
add_icu("ibm-838_P100-1995", 20838, "ibm-thai", "IBM EBCDIC (Thai)", ["ibm-thai", "ibm838", "cp838", "20838"])

# ISCII scripts supported by .NET (single-byte tables)
iscii_entries = [
    ("x-iscii-de", 57002, "ISCII Devanagari"),
    ("x-iscii-be", 57003, "ISCII Bangla"),
    ("x-iscii-ta", 57004, "ISCII Tamil"),
    ("x-iscii-te", 57005, "ISCII Telugu"),
    ("x-iscii-as", 57006, "ISCII Assamese"),
    ("x-iscii-or", 57007, "ISCII Odia"),
    ("x-iscii-ka", 57008, "ISCII Kannada"),
    ("x-iscii-ma", 57009, "ISCII Malayalam"),
    ("x-iscii-gu", 57010, "ISCII Gujarati"),
    ("x-iscii-pa", 57011, "ISCII Punjabi"),
]
for name, cp, display in iscii_entries:
    add_icu(name, cp, name, display, [name, name.replace("x-iscii-", "iscii-"), str(cp)])


def add_ia5(code_page, web_name, display, names, overrides):
    chars = [chr(b) if b < 0x80 else "\ufffd" for b in range(256)]
    for byte, ch in overrides.items():
        chars[byte] = ch
    entries.append({
        "codePage": code_page,
        "webName": web_name,
        "displayName": display,
        "names": names,
        "table": "".join(chars),
    })


add_ia5(20105, "x-ia5", "IA5 (IRV International Alphabet No. 5)", ["x-ia5", "ia5", "20105"], {})
add_ia5(20106, "x-ia5-german", "IA5 German", ["x-ia5-german", "20106"], {
    0x5B: "Ä", 0x5C: "Ö", 0x5D: "Ü", 0x7B: "ä", 0x7C: "ö", 0x7D: "ü", 0x7E: "ß"
})
add_ia5(20107, "x-ia5-swedish", "IA5 Swedish", ["x-ia5-swedish", "20107"], {
    0x5B: "Ä", 0x5C: "Ö", 0x5D: "Å", 0x5E: "Ü", 0x60: "É",
    0x7B: "ä", 0x7C: "ö", 0x7D: "å", 0x7E: "ü"
})
add_ia5(20108, "x-ia5-norwegian", "IA5 Norwegian", ["x-ia5-norwegian", "20108"], {
    0x5B: "Æ", 0x5C: "Ø", 0x5D: "Å", 0x5E: "Ü", 0x60: "É",
    0x7B: "æ", 0x7C: "ø", 0x7D: "å", 0x7E: "ü"
})

# IBM00924 is IBM01047 plus the euro sign at byte 0x9F
_base_1047 = next((entry for entry in entries if entry["webName"] == "ibm01047"), None)
if _base_1047 is not None and len(_base_1047["table"]) == 256:
    entries.append({
        "codePage": 20924,
        "webName": "ibm00924",
        "displayName": "IBM EBCDIC (Latin 1/Open System Euro)",
        "names": ["ibm00924", "cp924", "20924"],
        "table": _base_1047["table"][:0x9F] + "€" + _base_1047["table"][0xA0:],
    })

# IBM01141 - IBM01149 are the euro variants of the corresponding EBCDIC pages:
# byte 0x9F changes from currency sign (U+00A4) to euro sign (U+20AC).
by_web = {entry["webName"]: entry for entry in entries}
euro_variants = [
    ("ibm273", 1141, "ibm01141", "IBM EBCDIC (German-Euro)"),
    ("ibm277", 1142, "ibm01142", "IBM EBCDIC (Danish-Norwegian-Euro)"),
    ("ibm278", 1143, "ibm01143", "IBM EBCDIC (Finnish-Swedish-Euro)"),
    ("ibm280", 1144, "ibm01144", "IBM EBCDIC (Italian-Euro)"),
    ("ibm284", 1145, "ibm01145", "IBM EBCDIC (Spanish-Euro)"),
    ("ibm285", 1146, "ibm01146", "IBM EBCDIC (UK-Euro)"),
    ("ibm297", 1147, "ibm01147", "IBM EBCDIC (French-Euro)"),
    ("ibm500", 1148, "ibm01148", "IBM EBCDIC (International-Euro)"),
    ("ibm871", 1149, "ibm01149", "IBM EBCDIC (Icelandic-Euro)"),
]
for base_web, cp, web, display in euro_variants:
    base = by_web.get(base_web)
    if base is None:
        continue
    table = base["table"]
    if len(table) == 256:
        table = table[:0x9F] + "€" + table[0xA0:]
    entries.append({
        "codePage": cp,
        "webName": web,
        "displayName": display,
        "names": [web, f"cp{cp}", str(cp)],
        "table": table,
    })

# Deduplicate by web name / code page
seen_web = set()
unique = []
for entry in entries:
    if entry["webName"] in seen_web:
        continue
    seen_web.add(entry["webName"])
    unique.append(entry)

def js_string(v):
    return json.dumps(v, ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

lines = [
    "/**",
    " * 由 Python 标准库单字节编解码器生成的代码页映射表。",
    " * 请勿手动修改；通过 scripts/generate-sbcs-tables.py 重新生成。",
    " */",
    "export interface SingleByteDescriptor {",
    "    codePage: number;",
    "    webName: string;",
    "    displayName: string;",
    "    names: string[];",
    "    table: string;",
    "}",
    "",
    "export const SINGLE_BYTE_ENCODINGS: SingleByteDescriptor[] = [",
]
for entry in unique:
    lines.append("    {")
    lines.append(f"        codePage: {entry['codePage']},")
    lines.append(f"        webName: {js_string(entry['webName'])},")
    lines.append(f"        displayName: {js_string(entry['displayName'])},")
    lines.append(f"        names: {json.dumps(entry['names'], ensure_ascii=False)},")
    lines.append(f"        table: {js_string(entry['table'])}")
    lines.append("    },")
lines.append("];")
(out := SRC / "sbcs-tables.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"wrote {out.name}: {len(unique)} encodings, {out.stat().st_size} bytes")
