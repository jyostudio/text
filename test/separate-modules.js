import StringBuilder from '../dist/string-builder.js';
import Encoding from '../dist/encoding.js';
import ASCIIEncoding from '../dist/ascii-encoding.js';
import UTF8Encoding from '../dist/utf8-encoding.js';
import UnicodeEncoding from '../dist/unicode-encoding.js';
import UTF32Encoding from '../dist/utf32-encoding.js';
import UTF7Encoding from '../dist/utf7-encoding.js';
import GB18030Encoding from '../dist/gb18030-encoding.js';
import GBKEncoding from '../dist/gbk-encoding.js';
import GB2312Encoding from '../dist/gb2312-encoding.js';
import Big5Encoding from '../dist/big5-encoding.js';
import ShiftJISEncoding from '../dist/shift-jis-encoding.js';
import EUCJPEncoding from '../dist/euc-jp-encoding.js';
import ISO2022JPEncoding from '../dist/iso-2022-jp-encoding.js';
import EUCKREncoding from '../dist/euc-kr-encoding.js';
import HZGB2312Encoding from '../dist/hz-gb2312-encoding.js';
import ISO2022KREncoding from '../dist/iso-2022-kr-encoding.js';
import { SingleByteEncoding } from '../dist/sbcs-encodings.js';
import EncodingInfo from '../dist/encoding-info.js';

export function runSeparateModulesTests(describe, it, expect) {
    describe('独立模块加载测试 (Separate Modules)', () => {
        it('StringBuilder 应能从独立文件加载并工作', () => {
            const sb = new StringBuilder("Test");
            expect(sb.toString()).toBe("Test");
            sb.append(" Works");
            expect(sb.toString()).toBe("Test Works");
        });

        it('Encoding 应能从独立文件加载', () => {
            expect(Encoding).toBeTruthy();
        });

        it('ASCIIEncoding 应能从独立文件加载并注册', () => {
            // Just importing the module should register it
            const ascii = Encoding.getEncoding("us-ascii");
            expect(ascii).toBeTruthy();
            expect(ascii instanceof ASCIIEncoding).toBe(true);
            expect(ascii.webName).toBe("us-ascii");
        });
        
        it('UTF8Encoding 应能从独立文件加载并注册', () => {
            const utf8 = Encoding.getEncoding("utf-8");
            expect(utf8).toBeTruthy();
            expect(utf8 instanceof UTF8Encoding).toBe(true);
            expect(utf8.webName).toBe("utf-8");
        });

        it('UnicodeEncoding 应能从独立文件加载并注册', () => {
            const unicode = Encoding.getEncoding("utf-16");
            expect(unicode).toBeTruthy();
            expect(unicode instanceof UnicodeEncoding).toBe(true);
            expect(unicode.webName).toBe("utf-16");
        });

        it('UTF32Encoding 应能从独立文件加载并注册', () => {
            const utf32 = Encoding.getEncoding("utf-32");
            expect(utf32).toBeTruthy();
            expect(utf32 instanceof UTF32Encoding).toBe(true);
            expect(utf32.webName).toBe("utf-32");
        });

        it('UTF7Encoding 应能从独立文件加载并注册', () => {
            const utf7 = Encoding.getEncoding("utf-7");
            expect(utf7).toBeTruthy();
            expect(utf7 instanceof UTF7Encoding).toBe(true);
            expect(utf7.webName).toBe("utf-7");
            expect(utf7.codePage).toBe(65000);
        });

        it('CJK 编码应能从独立文件加载并注册', () => {
            expect(Encoding.getEncoding("gb18030") instanceof GB18030Encoding).toBe(true);
            expect(Encoding.getEncoding("gbk") instanceof GBKEncoding).toBe(true);
            expect(Encoding.getEncoding("gb2312") instanceof GB2312Encoding).toBe(true);
            expect(Encoding.getEncoding(936) instanceof GBKEncoding).toBe(true);
            expect(Encoding.getEncoding(20936) instanceof GB2312Encoding).toBe(true);
            expect(Encoding.getEncoding("big5") instanceof Big5Encoding).toBe(true);
            expect(Encoding.getEncoding("shift_jis") instanceof ShiftJISEncoding).toBe(true);
            expect(Encoding.getEncoding("euc-jp") instanceof EUCJPEncoding).toBe(true);
            expect(Encoding.getEncoding("iso-2022-jp") instanceof ISO2022JPEncoding).toBe(true);
            expect(Encoding.getEncoding("euc-kr") instanceof EUCKREncoding).toBe(true);
            expect(Encoding.getEncoding("hz-gb-2312") instanceof HZGB2312Encoding).toBe(true);
            expect(Encoding.getEncoding("iso-2022-kr") instanceof ISO2022KREncoding).toBe(true);
            expect(Encoding.getEncoding("windows-1252") instanceof SingleByteEncoding).toBe(true);
            expect(Encoding.getEncoding(1251) instanceof SingleByteEncoding).toBe(true);
        });
        
        it('EncodingInfo 应能从独立文件加载', () => {
             expect(EncodingInfo).toBeTruthy();
        });

        it('不同模块间的交互应正常 (UTF8 -> ASCII)', () => {
            const utf8 = new UTF8Encoding();
            const ascii = new ASCIIEncoding();
            const str = "Hello";
            const bytes = utf8.getBytes(str);
            const decoded = ascii.getString(bytes);
            expect(decoded).toBe("Hello");
        });
    });
}
