# @jyostudio/text

提供了强大的文本处理能力，包括 `StringBuilder` 和 .NET 兼容的代码页/Unicode 编码支持，零运行时外部编码依赖。

## 支持范围与分级

当前共登记 **157 个代码页标识符**：

- **154 个 .NET 官方代码页 ID**（与原 154 个唯一下载 ID 清单一致）
- **3 个本项目扩展代码页**（用于区分原本被合并的经典编码）：
  - `951` `big5-hkscs`：Big5-HKSCS（Python `big5hkscs` 表）
  - `952` `big5-classic`：经典 Big5（Python `big5` 表，不含 CP950/HKSCS 扩展）
  - `953` `shift-jis-strict`：严格 Shift_JIS（Python `shift_jis` 表，不含 CP932 扩展）

其中 **146 个真实现**（143 个 .NET 官方 ID + 3 个扩展），**11 个 .NET 官方 ID 明确标记为不支持**：这些编码仅保留登记与元数据，调用 `getByteCount` / `getBytes` / `getCharCount` / `getString` 会抛出 `UnsupportedEncodingError`（`name === "NotSupportedError"`），不会静默复用其他编码的表，也不会返回 Latin-1 结果。

### 明确不支持的代码页（11 个）

| codePage | webName | 说明 |
| --- | --- | --- |
| 20000 | `x-Chinese_CNS` | 缺少权威 CNS 独立映射表（EUC-TW `51950` 为真实现，但不再复用） |
| 20001 | `x-cp20001` | Chinese Traditional (TCA)，缺少权威表 |
| 20003 | `x-cp20003` | Chinese Traditional (IBM5550)，缺少权威表 |
| 20004 | `x-cp20004` | Chinese Traditional (TeleText)，缺少权威表 |
| 20005 | `x-cp20005` | Chinese Traditional (Wang)，缺少权威表 |
| 20261 | `x-cp20261` | T.61，缺少权威单字节表（不再退化为 Latin-1） |
| 20269 | `x-cp20269` | ISO 6937 Non-Spacing Accent，缺少权威单字节表（不再退化为 Latin-1） |
| 20833 | `x-EBCDIC-KoreanExtended` | IBM EBCDIC Korean Extended，缺少权威表（不再复用 50933） |
| 29001 | `x-Europa` | Europa 3，缺少权威单字节表（不再退化为 Latin-1） |
| 50229 | `iso-2022-tw` | 缺少权威映射（不再复用 50227） |
| 50936 | `x-ebcdic-chinese` | Chinese Simplified (EBCDIC)，缺少权威表（不再复用 50935） |

`us-ascii`、UTF-7/8/16/32、GB2312/GBK/GB18030、HZ-GB-2312、Big5 家族、Shift_JIS 家族、EUC-JP 家族、ISO-2022-JP 三个变体、EUC-KR/CP949/Wansung、ISO-2022-KR、EUC-TW `51950`、ISO-2022-CN `50227`、Mac CJK、Johab、EBCDIC DBCS `50930/50931/50933/50935/50937/50939`、Big5-Eten `20002`，以及 Windows/DOS/ISO-8859/KOI8/Mac/EBCDIC/ISCII/IA5 单字节代码页均真实实现。

### 已知限制与实现说明

- **Big5 家族**（映射表由 Python 标准库生成）：
  - `950` / `big5`：CP950 为主映射（Python `cp950`），并在 CP950 未定义的槽位回退到 Big5-HKSCS（Python `big5hkscs`）以兼容 HKSCS 扩展；`€` → `A3 E1`，`①` → `C7 E9`，`Ê̄` → `88 62` 且可往返。
  - `951` / `big5-hkscs`：独立 Big5-HKSCS 表。
  - `952` / `big5-classic`：独立经典 Big5 表（不接受 CP950/HKSCS 扩展，例如 `€` 编码为 `?`）。
  - `20002` / `x_Chinese-Eten`：独立 Big5-Eten 表（Perl Encode `big5-eten` 生成）。
- **Shift_JIS / CP932**（Python 标准库生成）：
  - `932` / `shift_jis` 对应 Microsoft CP932 表（`①` → `87 40`）。
  - `953` / `shift-jis-strict` 对应严格 JIS X 0208 Shift_JIS 表（`①` 不可编码）。
- **EUC-KR / CP949**（Python 标准库生成）：
  - `949` / `euc-kr` 对应 CP949 表（含 UHC 扩展，`똠` → `8C 63`）。
  - `51949` / `euc-kr-strict` 与 `20949` / `x-cp20949` 使用严格 EUC-KR（KS X 1001）表，不接受也不产生 CP949 扩展；`똠` 编码为 `?`。
- **EUC-JP**：
  - `51932` / `euc-jp`：JIS X 0208 + JIS X 0201 半角片假名（`8E`），不含 JIS X 0212（`8F` 序列非法）。
  - `20932` / `euc-jp-0212`：独立实现，额外支持 JIS X 0212（例如 `丂` → `8F B0 A1`）。
- **ISO-2022-JP 三个变体**（独立实例/行为，`webName` 分别为 `iso-2022-jp`、`csISO2022JP`、`iso-2022-jp-so-si`）：
  - `50220`：不允许半角片假名，编码为 `?`，解码时对 `ESC ( I` 半角片假名报替换字符。
  - `50221`：允许 `ESC ( I` 指定的 JIS X 0201 半角片假名。
  - `50222`：编码用 `SO`/`SI` 切换半角片假名；解码同时接受 `SO`/`SI` 与 `ESC ( I`。
- **ISO-2022-CN `50227`**：实现 GB2312 与 CNS 11643 第 1 平面锁定切换（`x-cp50227`）；不支持 CNS 第 2 平面/ISO-2022-CN-EXT，不支持的代码页 `50229` 会抛错。
- **EBCDIC DBCS**：`50930/50931/50933/50935/50937/50939` 分别由 ICU `ibm-930/931/933/935/937/939` 表生成；ICU 将 `ibm-931` 规范化为 `ibm-939`，因此 `50931` 与 `50939` 的映射表一致但为独立实例。
- **单字节代码页**：
  - `708`（ASMO-708）与 `28596`（ISO-8859-6）为独立登记/实例；按 Python/iconv 对照，两者字节映射表一致。
  - `38598`（ISO-8859-8-I）与 `28598`（ISO-8859-8）映射相同但为独立实例，保留各自 `codePage`/`webName`。
  - `51936`（`euc-cn`）与 `20936`（`gb2312`）映射相同但为独立实例。
- **多码点映射**：Big5/Big5-HKSCS 的 4 个组合字符槽以及 MacJapanese/MacChineseSimplified/MacChineseTraditional/MacKorean 的多码点槽（共 913 个）支持最长匹配序列编码，例如 CP950 `Ê̄` → `88 62`、MacKorean `「\uF87F` → `A1 41`，编码后可无损解码。
- **注册表 API**：
  - `Encoding.getEncoding(0)` 返回默认编码 UTF-8（65001）。
  - 名称查找不区分大小写（包括 `x_Chinese-Eten`、`x-Chinese_CNS` 等混合大小写 webName）。
  - `EncodingInfo.names` 每次返回副本，不暴露内部数组；构造时也会复制传入数组。
  - `Encoding.registerEncoding` 会使编码识别器候选缓存失效。
- **编码识别器**：对合法非 ASCII UTF-8 优先识别；普通 ASCII 文本即使包含 ESC/ANSI 控制序列或 `+...-` 片段也不会被误判；UTF-7 仅在存在合法移位序列签名时参与候选；支持 `minConfidence` 过滤。

## 安装

### Node.js

```bash
npm install @jyostudio/text
```

### 浏览器 (ES Modules)

```html
<script type="importmap">
  {
    "imports": {
      "@jyostudio/text": "https://unpkg.com/@jyostudio/text/dist/index.js"
    }
  }
</script>
```

## 完整用法 (推荐)

直接引用主入口文件，包含所有功能。

```javascript
import { StringBuilder, Encoding } from "@jyostudio/text";

// 使用 StringBuilder
const sb = new StringBuilder("Hello");
sb.append(" World");
console.log(sb.toString()); // "Hello World"

// 使用 Encoding
const utf8 = Encoding.utf8;
const bytes = utf8.getBytes("你好");
console.log(bytes);

// 识别编码
import { detectEncoding, detectEncodings, EncodingDetector } from "@jyostudio/text";
const result = detectEncoding(bytes);
console.log(result?.webName, result?.confidence); // "utf-8" 0.99
console.log(result?.encoding.getString(bytes));   // "你好"

const candidates = detectEncodings(bytes, { limit: 5 });
const best = new EncodingDetector(bytes).best;

// 多码点映射示例
const cp950 = Encoding.getEncoding(950);
cp950.getBytes("Ê̄");                 // Uint8Array [0x88, 0x62]
cp950.getString(new Uint8Array([0x88, 0x62])); // "Ê̄"

// 明确不支持的代码页会抛出 UnsupportedEncodingError（name 为 NotSupportedError）
import { UnsupportedEncodingError } from "@jyostudio/text";
try {
    Encoding.getEncoding(20001).getBytes("中文");
} catch (error) {
    console.log(error instanceof UnsupportedEncodingError); // true
}
```

## 按需引用 (独立模块)

为了减小体积，您可以只引用需要的功能模块。构建产物位于 `dist/` 目录下；每个源码模块都有对应的 JS 与 `.d.ts` 声明文件，主入口与按需入口均兼容 NodeNext ESM（相对导入带 `.js` 扩展名）。

### 1. 单独使用 StringBuilder

`StringBuilder` 是完全独立的模块。

```javascript
import StringBuilder from "@jyostudio/text/dist/string-builder.js";

const sb = new StringBuilder();
sb.appendLine("Line 1");
```

### 2. 单独使用 Encoding

`Encoding` 系统采用注册机制。您需要引入基础的 `Encoding` 类，然后引入您需要的具体编码实现（如 `ascii-encoding.js`）。具体编码文件被引入时会自动注册到 `Encoding` 系统中。

**注意**：`ascii-encoding.js` 等文件依赖于 `encoding.js` 和 `encoding-info.js`。在使用模块加载器（如 Webpack 或原生 ES Modules）时，这些依赖会自动处理。

```javascript
// 1. 引入基础 Encoding 类
import Encoding from "@jyostudio/text/dist/encoding.js";

// 2. 引入需要的编码实现 (副作用导入，用于注册编码)
import "@jyostudio/text/dist/ascii-encoding.js";
import "@jyostudio/text/dist/utf8-encoding.js";

// 3. 使用
const ascii = Encoding.getEncoding("us-ascii");
const bytes = ascii.getBytes("Hello");
```

### 浏览器中使用独立模块

如果您直接在浏览器中使用独立文件，请确保正确配置 `importmap` 以解析模块间的依赖关系。

```html
<script type="importmap">
  {
    "imports": {
      "@jyostudio/text/dist/": "https://unpkg.com/@jyostudio/text/dist/"
    }
  }
</script>

<script type="module">
  import StringBuilder from "@jyostudio/text/dist/string-builder.js";
  import Encoding from "@jyostudio/text/dist/encoding.js";
  import "@jyostudio/text/dist/utf8-encoding.js";

  const sb = new StringBuilder("Test");
  const utf8 = Encoding.getEncoding("utf-8");
</script>
```

## 测试与构建

```bash
npm run build   # esbuild 输出全部 JS 入口 + tsc 生成 1:1 的 .d.ts
npm test        # node --test test/algorithms.test.mjs
```

测试包含与 Python 标准库对照的固定参考向量、多码点映射往返、别名大小写回归、`getEncoding(0)`、编码识别误判回归、`EncodingInfo.names` 不可变性、注册后识别器缓存失效，以及 157 个登记代码页的元数据/支持状态校验。

## 许可证

MIT License

Copyright (c) 2025 nivk

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
