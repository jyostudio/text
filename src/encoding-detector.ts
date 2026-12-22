import Encoding, { getEncodingRegistryVersion } from "./encoding.js";
import type EncodingInfo from "./encoding-info.js";
import { SingleByteEncoding } from "./sbcs-encodings.js";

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

interface Candidate {
    encoding: Encoding;
    info: EncodingInfo;
}

interface EncodingStats {
    total: number;
    replacement: number;
    control: number;
    privateUse: number;
    asciiLetters: number;
    asciiDigits: number;
    asciiSpace: number;
    asciiPunct: number;
    latinExtended: number;
    cjk: number;
    kana: number;
    halfKana: number;
    hangul: number;
    cyrillic: number;
    greek: number;
    hebrew: number;
    arabic: number;
    thai: number;
    symbols: number;
    commonHits: number;
    simplifiedHits: number;
    traditionalHits: number;
    cyrillicCommon: number;
    hangulCommon: number;
}

const SIMPLIFIED_TEXT = "的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军很情者最立代想已通并提直题党程展五果料象员革位入常文总次品式活设及管特件长求老头基资边流路级少图山统接知较将组见计别她手角期根论运农指几九区强放决西被干做必战先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联什认六共权收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达走积示议声报斗完类八离华名确才科张信马节话米整空元况今集温传土许步群广石记需段研界拉林律叫且究观越织装影算低持音众书布复容儿须际商非验连断深难近矿千周委素技备半办青省列习响约支般史感劳便团往酸历市克何除消构府称太准精值号率族维划选标写存候毛亲快效斯院查江型眼王按格养易置派层片始却专状育厂京识适属圆包火住调满县局照参红细引听该铁价严龙飞测试简体编码识别你好世界";
const TRADITIONAL_TEXT = "的一是在不了有和人這中大為上個國我以要他時來用們生到作地於出就分對成會可主發年動同工也能下過子說產種面而方後多定行學法所民得經十三之進著等部度家電力裡如水化高自二理起小物現實加量都兩體制機當使點從業本去把性好應開它合還因由其些然前外天政四日那社義事平形相全表間樣與關各重新線內數正心反你明看原又麼利比或但質氣第向道命此變條只沒結解問意建月公無系軍很情者最立代想已通並提直題黨程展五果料象員革位入常文總次品式活設及管特件長求老頭基資邊流路級少圖山統接知較將組見計別她手角期根論運農指幾九區強放決西被幹做必戰先回則任取據處隊南給色光門即保治北造百規熱領七海口東導器壓志世金增爭濟階油思術極交受聯什認六共權收證改清己美再采轉更單風切打白教速花帶安場身車例真務具萬每目至達走積示議聲報鬥完類八離華名確才科張信馬節話米整空元況今集溫傳土許步群廣石記需段研界拉林律叫且究觀越織裝影算低持音眾書布復容兒須際商非驗連斷深難近礦千周委素技備半辦青省列習響約支般史感勞便團往酸歷市克何除消構府稱太準精值號率族維劃選標寫存候毛親快效斯院查江型眼王按格養易置派層片始卻專狀育廠京識適屬圓包火住調滿縣局照參紅細引聽該鐵價嚴龍飛測試繁體編碼識別你好世界";
const RUSSIAN_COMMON = "оеаинтсрвлкмдпуяыьгзбчйхжшюцщэфъ";
const HANGUL_COMMON_TEXT = "이다는의에고하을를가지서로한국어테스트안녕세계가나다라마바사아자차카타파하사람시간일년대한민국학교회사문제정부국가사회문화경제기술정보시스템인터넷컴퓨터프로그램데이터문서파일경로사용자관리자개발자코드문자열배열객체함수변수클래스메서드속성결과처리입력출력요청응답확인검색설정변경추가삭제수정저장불러오기열기닫기시작종료완료성공실패오류안내제공지원가능필요중요새로운많은모든각각다른같은위해대해통해따라하며에서에는으로려면지만면서하고";

const SIMPLIFIED_SET = new Set<number>(Array.from(SIMPLIFIED_TEXT, (ch) => ch.codePointAt(0) as number));
const TRADITIONAL_SET = new Set<number>(Array.from(TRADITIONAL_TEXT, (ch) => ch.codePointAt(0) as number));
const SIMPLIFIED_ONLY = new Set<number>(Array.from(SIMPLIFIED_SET).filter((cp) => !TRADITIONAL_SET.has(cp)));
const TRADITIONAL_ONLY = new Set<number>(Array.from(TRADITIONAL_SET).filter((cp) => !SIMPLIFIED_SET.has(cp)));
const COMMON_CJK = new Set<number>([...SIMPLIFIED_SET, ...TRADITIONAL_SET]);
const CYRILLIC_COMMON = new Set<number>(Array.from(RUSSIAN_COMMON, (ch) => ch.codePointAt(0) as number));
const HANGUL_COMMON = new Set<number>(Array.from(HANGUL_COMMON_TEXT, (ch) => ch.codePointAt(0) as number));

const JAPANESE_NAMES = new Set(["shift_jis", "shift-jis-strict", "euc-jp", "euc-jp-0212", "iso-2022-jp", "csISO2022JP", "iso-2022-jp-so-si", "x-mac-japanese", "x-ebcdic-japanese", "x-ebcdic-japanese-latin", "x-ebcdic-japanese-us"]);
const KOREAN_NAMES = new Set(["euc-kr", "euc-kr-strict", "x-cp20949", "johab", "iso-2022-kr", "x-mac-korean", "x-ebcdic-korean"]);
const CHINESE_SIMPLIFIED_NAMES = new Set(["gb2312", "gbk", "gb18030", "hz-gb-2312", "x-cp50227", "x-mac-chinesesimp", "x-ebcdic-chinese-simplified", "x-ebcdic-chinese"]);
const CHINESE_TRADITIONAL_NAMES = new Set(["big5", "big5-hkscs", "big5-classic", "x_Chinese-Eten", "euc-tw", "iso-2022-tw", "x-mac-chinesetrad", "x-Chinese_CNS", "x-ebcdic-chinese-traditional"]);
const CYRILLIC_NAMES = new Set(["windows-1251", "koi8-r", "koi8-u", "iso-8859-5", "ibm866", "x-mac-cyrillic", "x-mac-ukrainian", "ibm855", "cp1025", "ibm1131", "ibm1124"]);
const GREEK_NAMES = new Set(["windows-1253", "iso-8859-7", "x-mac-greek", "ibm869", "ibm875", "ibm423"]);
const HEBREW_NAMES = new Set(["windows-1255", "iso-8859-8", "x-mac-hebrew", "ibm424", "ibm862"]);
const ARABIC_NAMES = new Set(["windows-1256", "iso-8859-6", "asmo-708", "x-mac-arabic", "ibm864", "ibm420", "dos-720", "ibm838"]);
const THAI_NAMES = new Set(["windows-874", "iso-8859-11", "x-mac-thai", "ibm-thai"]);
const EBCDIC_DBCS_NAMES = new Set(["x-ebcdic-japanese", "x-ebcdic-korean", "x-ebcdic-chinese-simplified", "x-ebcdic-chinese-traditional", "x-ebcdic-japanese-latin"]);

const PRIORITY_NAMES = [
    "utf-8", "utf-16", "utf-32", "utf-7", "us-ascii",
    "gb18030", "gbk", "gb2312", "euc-cn", "big5", "big5-hkscs", "big5-classic", "shift_jis", "shift-jis-strict", "euc-jp", "euc-jp-0212", "euc-kr", "euc-kr-strict", "johab",
    "x-cp50227", "euc-tw", "hz-gb-2312", "iso-2022-jp", "iso-2022-kr", "x_Chinese-Eten",
    "x-mac-japanese", "x-mac-chinesetrad", "x-mac-chinesesimp", "x-mac-korean",
    "windows-1252", "iso-8859-1", "windows-1250", "windows-1251", "windows-1253", "windows-1254",
    "windows-1255", "windows-1256", "windows-1257", "windows-1258", "windows-874",
    "koi8-r", "koi8-u", "iso-8859-2", "iso-8859-5", "iso-8859-7", "iso-8859-8", "iso-8859-9",
    "ibm037", "ibm437", "ibm500", "ibm850", "ibm852", "ibm866"
];
const PRIORITY = new Map<string, number>(PRIORITY_NAMES.map((name, index) => [name, index]));

let uniqueCandidates: Candidate[] | null = null;
let infoByCodePage: Map<number, EncodingInfo> | null = null;
let candidateByCodePage: Map<number, Candidate> | null = null;
let candidateByName: Map<string, Candidate> | null = null;
let builtRegistryVersion = -1;

function buildCandidates(): void {
    const version = getEncodingRegistryVersion();
    if (uniqueCandidates !== null && builtRegistryVersion === version) {
        return;
    }
    const list = Encoding.getEncodings();
    const candidates: Candidate[] = [];
    const infoMap = new Map<number, EncodingInfo>();
    const codePageCandidate = new Map<number, Candidate>();
    const nameCandidate = new Map<string, Candidate>();
    const seen = new Set<Encoding>();
    for (let i = 0; i < list.length; i++) {
        const info = list[i];
        if (info === null || info === undefined) {
            continue;
        }
        infoMap.set(info.codePage, info);
        const encoding = info.getEncoding();
        if (!encoding.isSupported) {
            continue;
        }
        const candidate: Candidate = { encoding, info };
        codePageCandidate.set(info.codePage, candidate);
        if (!nameCandidate.has(info.name)) {
            nameCandidate.set(info.name, candidate);
        }
        for (const alias of info.names) {
            if (!nameCandidate.has(alias)) {
                nameCandidate.set(alias, candidate);
            }
        }
        if (!seen.has(encoding)) {
            seen.add(encoding);
            candidates.push(candidate);
        }
    }
    uniqueCandidates = candidates;
    infoByCodePage = infoMap;
    candidateByCodePage = codePageCandidate;
    candidateByName = nameCandidate;
    builtRegistryVersion = version;
}

function getCandidateByCodePage(codePage: number): Candidate | null {
    buildCandidates();
    return candidateByCodePage?.get(codePage) ?? null;
}

function getCandidateByName(name: string): Candidate | null {
    buildCandidates();
    return candidateByName?.get(name) ?? null;
}

function makeResult(candidate: Candidate, confidence: number): EncodingDetectionResult {
    return {
        encoding: candidate.encoding,
        info: candidate.info,
        confidence: Math.max(0, Math.min(1, confidence)),
        codePage: candidate.encoding.codePage !== 0 ? candidate.encoding.codePage : candidate.info.codePage,
        webName: candidate.encoding.webName || candidate.info.name,
        displayName: candidate.encoding.encodingName || candidate.info.displayName
    };
}

function isValidUtf8(bytes: Uint8Array): boolean {
    let i = 0;
    const length = bytes.length;
    while (i < length) {
        const b = bytes[i];
        if (b < 0x80) {
            i++;
        } else if (b >= 0xC2 && b <= 0xDF) {
            if (i + 1 >= length || (bytes[i + 1] & 0xC0) !== 0x80) return false;
            i += 2;
        } else if (b === 0xE0) {
            if (i + 2 >= length || bytes[i + 1] < 0xA0 || bytes[i + 1] > 0xBF || (bytes[i + 2] & 0xC0) !== 0x80) return false;
            i += 3;
        } else if ((b >= 0xE1 && b <= 0xEC) || (b >= 0xEE && b <= 0xEF)) {
            if (i + 2 >= length || (bytes[i + 1] & 0xC0) !== 0x80 || (bytes[i + 2] & 0xC0) !== 0x80) return false;
            i += 3;
        } else if (b === 0xED) {
            if (i + 2 >= length || bytes[i + 1] < 0x80 || bytes[i + 1] > 0x9F || (bytes[i + 2] & 0xC0) !== 0x80) return false;
            i += 3;
        } else if (b === 0xF0) {
            if (i + 3 >= length || bytes[i + 1] < 0x90 || bytes[i + 1] > 0xBF || (bytes[i + 2] & 0xC0) !== 0x80 || (bytes[i + 3] & 0xC0) !== 0x80) return false;
            i += 4;
        } else if (b >= 0xF1 && b <= 0xF3) {
            if (i + 3 >= length || (bytes[i + 1] & 0xC0) !== 0x80 || (bytes[i + 2] & 0xC0) !== 0x80 || (bytes[i + 3] & 0xC0) !== 0x80) return false;
            i += 4;
        } else if (b === 0xF4) {
            if (i + 3 >= length || bytes[i + 1] < 0x80 || bytes[i + 1] > 0x8F || (bytes[i + 2] & 0xC0) !== 0x80 || (bytes[i + 3] & 0xC0) !== 0x80) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

function hasBomPrefix(bytes: Uint8Array, prefix: number[]): boolean {
    if (bytes.length < prefix.length) return false;
    for (let i = 0; i < prefix.length; i++) {
        if (bytes[i] !== prefix[i]) return false;
    }
    return true;
}

function hasByte(bytes: Uint8Array, value: number): boolean {
    for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] === value) return true;
    }
    return false;
}

function hasIso2022Designator(bytes: Uint8Array): boolean {
    for (let i = 0; i + 2 < bytes.length; i++) {
        if (bytes[i] !== 0x1B) {
            continue;
        }
        const b1 = bytes[i + 1];
        const b2 = bytes[i + 2];
        if (b1 === 0x24 && (b2 === 0x40 || b2 === 0x42 || b2 === 0x28 || b2 === 0x29 || b2 === 0x2A || b2 === 0x2B)) {
            return true;
        }
        if (b1 === 0x28 && (b2 === 0x42 || b2 === 0x4A || b2 === 0x49)) {
            return true;
        }
    }
    return false;
}

function hasHzMarker(bytes: Uint8Array): boolean {
    for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        if (b === 0x7E && i + 1 < bytes.length && (bytes[i + 1] === 0x7B || bytes[i + 1] === 0x7D)) {
            return true;
        }
    }
    return false;
}

function hasUtf7Signature(bytes: Uint8Array): boolean {
    for (let i = 0; i < bytes.length - 3; i++) {
        if (bytes[i] !== 0x2B) continue;
        let j = i + 1;
        let bits = 0;
        let acc = 0;
        const decoded: number[] = [];
        let validBase64 = true;
        let ended = false;
        while (j < bytes.length && j <= i + 64) {
            const c = bytes[j];
            if (c === 0x2D) {
                ended = true;
                break;
            }
            let value: number;
            if (c >= 0x41 && c <= 0x5A) value = c - 0x41;
            else if (c >= 0x61 && c <= 0x7A) value = 26 + (c - 0x61);
            else if (c >= 0x30 && c <= 0x39) value = 52 + (c - 0x30);
            else if (c === 0x2B) value = 62;
            else if (c === 0x2F) value = 63;
            else { validBase64 = false; break; }
            acc = (acc << 6) | value;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                decoded.push((acc >> bits) & 0xFF);
            }
            j++;
        }
        if (!validBase64 || !ended || j - (i + 1) < 2) {
            continue;
        }
        if ((j - (i + 1)) % 4 === 1 || decoded.length < 2 || decoded.length % 2 !== 0) {
            continue;
        }
        let plausible = true;
        for (let k = 0; k < decoded.length; k += 2) {
            const unit = (decoded[k] << 8) | decoded[k + 1];
            if (unit >= 0xD800 && unit <= 0xDFFF) {
                plausible = false;
                break;
            }
        }
        if (plausible) return true;
    }
    return false;
}

function looksLikeUtf16Or32(bytes: Uint8Array): boolean {
    const length = bytes.length;
    if (length === 0) return false;
    let hasZero = false;
    for (let i = 0; i < length; i++) {
        if (bytes[i] === 0) { hasZero = true; break; }
    }
    if (!hasZero) return false;

    if (length % 4 === 0 && length >= 4) {
        let groups = 0;
        let le = 0;
        let be = 0;
        for (let i = 0; i < length; i += 4) {
            groups++;
            if (bytes[i + 1] === 0 && bytes[i + 2] === 0 && bytes[i + 3] === 0) le++;
            if (bytes[i] === 0 && bytes[i + 1] === 0 && bytes[i + 2] === 0) be++;
        }
        if (Math.max(le, be) / groups >= 0.8) return true;
    }
    if (length % 2 === 0 && length >= 2) {
        const pairs = length / 2;
        let le = 0;
        let be = 0;
        for (let i = 0; i < length; i += 2) {
            if (bytes[i + 1] === 0 && bytes[i] !== 0) le++;
            if (bytes[i] === 0 && bytes[i + 1] !== 0) be++;
        }
        if (Math.max(le, be) / pairs >= 0.8) return true;
    }
    return false;
}

function analyze(text: string): EncodingStats {
    const stats: EncodingStats = {
        total: 0, replacement: 0, control: 0, privateUse: 0,
        asciiLetters: 0, asciiDigits: 0, asciiSpace: 0, asciiPunct: 0, latinExtended: 0,
        cjk: 0, kana: 0, halfKana: 0, hangul: 0, cyrillic: 0, greek: 0, hebrew: 0,
        arabic: 0, thai: 0, symbols: 0, commonHits: 0, simplifiedHits: 0,
        traditionalHits: 0, cyrillicCommon: 0, hangulCommon: 0
    };
    for (const ch of text) {
        const cp = ch.codePointAt(0) as number;
        stats.total++;
        if (cp === 0xFFFD) {
            stats.replacement++;
        } else if (cp < 0x20) {
            if (cp === 9 || cp === 10 || cp === 13 || cp === 12) stats.asciiSpace++;
            else stats.control++;
        } else if (cp >= 0x7F && cp <= 0x9F) {
            stats.control++;
        } else if (cp >= 0xE000 && cp <= 0xF8FF) {
            stats.privateUse++;
        } else if (cp >= 0x20 && cp <= 0x7E) {
            if ((cp >= 0x41 && cp <= 0x5A) || (cp >= 0x61 && cp <= 0x7A)) stats.asciiLetters++;
            else if (cp >= 0x30 && cp <= 0x39) stats.asciiDigits++;
            else if (cp === 0x20) stats.asciiSpace++;
            else stats.asciiPunct++;
        } else if ((cp >= 0xA0 && cp <= 0x24F) || (cp >= 0x1E00 && cp <= 0x1EFF)) {
            stats.latinExtended++;
        } else if ((cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0x3400 && cp <= 0x4DBF) || (cp >= 0x20000 && cp <= 0x2FA1F)) {
            stats.cjk++;
            if (COMMON_CJK.has(cp)) stats.commonHits++;
            if (SIMPLIFIED_ONLY.has(cp)) stats.simplifiedHits++;
            if (TRADITIONAL_ONLY.has(cp)) stats.traditionalHits++;
        } else if (cp >= 0x3040 && cp <= 0x30FF) {
            stats.kana++;
        } else if (cp >= 0xFF65 && cp <= 0xFF9F) {
            stats.halfKana++;
        } else if ((cp >= 0xAC00 && cp <= 0xD7AF) || (cp >= 0x1100 && cp <= 0x11FF) || (cp >= 0x3130 && cp <= 0x318F)) {
            stats.hangul++;
            if (HANGUL_COMMON.has(cp)) stats.hangulCommon++;
        } else if (cp >= 0x0400 && cp <= 0x04FF) {
            stats.cyrillic++;
            if (CYRILLIC_COMMON.has(cp)) stats.cyrillicCommon++;
        } else if (cp >= 0x0370 && cp <= 0x03FF) {
            stats.greek++;
        } else if (cp >= 0x0590 && cp <= 0x05FF) {
            stats.hebrew++;
        } else if ((cp >= 0x0600 && cp <= 0x06FF) || (cp >= 0x0750 && cp <= 0x077F) || (cp >= 0xFB50 && cp <= 0xFEFC)) {
            stats.arabic++;
        } else if (cp >= 0x0E00 && cp <= 0x0E7F) {
            stats.thai++;
        } else if ((cp >= 0x2000 && cp <= 0x206F) || (cp >= 0x3000 && cp <= 0x303F) || (cp >= 0xFF00 && cp <= 0xFFEF)) {
            stats.asciiPunct++;
        } else {
            stats.symbols++;
        }
    }
    return stats;
}

function scoreEncoding(candidate: Candidate, stats: EncodingStats, text: string): number {
    const { encoding } = candidate;
    const name = encoding.webName || candidate.info.name;
    const total = Math.max(1, stats.total);
    const printable = total - stats.replacement - stats.control - stats.privateUse;
    const printableRatio = printable / total;
    const asciiRatio = (stats.asciiLetters + stats.asciiDigits + stats.asciiSpace + stats.asciiPunct) / total;
    const latinRatio = stats.latinExtended / total;
    const cjkRatio = stats.cjk / total;
    const kanaRatio = stats.kana / total;
    const halfKanaRatio = stats.halfKana / total;
    const hangulRatio = stats.hangul / total;
    const cyrillicRatio = stats.cyrillic / total;
    const greekRatio = stats.greek / total;
    const hebrewRatio = stats.hebrew / total;
    const arabicRatio = stats.arabic / total;
    const thaiRatio = stats.thai / total;

    let score = 45 + printableRatio * 35;
    score -= (stats.replacement / total) * 120;
    score -= (stats.control / total) * 100;
    score -= (stats.privateUse / total) * 70;

    // 拉丁/ASCII 文本可读性
    score += asciiRatio * 8;
    const cjkCommonRatio = stats.cjk > 0 ? stats.commonHits / stats.cjk : 0;
    score += Math.min(24, stats.commonHits * 6) + cjkCommonRatio * 20;
    if (stats.asciiLetters / total >= 0.4) score += 6;
    if (stats.asciiLetters / total >= 0.6 && stats.asciiLetters >= 3) score += 16;

    if (JAPANESE_NAMES.has(name)) {
        if (stats.kana > 0) score += 12 + kanaRatio * 15;
        if (stats.halfKana > 0) score += halfKanaRatio * 3;
        if (stats.hangul > 0) score -= hangulRatio * 35;
        if (stats.cjk > 0) score += cjkRatio * 8;
    } else if (KOREAN_NAMES.has(name)) {
        if (stats.hangul > 0) {
            const hangulCommonRatio = stats.hangulCommon / stats.hangul;
            score += 12 + hangulRatio * 15 + hangulCommonRatio * 25 + Math.min(10, stats.hangulCommon * 2);
        }
        if (stats.kana > 0) score -= kanaRatio * 25;
        if (stats.cjk > 0 && stats.hangul === 0) score -= cjkRatio * 15;
    } else if (CHINESE_SIMPLIFIED_NAMES.has(name)) {
        score += cjkRatio * 10;
        score += Math.min(25, stats.simplifiedHits * 7);
        score -= Math.min(20, stats.traditionalHits * 5);
        if (stats.kana > 0) score -= kanaRatio * 25;
        if (stats.hangul > 0) score -= hangulRatio * 25;
    } else if (CHINESE_TRADITIONAL_NAMES.has(name)) {
        score += cjkRatio * 10;
        score += Math.min(25, stats.traditionalHits * 7);
        score -= Math.min(20, stats.simplifiedHits * 5);
        if (stats.kana > 0) score -= kanaRatio * 25;
        if (stats.hangul > 0) score -= hangulRatio * 25;
    } else if (CYRILLIC_NAMES.has(name)) {
        if (cyrillicRatio > 0.5) {
            score += 5 + cyrillicRatio * 5;
            score += (stats.cyrillicCommon / stats.cyrillic) * 12;
        } else if (stats.cyrillic > 0) {
            score -= 4;
        }
        if (stats.greek + stats.hebrew + stats.arabic + stats.thai > stats.cyrillic) score -= 15;
    } else if (GREEK_NAMES.has(name)) {
        if (greekRatio > 0.5) score += 5 + greekRatio * 6;
        if (stats.cyrillic > stats.greek) score -= 15;
    } else if (HEBREW_NAMES.has(name)) {
        if (hebrewRatio > 0.5) score += 5 + hebrewRatio * 6;
        if (stats.arabic > stats.hebrew) score -= 15;
    } else if (ARABIC_NAMES.has(name)) {
        if (arabicRatio > 0.5) score += 5 + arabicRatio * 6;
        if (stats.hebrew > stats.arabic) score -= 15;
    } else if (THAI_NAMES.has(name)) {
        if (thaiRatio > 0.5) score += 5 + thaiRatio * 6;
    } else {
        // 单字节/拉丁代码页：惩罚明显非拉丁脚本
        const nonLatin = cjkRatio + kanaRatio + hangulRatio + cyrillicRatio + greekRatio + hebrewRatio + arabicRatio + thaiRatio;
        if (nonLatin > 0.25) score -= nonLatin * 30;
        score += Math.min(10, latinRatio * 20);
        if (name.startsWith("windows-") || name.startsWith("iso-8859-")) score += 3;
        else if (name === "macintosh") score += 1;
    }
    return score;
}

function sortResults(results: EncodingDetectionResult[]): void {
    results.sort((a, b) => {
        if (b.confidence !== a.confidence) return b.confidence - a.confidence;
        const pa = PRIORITY.get(a.webName) ?? 1000;
        const pb = PRIORITY.get(b.webName) ?? 1000;
        if (pa !== pb) return pa - pb;
        if (a.codePage !== b.codePage) return a.codePage - b.codePage;
        return 0;
    });
}

/**
 * 编码识别器。可通过 BOM、UTF 合法性与字符统计特征识别文本编码。
 */
export default class EncodingDetector {
    readonly #bytes: Uint8Array;
    readonly #options: EncodingDetectOptions;

    public constructor(bytes: Uint8Array, options: EncodingDetectOptions = {}) {
        this.#bytes = bytes;
        this.#options = options;
    }

    /**
     * 获取按置信度排序的全部候选。
     * @returns 编码识别结果列表。
     */
    public static detectAll(bytes: Uint8Array, options: EncodingDetectOptions = {}): EncodingDetectionResult[] {
        const limit = options.limit !== undefined && options.limit > 0 ? Math.floor(options.limit) : 5;
        const minConfidence = options.minConfidence !== undefined && options.minConfidence > 0 ? options.minConfidence : 0;
        const bytesArray = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes as ArrayLike<number>);

        // BOM 优先
        if (hasBomPrefix(bytesArray, [0xEF, 0xBB, 0xBF])) {
            const c = getCandidateByCodePage(65001);
            return c ? [makeResult(c, 1)] : [];
        }
        if (hasBomPrefix(bytesArray, [0x00, 0x00, 0xFE, 0xFF])) {
            const c = getCandidateByCodePage(12001);
            return c ? [makeResult(c, 1)] : [];
        }
        if (hasBomPrefix(bytesArray, [0xFF, 0xFE, 0x00, 0x00])) {
            const c = getCandidateByCodePage(12000);
            return c ? [makeResult(c, 1)] : [];
        }
        if (hasBomPrefix(bytesArray, [0xFE, 0xFF])) {
            const c = getCandidateByCodePage(1201);
            return c ? [makeResult(c, 1)] : [];
        }
        if (hasBomPrefix(bytesArray, [0xFF, 0xFE])) {
            const c = getCandidateByCodePage(1200);
            return c ? [makeResult(c, 1)] : [];
        }
        if (hasBomPrefix(bytesArray, [0x84, 0x31, 0x95, 0x33])) {
            const c = getCandidateByCodePage(54936);
            return c ? [makeResult(c, 0.99)] : [];
        }
        if (hasBomPrefix(bytesArray, [0x2B, 0x2F, 0x76]) && bytesArray.length >= 4 && [0x38, 0x39, 0x2B, 0x2F].includes(bytesArray[3])) {
            const c = getCandidateByCodePage(65000);
            return c ? [makeResult(c, 0.99)] : [];
        }

        // 纯可打印 ASCII（排除 UTF-16/32、有状态编码与 UTF-7 标记）
        let hasNul = false;
        let hasHighByte = false;
        let allAsciiText = true;
        for (let i = 0; i < bytesArray.length; i++) {
            const b = bytesArray[i];
            if (b === 0) hasNul = true;
            if (b >= 0x80) hasHighByte = true;
            if (b >= 0x80 || b === 0 || (b < 0x20 && b !== 0x09 && b !== 0x0A && b !== 0x0C && b !== 0x0D && b !== 0x0B && b !== 0x1B && b !== 0x0E && b !== 0x0F)) {
                allAsciiText = false;
            }
        }
        const utf7Signature = hasUtf7Signature(bytesArray);
        const strictStateful = hasIso2022Designator(bytesArray) || hasHzMarker(bytesArray) || utf7Signature;
        if (allAsciiText && !hasNul && !strictStateful) {
            const utf8Candidate = getCandidateByCodePage(65001);
            const asciiCandidate = getCandidateByCodePage(20127);
            const list: EncodingDetectionResult[] = [];
            if (utf8Candidate) list.push(makeResult(utf8Candidate, bytesArray.length === 0 ? 0.5 : 0.8));
            if (asciiCandidate) list.push(makeResult(asciiCandidate, bytesArray.length === 0 ? 0.5 : 0.75));
            list.sort((a, b) => b.confidence - a.confidence);
            return list.filter((item) => item.confidence >= minConfidence).slice(0, limit);
        }

        // 含非 ASCII 字节的合法 UTF-8 具有自校验性，优先于其他多字节/单字节编码；
        // ESC/SO/SI 或 "+...-" 等普通文本片段不再排除 UTF-8。
        if (hasHighByte && isValidUtf8(bytesArray) && !looksLikeUtf16Or32(bytesArray)) {
            const utf8Candidate = getCandidateByCodePage(65001) ?? getCandidateByName("utf-8");
            if (utf8Candidate) {
                return [makeResult(utf8Candidate, 0.99)].filter((item) => item.confidence >= minConfidence).slice(0, limit);
            }
        }

        buildCandidates();
        const candidates = uniqueCandidates as Candidate[];
        const includeSingleByte = options.includeSingleByte !== false;
        const hasShift = hasByte(bytesArray, 0x0E) || hasByte(bytesArray, 0x0F);
        const hasPlus = hasByte(bytesArray, 0x2B);
        const evenLength = bytesArray.length > 0 && bytesArray.length % 2 === 0;
        const multipleOfFour = bytesArray.length > 0 && bytesArray.length % 4 === 0;
        const results: EncodingDetectionResult[] = [];
        for (const candidate of candidates) {
            const name = candidate.encoding.webName || candidate.info.name;
            if (!candidate.encoding.isSupported) continue;
            if (name === "utf-7" && !utf7Signature) continue;
            if (name === "utf-16" && !evenLength) continue;
            if (name === "utf-32" && !multipleOfFour) continue;
            if (EBCDIC_DBCS_NAMES.has(name) && !hasShift) continue;
            if (!includeSingleByte && candidate.encoding instanceof SingleByteEncoding) continue;
            let text: string;
            try {
                text = candidate.encoding.getString(bytesArray);
            } catch {
                continue;
            }
            if (text.length === 0) continue;
            const stats = analyze(text);
            let score = scoreEncoding(candidate, stats, text);
            if (name === "utf-7") score += 30;
            const confidence = Math.max(0.01, Math.min(0.99, score / 140));
            results.push(makeResult(candidate, confidence));
        }
        const filtered = minConfidence > 0 ? results.filter((result) => result.confidence >= minConfidence) : results;
        sortResults(filtered);
        return filtered.slice(0, limit);
    }

    /**
     * 识别最可能的编码。
     * @param bytes 待识别的字节数组。
     * @param options 识别选项。
     * @returns 最可能的编码识别结果；没有候选时返回 null。
     */
    public static detect(bytes: Uint8Array, options: EncodingDetectOptions = {}): EncodingDetectionResult | null {
        const results = EncodingDetector.detectAll(bytes, { ...options, limit: 1 });
        return results.length > 0 ? results[0] : null;
    }

    /**
     * 获取按置信度排序的候选结果。
     * @returns 候选识别结果列表。
     */
    public get candidates(): EncodingDetectionResult[] {
        return EncodingDetector.detectAll(this.#bytes, this.#options);
    }

    /**
     * 获取最可能的编码识别结果。
     * @returns 最可能的识别结果或 null。
     */
    public get best(): EncodingDetectionResult | null {
        return EncodingDetector.detect(this.#bytes, this.#options);
    }
}

/**
 * 识别字节序列最可能的编码。
 * @param bytes 待识别的字节数组。
 * @param options 识别选项。
 * @returns 识别结果或 null。
 */
export function detectEncoding(bytes: Uint8Array, options: EncodingDetectOptions = {}): EncodingDetectionResult | null {
    return EncodingDetector.detect(bytes, options);
}

/**
 * 获取按置信度排序的编码识别候选。
 * @param bytes 待识别的字节数组。
 * @param options 识别选项。
 * @returns 候选识别结果列表。
 */
export function detectEncodings(bytes: Uint8Array, options: EncodingDetectOptions = {}): EncodingDetectionResult[] {
    return EncodingDetector.detectAll(bytes, options);
}
