#!/usr/bin/env python3
"""Generate non-Unicode legacy encoding tables using platform tooling at build/dev time.

Sources (stdlib/system tools only, never runtime dependencies):
- Perl Encode: MacJapanese, MacChineseSimp, MacChineseTrad, MacKorean, Johab, big5-eten
- macOS ICU (ctypes): EBCDIC DBCS, ISCII, EUC-TW/CNS where noted
"""
import ctypes
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"

PERL_SCAN = r'''
use strict; use warnings; use Encode qw(decode FB_CROAK); use JSON::PP;
my $enc = $ARGV[0];
sub hexstr { my ($s)=@_; join(",", map { sprintf("%x", ord($_)) } split //, $s) }
my (%single, @double);
for my $b (0..255) {
  my $s = eval { decode($enc, pack("C",$b), FB_CROAK) };
  $single{$b} = hexstr($s) if defined $s && length($s) >= 1;
}
for my $l (0x80..0xFF) {
  for my $t (0x00..0xFF) {
    my $s = eval { decode($enc, pack("CC",$l,$t), FB_CROAK) };
    next unless defined $s;
    my $sl = $single{$l}; my $st = $single{$t};
    my $hx = hexstr($s);
    next if defined($sl) && $hx eq $sl;
    next if defined($sl) && defined($st) && $hx eq "$sl,$st";
    push @double, [$l, $t, $hx];
  }
}
print encode_json({ single => \%single, double => \@double });
'''


def perl_maps(enc):
    out = subprocess.run(["perl", "-e", PERL_SCAN, enc], stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True).stdout
    data = json.loads(out)
    def conv(hx):
        if hx is None or hx == "":
            return ""
        return "".join(chr(int(x, 16)) for x in hx.split(","))
    single = {int(k): conv(v) for k, v in data["single"].items()}
    double = {(l, t): conv(hx) for l, t, hx in data["double"]}
    return single, double


def compress_chunks(slots, rows, cols):
    chunks = []
    extras = []
    for row in range(rows):
        start = row * cols
        idx = start
        gap = 0
        parts = []
        while idx < start + cols:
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
            while idx < start + cols and len(slots[idx]) == 1:
                run.append(slots[idx])
                idx += 1
            parts.append("".join(run))
        if parts:
            chunks.append([start] + parts)
    return chunks, extras


def js_json(value):
    out = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return out.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def make_table(single, double, leads, trails):
    cols = len(trails)
    slots = [""] * (len(leads) * cols)
    lead_index = {b: i for i, b in enumerate(leads)}
    trail_index = {b: i for i, b in enumerate(trails)}
    for (l, t), value in double.items():
        if l in lead_index and t in trail_index:
            slots[lead_index[l] * cols + trail_index[t]] = value
    chunks, extras = compress_chunks(slots, len(leads), cols)
    single_arr = [single.get(b, "") or None for b in range(256)]
    return single_arr, chunks, extras


def export_table(prefix, single_arr, chunks, extras, lines):
    lines.append(f"export const {prefix}_SINGLE: (string | null)[] = {js_json(single_arr)};")
    lines.append(f"export const {prefix}_CHUNKS: (string | number)[][] = {js_json(chunks)};")
    lines.append(f"export const {prefix}_EXTRAS: [number, string][] = {js_json(extras)};")


_icu = None


def load_icu():
    global _icu
    if _icu is not None:
        return _icu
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
    return lib


def open_icu(name):
    lib = load_icu()
    status = ctypes.c_int32(0)
    conv = lib.ucnv_open(name.encode(), ctypes.byref(status))
    if not conv or status.value != 0:
        raise RuntimeError(f"ICU converter unavailable: {name}")
    return lib, conv


def icu_decode(lib, conv, data):
    lib.ucnv_reset(conv)
    status = ctypes.c_int32(0)
    dest = (ctypes.c_uint16 * 16)()
    n = lib.ucnv_toUChars(conv, dest, 16, data, len(data), ctypes.byref(status))
    if status.value > 0 or n <= 0:
        return None
    return ctypes.string_at(dest, n * 2).decode("utf-16-le", "replace")


def gen_euc_tw(lines):
    lib, conv = open_icu("euc-tw-2014")
    slots = [""] * (16 * 94 * 94)
    for row in range(94):
        for col in range(94):
            s = icu_decode(lib, conv, bytes([0xA1 + row, 0xA1 + col]))
            if s is not None and len(s) == 1 and "\ufffd" not in s:
                slots[row * 94 + col] = s
    for plane in range(2, 17):
        plane_byte = 0xA0 + plane
        base = (plane - 1) * 94 * 94
        for row in range(94):
            for col in range(94):
                s = icu_decode(lib, conv, bytes([0x8E, plane_byte, 0xA1 + row, 0xA1 + col]))
                if s is not None and len(s) == 1 and "\ufffd" not in s:
                    slots[base + row * 94 + col] = s
    lib.ucnv_close(conv)
    chunks, extras = compress_chunks(slots, 16 * 94, 94)
    print("EUC_TW valid", sum(1 for s in slots if s), "chunks", len(chunks), "extras", len(extras))
    lines.append(f"export const EUC_TW_CHUNKS: (string | number)[][] = {js_json(chunks)};")
    lines.append(f"export const EUC_TW_EXTRAS: [number, string][] = {js_json(extras)};")


def gen_ebcdic_dbcs(lines):
    specs = [
        ("EBCDIC_930", "ibm-930_P120-1999"),
        ("EBCDIC_931", "ibm-931"),
        ("EBCDIC_933", "ibm-933_P110-1995"),
        ("EBCDIC_935", "ibm-935_P110-1999"),
        ("EBCDIC_937", "ibm-937_P110-1999"),
        ("EBCDIC_939", "ibm-939_P120-1999"),
    ]
    for prefix, name in specs:
        lib, conv = open_icu(name)
        single = [""] * 256
        for b in range(256):
            if b in (0x0E, 0x0F):
                continue
            s = icu_decode(lib, conv, bytes([b]))
            if s is not None and "\ufffd" not in s:
                single[b] = s
        slots = [""] * (191 * 191)
        for li, lead in enumerate(range(0x40, 0xFF)):
            for ti, trail in enumerate(range(0x40, 0xFF)):
                s = icu_decode(lib, conv, bytes([0x0E, lead, trail, 0x0F]))
                if s is not None and len(s) == 1 and "\ufffd" not in s:
                    slots[li * 191 + ti] = s
        lib.ucnv_close(conv)
        chunks, extras = compress_chunks(slots, 191, 191)
        single_arr = [s or None for s in single]
        print(prefix, "single", sum(1 for s in single_arr if s), "double", sum(1 for s in slots if s), "chunks", len(chunks), "extras", len(extras))
        export_table(prefix, single_arr, chunks, extras, lines)


def gen_mac_tables():
    lines = [
        "/**",
        " * Mac CJK 与 Johab 映射表（由 Perl Encode 在开发期生成）。",
        " * 请勿手动修改；运行 scripts/generate-legacy-tables.py 重新生成。",
        " */",
    ]
    specs = [
        ("MAC_JAPANESE", "MacJapanese", list(range(0x81, 0xA0)) + list(range(0xE0, 0xEC)), list(range(0x40, 0x7F)) + list(range(0x80, 0xFD))),
        ("MAC_CHINESE_SIMP", "MacChineseSimp", list(range(0xA1, 0xF8)), list(range(0xA1, 0xFF))),
        ("MAC_CHINESE_TRAD", "MacChineseTrad", list(range(0xA1, 0xFA)), list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF))),
        ("MAC_KOREAN", "MacKorean", list(range(0xA1, 0xFE)), list(range(0x41, 0xFF))),
        ("JOHAB", "Johab", list(range(0x84, 0xFA)), list(range(0x31, 0xFF))),
        ("BIG5_ETEN", "big5-eten", list(range(0xA1, 0xFA)), list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF))),
    ]
    for prefix, perl_name, leads, trails in specs:
        single, double = perl_maps(perl_name)
        single_arr, chunks, extras = make_table(single, double, leads, trails)
        print(prefix, "single", sum(1 for x in single_arr if x), "double", len(double), "chunks", len(chunks), "extras", len(extras))
        export_table(prefix, single_arr, chunks, extras, lines)
    gen_euc_tw(lines)
    gen_ebcdic_dbcs(lines)
    (SRC / "legacy-multibyte-tables.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("wrote legacy-multibyte-tables.ts")


if __name__ == "__main__":
    gen_mac_tables()
