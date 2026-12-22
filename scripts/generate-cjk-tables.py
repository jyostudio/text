#!/usr/bin/env python3
"""Generate compact CJK legacy encoding mapping tables from Python's standard codecs.

Run from the repository root: python3 scripts/generate-cjk-tables.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"


def js_string(value: str) -> str:
    out = json.dumps(value, ensure_ascii=False)
    return out.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def js_json(value) -> str:
    out = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return out.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def pack_bytes(b: bytes) -> int:
    code = 0
    for byte in b:
        code = (code << 8) | byte
    return code


def make_slots(enc: str, leads, trails):
    slots = [""] * (len(leads) * len(trails))
    seqs = [b""] * (len(leads) * len(trails))
    cols = len(trails)
    for li, lead in enumerate(leads):
        for ti, trail in enumerate(trails):
            raw = bytes([lead, trail])
            try:
                decoded = raw.decode(enc)
            except UnicodeDecodeError:
                continue
            slots[li * cols + ti] = decoded
            seqs[li * cols + ti] = raw
    return slots, seqs


def make_eucjp_tables():
    j0208 = [""] * (94 * 94)
    j0212 = [""] * (94 * 94)
    s0208 = [b""] * (94 * 94)
    s0212 = [b""] * (94 * 94)
    for row in range(94):
        for col in range(94):
            a, b = 0xA1 + row, 0xA1 + col
            raw = bytes([a, b])
            try:
                j0208[row * 94 + col] = raw.decode("euc_jp")
                s0208[row * 94 + col] = raw
            except UnicodeDecodeError:
                pass
            raw3 = bytes([0x8F, a, b])
            try:
                j0212[row * 94 + col] = raw3.decode("euc_jp")
                s0212[row * 94 + col] = raw3
            except UnicodeDecodeError:
                pass
    return j0208, s0208, j0212, s0212


def compress_chunks(slots, rows, cols):
    chunks = []
    extras = []
    for row in range(rows):
        start = row * cols
        end = start + cols
        idx = start
        gap = 0
        parts = []
        while idx < end:
            value = slots[idx]
            if not value:
                gap += 1
                idx += 1
                continue
            if len(value) != 1:
                extras.append([idx, value])
                gap += 1
                idx += 1
                continue
            if gap:
                parts.append(gap)
                gap = 0
            run = []
            while idx < end and len(slots[idx]) == 1:
                run.append(slots[idx])
                idx += 1
            parts.append("".join(run))
        if parts:
            chunks.append([start] + parts)
    return chunks, extras


def encode_overrides_all(slots, seqs, codec_names):
    first = {}
    for idx, value in enumerate(slots):
        if value and seqs[idx] and value not in first:
            first[value] = pack_bytes(seqs[idx])
    overrides = []
    for value, expected in first.items():
        canonical = None
        for codec_name in codec_names:
            try:
                canonical = value.encode(codec_name)
                break
            except UnicodeEncodeError:
                continue
        if canonical is None:
            continue
        packed = pack_bytes(canonical)
        if packed != expected:
            overrides.append([value, packed])
    overrides.sort(key=lambda item: tuple(ord(ch) for ch in item[0]))
    return overrides


def encode_overrides(slots, seqs, codec_name):
    return encode_overrides_all(slots, seqs, [codec_name])


def encode_overrides_with_single(single_slots, single_seqs, slots, seqs, codec_name):
    first = {}
    for idx, value in enumerate(single_slots):
        if len(value) == 1 and value not in first:
            first[value] = single_seqs[idx][0]
    for idx, value in enumerate(slots):
        if len(value) == 1 and value not in first:
            first[value] = pack_bytes(seqs[idx])
    overrides = []
    for value, expected in first.items():
        try:
            canonical = value.encode(codec_name)
        except UnicodeEncodeError:
            continue
        packed = pack_bytes(canonical)
        if packed != expected:
            overrides.append([value, packed])
    overrides.sort(key=lambda item: tuple(ord(ch) for ch in item[0]))
    return overrides


def single_tables(enc):
    single_slots = [""] * 256
    single_seqs = [b""] * 256
    for byte in range(256):
        try:
            decoded = bytes([byte]).decode(enc)
        except UnicodeDecodeError:
            continue
        single_slots[byte] = decoded
        single_seqs[byte] = bytes([byte])
    chunks, extras = compress_chunks(single_slots, 1, 256)
    assert not extras
    return single_slots, single_seqs, chunks


def write_module(filename: str, header: str, lines):
    content = header + "\n" + "\n".join(lines) + "\n"
    (SRC / filename).write_text(content, encoding="utf-8")
    print(f"wrote {filename}: {len(content.encode('utf-8'))} bytes")


def export_chunks(name, chunks):
    return f"export const {name}: (string | number)[][] = {js_json(chunks)};"


def export_overrides(name, overrides):
    return f"export const {name}: [string, number][] = {js_json(overrides)};"


def export_extras(name, extras):
    return f"export const {name}: [number, string][] = {js_json(extras)};"


# GBK / GB18030
gbk_leads = list(range(0x81, 0xFF))
gbk_trails = list(range(0x40, 0x7F)) + list(range(0x80, 0xFF))
gbk_slots, gbk_seqs = make_slots("gbk", gbk_leads, gbk_trails)
gbk_chunks, gbk_extras = compress_chunks(gbk_slots, 126, 190)
assert not gbk_extras
gbk_over = encode_overrides(gbk_slots, gbk_seqs, "gbk")

gb18030_slots, gb18030_seqs = make_slots("gb18030", gbk_leads, gbk_trails)
gb18030_chunks, gb18030_extras = compress_chunks(gb18030_slots, 126, 190)
assert not gb18030_extras
gb18030_over = encode_overrides(gb18030_slots, gb18030_seqs, "gb18030")

# GB18030 four-byte ranges: [pointerStart, codePointStart, length]
four_byte_pairs = []
for cp in range(0x80, 0x110000):
    if 0xD800 <= cp <= 0xDFFF:
        continue
    raw = chr(cp).encode("gb18030")
    if len(raw) == 4:
        ptr = (((raw[0] - 0x81) * 10 + (raw[1] - 0x30)) * 126 + (raw[2] - 0x81)) * 10 + (raw[3] - 0x30)
        four_byte_pairs.append((ptr, cp))
four_byte_pairs.sort()
ranges = []
for ptr, cp in four_byte_pairs:
    if ranges and cp == ranges[-1][1] + ranges[-1][2] and ptr == ranges[-1][0] + ranges[-1][2]:
        ranges[-1][2] += 1
    else:
        ranges.append([ptr, cp, 1])

write_module(
    "gbk-tables.ts",
    "/**\n * 由 Python 标准库 gbk/gb18030 编解码器生成的 GBK 与 GB18030 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("GBK_CHUNKS", gbk_chunks),
        export_overrides("GBK_OVERRIDES", gbk_over),
        export_chunks("GB18030_CHUNKS", gb18030_chunks),
        export_overrides("GB18030_OVERRIDES", gb18030_over),
        f"export const GB18030_RANGES: number[][] = {js_json(ranges)};",
    ],
)

# Big5 family: classic Big5, CP950, Big5-HKSCS (Python stdlib big5 / cp950 / big5hkscs)
big5_leads = list(range(0x81, 0xFF))
big5_trails = list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF))
big5_slots, big5_seqs = make_slots("big5", big5_leads, big5_trails)
cp950_slots, cp950_seqs = make_slots("cp950", big5_leads, big5_trails)
hkscs_slots, hkscs_seqs = make_slots("big5hkscs", big5_leads, big5_trails)

# CP950 compatibility table: Python cp950 is authoritative wherever it defines a slot;
# undefined CP950 slots fall back to Big5-HKSCS so HKSCS-only characters (e.g. U+00CA U+0304)
# round-trip through the code page 950 encoding without changing CP950's own mappings.
cp950_compat_slots = list(cp950_slots)
cp950_compat_seqs = list(cp950_seqs)
for i, value in enumerate(hkscs_slots):
    if not cp950_compat_slots[i] and value:
        cp950_compat_slots[i] = value
        cp950_compat_seqs[i] = hkscs_seqs[i]

for label, slots, seqs, codec_names in [
    ("BIG5_CLASSIC", big5_slots, big5_seqs, ["big5"]),
    ("CP950", cp950_compat_slots, cp950_compat_seqs, ["cp950", "big5hkscs"]),
    ("BIG5_HKSCS", hkscs_slots, hkscs_seqs, ["big5hkscs"]),
]:
    chunks, extras = compress_chunks(slots, 126, 157)
    over = encode_overrides_all(slots, seqs, codec_names)
    print(label, "slots", sum(1 for v in slots if v), "extras", len(extras), "overrides", len(over))
    globals()[label + "_CHUNKS"] = chunks
    globals()[label + "_EXTRAS"] = extras
    globals()[label + "_OVERRIDES"] = over

write_module(
    "big5-tables.ts",
    "/**\n * 由 Python 标准库 big5、cp950、big5hkscs 编解码器生成的 Big5 家族映射表。\n * CP950 表以 cp950 为主映射，并在 cp950 未定义的槽位回退到 big5hkscs。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("BIG5_CLASSIC_CHUNKS", BIG5_CLASSIC_CHUNKS),
        export_extras("BIG5_CLASSIC_EXTRAS", BIG5_CLASSIC_EXTRAS),
        export_overrides("BIG5_CLASSIC_OVERRIDES", BIG5_CLASSIC_OVERRIDES),
        export_chunks("CP950_CHUNKS", CP950_CHUNKS),
        export_extras("CP950_EXTRAS", CP950_EXTRAS),
        export_overrides("CP950_OVERRIDES", CP950_OVERRIDES),
        export_chunks("BIG5_HKSCS_CHUNKS", BIG5_HKSCS_CHUNKS),
        export_extras("BIG5_HKSCS_EXTRAS", BIG5_HKSCS_EXTRAS),
        export_overrides("BIG5_HKSCS_OVERRIDES", BIG5_HKSCS_OVERRIDES),
    ],
)

# Shift_JIS family: strict JIS X 0208 shift_jis and Microsoft CP932
sjis_leads = list(range(0x81, 0xA0)) + list(range(0xE0, 0xFD))
sjis_trails = list(range(0x40, 0x7F)) + list(range(0x80, 0xFD))
sjis_single_slots, sjis_single_seqs, sjis_single_chunks = single_tables("shift_jis")
sjis_slots, sjis_seqs = make_slots("shift_jis", sjis_leads, sjis_trails)
sjis_chunks, sjis_extras = compress_chunks(sjis_slots, len(sjis_leads), 188)
assert not sjis_extras
sjis_over = encode_overrides_with_single(sjis_single_slots, sjis_single_seqs, sjis_slots, sjis_seqs, "shift_jis")

cp932_single_slots, cp932_single_seqs, cp932_single_chunks = single_tables("cp932")
cp932_slots, cp932_seqs = make_slots("cp932", sjis_leads, sjis_trails)
cp932_chunks, cp932_extras = compress_chunks(cp932_slots, len(sjis_leads), 188)
assert not cp932_extras
cp932_over = encode_overrides_with_single(cp932_single_slots, cp932_single_seqs, cp932_slots, cp932_seqs, "cp932")

write_module(
    "shift-jis-tables.ts",
    "/**\n * 由 Python 标准库 shift_jis 与 cp932 编解码器生成的独立 Shift_JIS / CP932 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("SHIFT_JIS_SINGLE_CHUNKS", sjis_single_chunks),
        export_chunks("SHIFT_JIS_CHUNKS", sjis_chunks),
        export_overrides("SHIFT_JIS_OVERRIDES", sjis_over),
        export_chunks("CP932_SINGLE_CHUNKS", cp932_single_chunks),
        export_chunks("CP932_CHUNKS", cp932_chunks),
        export_overrides("CP932_OVERRIDES", cp932_over),
    ],
)
print("Shift_JIS slots:", sum(1 for v in sjis_slots if v), "CP932 slots:", sum(1 for v in cp932_slots if v),
      "overrides:", len(sjis_over), len(cp932_over))

# EUC-JP
j0208, s0208, j0212, s0212 = make_eucjp_tables()
j0208_chunks, j0208_extras = compress_chunks(j0208, 94, 94)
j0212_chunks, j0212_extras = compress_chunks(j0212, 94, 94)
assert not j0208_extras and not j0212_extras
first = {}
for idx, value in enumerate(j0208):
    if len(value) == 1 and value not in first:
        first[value] = pack_bytes(s0208[idx])
for idx, value in enumerate(j0208):
    if len(value) == 1 and value not in first:
        first[value] = pack_bytes(s0208[idx])
first = {}
for idx, value in enumerate(j0208):
    if len(value) == 1 and value not in first:
        first[value] = pack_bytes(s0208[idx])
for idx, value in enumerate(j0212):
    if len(value) == 1 and value not in first:
        first[value] = pack_bytes(s0212[idx])
for i in range(63):
    value = chr(0xFF61 + i)
    first.setdefault(value, 0x8E00 | (0xA1 + i))
eucjp_over = []
for value, expected in first.items():
    try:
        canonical = value.encode("euc_jp")
    except UnicodeEncodeError:
        continue
    packed = pack_bytes(canonical)
    if packed != expected:
        eucjp_over.append([value, packed])
eucjp_over.sort(key=lambda item: tuple(ord(ch) for ch in item[0]))
write_module(
    "euc-jp-tables.ts",
    "/**\n * 由 Python 标准库 euc_jp 编解码器生成的 JIS X 0208 / JIS X 0212 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("JIS0208_CHUNKS", j0208_chunks),
        export_chunks("JIS0212_CHUNKS", j0212_chunks),
        export_overrides("EUCJP_OVERRIDES", eucjp_over),
    ],
)

# EUC-KR (strict KS X 1001) and CP949 (UHC extensions)
euckr_leads = list(range(0xA1, 0xFF))
euckr_trails = list(range(0xA1, 0xFF))
euckr_slots, euckr_seqs = make_slots("euc_kr", euckr_leads, euckr_trails)
euckr_chunks, euckr_extras = compress_chunks(euckr_slots, 94, 94)
assert not euckr_extras
euckr_over = encode_overrides_all(euckr_slots, euckr_seqs, ["euc_kr"])

cp949_leads = list(range(0x81, 0xFF))
cp949_trails = list(range(0x41, 0x5B)) + list(range(0x61, 0x7B)) + list(range(0x81, 0xFF))
cp949_slots, cp949_seqs = make_slots("cp949", cp949_leads, cp949_trails)
cp949_chunks, cp949_extras = compress_chunks(cp949_slots, 126, 178)
assert not cp949_extras
cp949_over = encode_overrides_all(cp949_slots, cp949_seqs, ["cp949"])
write_module(
    "euc-kr-tables.ts",
    "/**\n * 由 Python 标准库 euc_kr 与 cp949 编解码器生成的独立 EUC-KR / CP949 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("EUC_KR_CHUNKS", euckr_chunks),
        export_overrides("EUC_KR_OVERRIDES", euckr_over),
        export_chunks("CP949_CHUNKS", cp949_chunks),
        export_overrides("CP949_OVERRIDES", cp949_over),
    ],
)

print("GBK overrides:", len(gbk_over), "GB18030 overrides:", len(gb18030_over),
      "EUC-JP overrides:", len(eucjp_over), "EUC-KR slots:", sum(1 for v in euckr_slots if v),
      "CP949 slots:", sum(1 for v in cp949_slots if v), "overrides:", len(euckr_over), len(cp949_over))
print("GB18030 ranges:", len(ranges))
