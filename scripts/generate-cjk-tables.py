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


def encode_overrides(slots, seqs, codec_name):
    first = {}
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
    overrides.sort(key=lambda item: ord(item[0][0]))
    return overrides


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

# Big5-HKSCS
big5_leads = list(range(0x81, 0xFF))
big5_trails = list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF))
big5_slots, big5_seqs = make_slots("big5hkscs", big5_leads, big5_trails)
big5_chunks, big5_extras = compress_chunks(big5_slots, 126, 157)
big5_over = encode_overrides(big5_slots, big5_seqs, "big5hkscs")
write_module(
    "big5-tables.ts",
    "/**\n * 由 Python 标准库 big5hkscs 编解码器生成的 Big5-HKSCS 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("BIG5_CHUNKS", big5_chunks),
        export_extras("BIG5_EXTRAS", big5_extras),
        export_overrides("BIG5_OVERRIDES", big5_over),
    ],
)

# CP932 / Shift_JIS
cp932_leads = list(range(0x81, 0xA0)) + list(range(0xE0, 0xFD))
cp932_trails = list(range(0x40, 0x7F)) + list(range(0x80, 0xFD))
cp932_slots, cp932_seqs = make_slots("cp932", cp932_leads, cp932_trails)
cp932_chunks, cp932_extras = compress_chunks(cp932_slots, len(cp932_leads), 188)
assert not cp932_extras
single_slots = [""] * 256
single_seqs = [b""] * 256
for byte in range(256):
    try:
        single_slots[byte] = bytes([byte]).decode("cp932")
        single_seqs[byte] = bytes([byte])
    except UnicodeDecodeError:
        pass
single_chunks, single_extras = compress_chunks(single_slots, 1, 256)
assert not single_extras
# Canonical encode overrides considering single-byte mappings first
first = {}
for idx, value in enumerate(single_slots):
    if len(value) == 1 and value not in first:
        first[value] = single_seqs[idx][0]
for idx, value in enumerate(cp932_slots):
    if len(value) == 1 and value not in first:
        first[value] = pack_bytes(cp932_seqs[idx])
cp932_over = []
for value, expected in first.items():
    try:
        canonical = value.encode("cp932")
    except UnicodeEncodeError:
        continue
    packed = pack_bytes(canonical)
    if packed != expected:
        cp932_over.append([value, packed])
cp932_over.sort(key=lambda item: ord(item[0][0]))
write_module(
    "shift-jis-tables.ts",
    "/**\n * 由 Python 标准库 cp932 编解码器生成的 Shift_JIS/CP932 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("CP932_SINGLE_CHUNKS", single_chunks),
        export_chunks("CP932_CHUNKS", cp932_chunks),
        export_overrides("CP932_OVERRIDES", cp932_over),
    ],
)

# EUC-JP
j0208, s0208, j0212, s0212 = make_eucjp_tables()
j0208_chunks, j0208_extras = compress_chunks(j0208, 94, 94)
j0212_chunks, j0212_extras = compress_chunks(j0212, 94, 94)
assert not j0208_extras and not j0212_extras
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
eucjp_over.sort(key=lambda item: ord(item[0][0]))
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

# CP949 / EUC-KR
cp949_leads = list(range(0x81, 0xFF))
cp949_trails = list(range(0x41, 0x5B)) + list(range(0x61, 0x7B)) + list(range(0x81, 0xFF))
cp949_slots, cp949_seqs = make_slots("cp949", cp949_leads, cp949_trails)
cp949_chunks, cp949_extras = compress_chunks(cp949_slots, 126, 178)
assert not cp949_extras
cp949_over = encode_overrides(cp949_slots, cp949_seqs, "cp949")
write_module(
    "euc-kr-tables.ts",
    "/**\n * 由 Python 标准库 cp949 编解码器生成的 EUC-KR/CP949 映射表。\n * 请勿手动修改；通过 scripts/generate-cjk-tables.py 重新生成。\n */",
    [
        "export type ChunkTable = (string | number)[][];",
        export_chunks("CP949_CHUNKS", cp949_chunks),
        export_overrides("CP949_OVERRIDES", cp949_over),
    ],
)

print("GBK overrides:", len(gbk_over), "GB18030 overrides:", len(gb18030_over), "Big5 overrides:", len(big5_over),
      "CP932 overrides:", len(cp932_over), "EUC-JP overrides:", len(eucjp_over), "CP949 overrides:", len(cp949_over))
print("GB18030 ranges:", len(ranges))
