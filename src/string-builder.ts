import List from "@jyostudio/list";
import overload from "@jyostudio/overload";

/**
 * 表示可变字符字符串。
 */
export default class StringBuilder {
    /**
     * [私有]构造函数的重载实现。
     */
    private static readonly constructorOverload = overload()
        .add([], function (this: StringBuilder): StringBuilder {
            return StringBuilder.constructorOverload.call(this, "", 0, 0);
        })
        .add([Number], function (this: StringBuilder, maxCapacity: number): StringBuilder {
            if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
                throw new RangeError("容量必须大于 0。");
            }

            this.#maxCapacity = maxCapacity;
            return StringBuilder.constructorOverload.call(this, "", 0, 0);
        })
        .add([String], function (this: StringBuilder, value: string): StringBuilder {
            return StringBuilder.constructorOverload.call(this, value, 0, value.length);
        })
        .add([String, Number, Number], function (this: StringBuilder, value: string, startIndex: number, length: number): StringBuilder {
            if (!Number.isInteger(startIndex) || !Number.isInteger(length) || startIndex < 0 || length < 0 || startIndex + length > value.length) {
                throw new RangeError("“startIndex”加“length”超出范围。");
            }

            const data = new Uint16Array(length);
            for (let i = 0; i < length; i++) {
                data[i] = value.charCodeAt(startIndex + i);
            }
            this.#data = data;
            this.#length = length;
            return this.#initProxy();
        })
        .compile();

    /**
     * [私有]设置长度的重载实现。
     */
    private static readonly setLengthOverload = overload([Number], function (this: StringBuilder, value: number): void {
        if (!Number.isInteger(value) || value < 0 || value > this.#maxCapacity) {
            throw new RangeError("长度超出范围。");
        }

        if (value > this.#length) {
            this.#ensureCapacity(value);
            this.#data.fill(0, this.#length, value);
        }
        this.#length = value;
    }).compile();

    /**
     * [私有]判断值是否为字符串数组或字符串 List。
     * @param value 待判断的值。
     * @returns 是否为可追加/插入的字符序列。
     */
    static #isStringList(value: unknown): value is string[] | List<String> {
        return Array.isArray(value) || (value instanceof List && value.getInnerType() === String);
    }

    /**
     * [私有]按 UTF-16 码元存储字符的缓冲区。
     */
    #data: Uint16Array = new Uint16Array(0);

    /**
     * [私有]当前字符数量（UTF-16 码元）。
     */
    #length: number = 0;

    /**
     * [私有]StringBuilder 实例的最大容量。
     */
    #maxCapacity: number = 2147483647;

    /**
     * [私有]用于索引访问的代理对象。
     */
    #proxy: StringBuilder | null = null;

    /**
     * 键值对，允许通过索引访问字符。
     */
    [key: number]: string;

    /**
     * 获取此实例的最大容量。
     * @returns 此实例可容纳的最大字符数。
     */
    public get maxCapacity(): number {
        return this.#maxCapacity;
    }

    /**
     * 获取当前 StringBuilder 对象的长度。
     * @returns 此实例当前的字符数。
     */
    public get length(): number {
        return this.#length;
    }

    /**
     * 设置当前 StringBuilder 对象的长度。
     * @param value 此实例新的字符数。
     */
    public set length(value: number) {
        StringBuilder.setLengthOverload.call(this, value);
    }

    /**
     * 初始化 StringBuilder 类的新实例。
     */
    public constructor();

    /**
     * 初始化 StringBuilder 类的新实例，该类可增长到指定的最大容量。
     * @param maxCapacity 当前字符串可包含的最大字符数。
     */
    public constructor(maxCapacity: number);

    /**
     * 使用指定的字符串初始化 StringBuilder 类的新实例。
     * @param value 用于初始化实例值的字符串。
     */
    public constructor(value: string);

    /**
     * 从指定的子字符串初始化 StringBuilder 类的新实例。
     * @param value 字符串包含用于初始化此实例值的子字符串。
     * @param startIndex value 中子字符串开始的位置。
     * @param length 子字符串中的字符数。
     */
    public constructor(value: string, startIndex: number, length: number);

    public constructor(...params: any) {
        Object.defineProperties(this, {
            length: {
                get: () => this.#length,
                set: (value: number) => StringBuilder.setLengthOverload.call(this, value)
            }
        });

        if (new.target !== StringBuilder) {
            throw new Error("不能从 StringBuilder 类继承。");
        }

        return StringBuilder.constructorOverload.apply(this, params);
    }

    /**
     * [私有]获取对外的代理实例。
     * @returns 代理实例（未创建代理时返回自身）。
     */
    #self(): StringBuilder {
        return this.#proxy ?? this;
    }

    /**
     * [私有]确保缓冲区能容纳指定数量的码元。
     * @param required 需要的码元数量。
     */
    #ensureCapacity(required: number): void {
        if (required > this.#maxCapacity) {
            throw new RangeError("容量超出范围。");
        }
        if (required <= this.#data.length) {
            return;
        }

        let capacity = this.#data.length;
        if (capacity < 16) {
            capacity = Math.min(this.#maxCapacity, 16);
        }
        while (capacity < required) {
            capacity = Math.min(this.#maxCapacity, capacity * 2);
            if (capacity >= required) {
                break;
            }
        }

        const next = new Uint16Array(Math.min(this.#maxCapacity, Math.max(required, capacity)));
        next.set(this.#data.subarray(0, this.#length));
        this.#data = next;
    }

    /**
     * [私有]将指定码元范围转换为字符串。
     * @param startIndex 起始位置。
     * @param length 码元数量。
     * @returns 转换后的字符串。
     */
    #rangeToString(startIndex: number, length: number): string {
        const end = startIndex + length;
        const data = this.#data;
        let result = "";
        for (let i = startIndex; i < end; i += 4096) {
            const chunkEnd = Math.min(i + 4096, end);
            result += String.fromCharCode.apply(null, data.subarray(i, chunkEnd) as any);
        }
        return result;
    }

    /**
     * [私有]追加字符子序列。
     * @param value 字符序列。
     * @param startIndex 起始位置。
     * @param count 字符数。
     * @returns 完成追加操作后对此实例的引用。
     */
    #appendChars(value: ArrayLike<string | null>, startIndex: number, count: number): StringBuilder {
        if (!Number.isInteger(startIndex) || !Number.isInteger(count) || startIndex < 0 || count < 0 || startIndex + count > value.length) {
            throw new RangeError("索引或数量超出范围。");
        }

        for (let i = 0; i < count; i++) {
            const char = value[startIndex + i];
            if (typeof char !== "string") {
                throw new TypeError("值必须是一个字符。");
            }

            if (char.length !== 1) {
                throw new RangeError("值必须是一个字符。");
            }
        }

        this.#ensureCapacity(this.#length + count);
        const data = this.#data;
        let pos = this.#length;
        const end = startIndex + count;
        for (let i = startIndex; i < end; i++) {
            data[pos++] = (value[i] as string).charCodeAt(0);
        }
        this.#length = pos;
        return this.#self();
    }

    /**
     * [私有]追加字符串。
     * @param value 要追加的字符串。
     * @returns 完成追加操作后对此实例的引用。
     */
    #appendText(value: string): StringBuilder {
        this.#ensureCapacity(this.#length + value.length);
        const data = this.#data;
        let pos = this.#length;
        for (let i = 0; i < value.length; i++) {
            data[pos++] = value.charCodeAt(i);
        }
        this.#length = pos;
        return this.#self();
    }

    /**
     * [私有]重复追加字符串。
     * @param value 要追加的字符串。
     * @param repeatCount 重复次数。
     * @returns 完成追加操作后对此实例的引用。
     */
    #appendRepeated(value: string, repeatCount: number): StringBuilder {
        if (!Number.isInteger(repeatCount) || repeatCount < 0) {
            throw new RangeError("“repeatCount”超出范围。");
        }

        const total = value.length * repeatCount;
        this.#ensureCapacity(this.#length + total);
        const data = this.#data;
        let pos = this.#length;
        for (let r = 0; r < repeatCount; r++) {
            for (let i = 0; i < value.length; i++) {
                data[pos++] = value.charCodeAt(i);
            }
        }
        this.#length = pos;
        return this.#self();
    }

    /**
     * [私有]追加文本与行终止符。
     * @param value 要追加的文本。
     * @returns 完成追加操作后对此实例的引用。
     */
    #appendLineText(value: string): StringBuilder {
        this.#ensureCapacity(this.#length + value.length + 2);
        const data = this.#data;
        let pos = this.#length;
        for (let i = 0; i < value.length; i++) {
            data[pos++] = value.charCodeAt(i);
        }
        data[pos++] = 0x0D;
        data[pos++] = 0x0A;
        this.#length = pos;
        return this.#self();
    }

    /**
     * [私有]插入字符子序列。
     * @param index 插入位置。
     * @param value 字符序列。
     * @param startIndex value 中的起始位置。
     * @param count 字符数。
     * @returns 完成插入操作后对此实例的引用。
     */
    #insertChars(index: number, value: ArrayLike<string | null>, startIndex: number, count: number): StringBuilder {
        if (!Number.isInteger(index) || index < 0 || index > this.length) {
            throw new RangeError("索引超出范围。");
        }

        if (!Number.isInteger(startIndex) || !Number.isInteger(count) || startIndex < 0 || count < 0 || startIndex + count > value.length) {
            throw new RangeError("索引或数量超出范围。");
        }

        for (let i = 0; i < count; i++) {
            const char = value[startIndex + i];
            if (typeof char !== "string") {
                throw new TypeError("值必须是一个字符。");
            }

            if (char.length !== 1) {
                throw new RangeError("值必须是一个字符。");
            }
        }

        if (count === 0) {
            return this.#self();
        }

        this.#ensureCapacity(this.#length + count);
        const data = this.#data;
        data.copyWithin(index + count, index, this.#length);
        for (let i = 0; i < count; i++) {
            data[index + i] = (value[startIndex + i] as string).charCodeAt(0);
        }
        this.#length += count;
        return this.#self();
    }

    /**
     * [私有]插入字符串。
     * @param index 插入位置。
     * @param value 要插入的字符串。
     * @returns 完成插入操作后对此实例的引用。
     */
    #insertText(index: number, value: string): StringBuilder {
        if (!Number.isInteger(index) || index < 0 || index > this.length) {
            throw new RangeError("索引超出范围。");
        }

        if (value.length === 0) {
            return this.#self();
        }

        this.#ensureCapacity(this.#length + value.length);
        const data = this.#data;
        data.copyWithin(index + value.length, index, this.#length);
        for (let i = 0; i < value.length; i++) {
            data[index + i] = value.charCodeAt(i);
        }
        this.#length += value.length;
        return this.#self();
    }

    /**
     * [私有]重复插入字符串。
     * @param index 插入位置。
     * @param value 要插入的字符串。
     * @param repeatCount 重复次数。
     * @returns 完成插入操作后对此实例的引用。
     */
    #insertRepeated(index: number, value: string, repeatCount: number): StringBuilder {
        if (!Number.isInteger(repeatCount) || repeatCount < 0) {
            throw new RangeError("“repeatCount”超出范围。");
        }

        if (!Number.isInteger(index) || index < 0 || index > this.length) {
            throw new RangeError("索引超出范围。");
        }

        const total = value.length * repeatCount;
        if (total === 0) {
            return this.#self();
        }

        this.#ensureCapacity(this.#length + total);
        const data = this.#data;
        data.copyWithin(index + total, index, this.#length);
        let pos = index;
        for (let r = 0; r < repeatCount; r++) {
            for (let i = 0; i < value.length; i++) {
                data[pos++] = value.charCodeAt(i);
            }
        }
        this.#length += total;
        return this.#self();
    }

    /**
     * [私有]替换指定范围内的字符。
     * @param oldValue 要替换的字符。
     * @param newValue 替换后的字符。
     * @param startIndex 起始位置。
     * @param count 字符数。
     * @returns 完成替换操作后对此实例的引用。
     */
    #replaceRange(oldValue: string, newValue: string, startIndex: number, count: number): StringBuilder {
        if (oldValue === null || oldValue.length !== 1) {
            throw new RangeError("“oldValue”必须是一个字符。");
        }

        if (newValue === null || newValue.length !== 1) {
            throw new RangeError("“newValue”必须是一个字符。");
        }

        if (!Number.isInteger(startIndex) || !Number.isInteger(count) || startIndex < 0 || count < 0 || startIndex + count > this.#length) {
            throw new RangeError("“startIndex”加“count”超出范围。");
        }

        const data = this.#data;
        const oldCode = oldValue.charCodeAt(0);
        const newCode = newValue.charCodeAt(0);
        const end = startIndex + count;
        for (let i = startIndex; i < end; i++) {
            if (data[i] === oldCode) {
                data[i] = newCode;
            }
        }
        return this.#self();
    }

    /**
     * [私有]初始化代理对象以支持索引访问。
     * @returns 代理对象。
     */
    #initProxy(): StringBuilder {
        const boundMethods = new Map<PropertyKey, { original: Function; bound: Function }>();
        return this.#proxy = new Proxy(this, {
            get: (target, prop) => {
                if (typeof prop === "string" && /^(0|[1-9][0-9]*)$/.test(prop)) {
                    const index = Number(prop);
                    return index < this.#length ? String.fromCharCode(this.#data[index]) : undefined;
                }

                const value = (this as any)[prop];
                if (typeof value !== "function") {
                    return value;
                }

                const cached = boundMethods.get(prop);
                if (cached !== undefined && cached.original === value) {
                    return cached.bound;
                }

                const bound = value.bind(this);
                boundMethods.set(prop, { original: value, bound });
                return bound;
            },
            set: (target, prop, value) => {
                if (typeof prop === "string" && /^-?(0|[1-9][0-9]*)$/.test(prop)) {
                    const num = Number(prop);

                    if (num < 0) {
                        throw new RangeError("索引超出范围。");
                    }

                    if (num >= this.length) {
                        throw new RangeError("索引超出范围。");
                    }

                    if (typeof value !== "string") {
                        throw new TypeError("值必须是 String 类型。");
                    }

                    if (value.length !== 1) {
                        throw new RangeError("值必须是一个字符。");
                    }

                    if (num >= this.maxCapacity) {
                        throw new RangeError("容量超出范围。");
                    }

                    this.#data[num] = value.charCodeAt(0);
                } else {
                    (this as any)[prop] = value;
                }

                return true;
            },
        });
    }

    /**
     * 实现迭代器接口。
     * @returns 字符迭代器。
     */
    *[Symbol.iterator](): Iterator<string> {
        for (let i = 0; i < this.#length; i++) {
            yield String.fromCharCode(this.#data[i]);
        }
    }

    /**
     * [私有]追加内容的重载实现。
     */
    private static readonly appendOverload = overload()
        .add([Boolean], function (this: StringBuilder, value: boolean): StringBuilder {
            return this.#appendText(value ? "True" : "False");
        })
        .add([String], function (this: StringBuilder, value: string): StringBuilder {
            if (value === null) {
                return this.#self();
            }
            return this.#appendText(value);
        })
        .add([String, Number], function (this: StringBuilder, value: string, repeatCount: number): StringBuilder {
            if (value === null) {
                return this.#appendRepeated("", repeatCount);
            }
            return this.#appendRepeated(value, repeatCount);
        })
        .add([String, Number, Number], function (this: StringBuilder, value: string, startIndex: number, count: number): StringBuilder {
            if (value === null) {
                return this.#appendChars([], 0, 0);
            }
            if (!Number.isInteger(startIndex) || !Number.isInteger(count) || startIndex < 0 || count < 0 || startIndex + count > value.length) {
                throw new RangeError("索引或数量超出范围。");
            }

            return this.#appendText(value.substring(startIndex, startIndex + count));
        })
        .add([Number], function (this: StringBuilder, value: number): StringBuilder {
            return this.#appendText("" + value);
        })
        .add([Object], function (this: StringBuilder, value: {} | null): StringBuilder {
            if (value === null) {
                return this.#self();
            }

            return this.#appendText(value.toString());
        })
        .compile();

    /**
     * 向此实例追加指定的布尔值的字符串表示形式。
     * @param value 要追加的布尔值。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: boolean): StringBuilder;
    /**
     * 向此实例追加指定字符串的副本。
     * @param value 要追加的字符串。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: string): StringBuilder;
    /**
     * 向此实例追加 Unicode 字符的字符串表示形式指定数目的副本。
     * @param value 要追加的字符。
     * @param repeatCount 要追加 value 的次数。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: string, repeatCount: number): StringBuilder;
    /**
     * 向此实例追加指定子字符串的副本。
     * @param value 包含要追加的子字符串的字符串。
     * @param startIndex value 中子字符串开始的位置。
     * @param count 要追加的 value 中的字符数。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: string, startIndex: number, count: number): StringBuilder;
    /**
     * 向此实例追加指定数组中的 Unicode 字符的字符串表示形式。
     * @param value 要追加的字符数组。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: string[] | List<String>): StringBuilder;
    /**
     * 向此实例追加指定的 Unicode 字符子数组的字符串表示形式。
     * @param value 字符数组。
     * @param startIndex value 中的起始位置。
     * @param charCount 要追加的字符数。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: string[] | List<String>, startIndex: number, charCount: number): StringBuilder;
    /**
     * 向此实例追加整数的字符串表示形式。
     * @param value 要追加的值。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: number): StringBuilder;
    /**
     * 向此实例追加指定对象的字符串表示形式。
     * @param value 要追加的对象。
     * @returns 完成追加操作后对此实例的引用。
     */
    public append(value: object): StringBuilder;
    public append(...params: any): StringBuilder {
        if (params.length === 1) {
            const value = params[0];
            if (typeof value === "string") {
                return this.#appendText(value);
            }
            if (typeof value === "number") {
                return this.#appendText("" + value);
            }
            if (typeof value === "boolean") {
                return this.#appendText(value ? "True" : "False");
            }
            if (StringBuilder.#isStringList(value)) {
                return this.#appendChars(value, 0, value.length);
            }
        } else if (params.length === 2 && typeof params[0] === "string" && typeof params[1] === "number") {
            return this.#appendRepeated(params[0], params[1]);
        } else if (params.length === 3) {
            if (typeof params[0] === "string" && typeof params[1] === "number" && typeof params[2] === "number") {
                const value = params[0];
                const startIndex = params[1];
                const count = params[2];
                if (!Number.isInteger(startIndex) || !Number.isInteger(count) || startIndex < 0 || count < 0 || startIndex + count > value.length) {
                    throw new RangeError("索引或数量超出范围。");
                }
                return this.#appendText(value.substring(startIndex, startIndex + count));
            }
            if (StringBuilder.#isStringList(params[0])) {
                return this.#appendChars(params[0], params[1], params[2]);
            }
        }
        return StringBuilder.appendOverload.apply(this, params);
    }

    /**
     * [私有]追加换行符的重载实现。
     */
    private static readonly appendLineOverload = overload()
        .add([], function (this: StringBuilder): StringBuilder {
            return this.#appendChars(["\r", "\n"], 0, 2);
        })
        .add([String], function (this: StringBuilder, value: string): StringBuilder {
            if (value === null) {
                return this.#appendChars(["\r", "\n"], 0, 2);
            }
            return this.#appendLineText(value);
        })
        .compile();

    /**
     * 将默认的行终止符追加到当前 StringBuilder 对象的末尾。
     * @returns 完成追加操作后对此实例的引用。
     */
    public appendLine(): StringBuilder;

    /**
     * 将后面跟有默认行终止符的指定字符串的副本追加到当前 StringBuilder 对象的末尾。
     * @param value 要追加的字符串。
     * @returns 完成追加操作后对此实例的引用。
     */
    public appendLine(value: string): StringBuilder;

    public appendLine(...params: any): StringBuilder {
        if (params.length === 0) {
            return this.#appendChars(["\r", "\n"], 0, 2);
        }
        if (params.length === 1 && typeof params[0] === "string") {
            return this.#appendLineText(params[0]);
        }
        return StringBuilder.appendLineOverload.apply(this, params);
    }

    /**
     * [私有]清空内容的重载实现。
     */
    private static readonly clearOverload = overload([], function (this: StringBuilder): StringBuilder {
        this.#length = 0;
        return this.#self();
    }).compile();

    /**
     * 从当前 StringBuilder 实例中移除所有字符。
     * @returns 其 StringBuilder.Length 为 0（零）的对象。
     */
    public clear(): StringBuilder {
        return StringBuilder.clearOverload.apply(this, []);
    }

    /**
     * [私有]复制字符到目标数组的重载实现。
     */
    private static readonly copyToOverload = overload([Number, Array, Number, Number], function (this: StringBuilder, sourceIndex: number, destination: string[], destinationIndex: number, count: number): void {
        if (!Number.isInteger(sourceIndex) || !Number.isInteger(destinationIndex) || !Number.isInteger(count) || sourceIndex < 0 || destinationIndex < 0 || count < 0 || sourceIndex + count > this.length) {
            throw new RangeError("索引或数量超出范围。");
        }

        if (destinationIndex + count > destination.length) {
            throw new RangeError("目标数组长度不足。");
        }

        for (let i = 0; i < count; i++) {
            destination[destinationIndex + i] = String.fromCharCode(this.#data[sourceIndex + i]);
        }
    }).compile();

    /**
     * 将此实例的指定段中的字符复制到目标数组的指定段中。
     * @param sourceIndex 此实例中开始复制字符的位置。索引是从零开始的。
     * @param destination 要将字符复制到的目标数组。
     * @param destinationIndex destination 中将从其开始复制字符的起始位置。索引是从零开始的。
     * @param count 要复制的字符数。
     */
    public copyTo(sourceIndex: number, destination: string[], destinationIndex: number, count: number): void {
        return StringBuilder.copyToOverload.apply(this, [sourceIndex, destination, destinationIndex, count]);
    }

    /**
     * [私有]插入内容的重载实现。
     */
    private static readonly insertOverload = overload()
        .add([Number, Boolean], function (this: StringBuilder, index: number, value: boolean): StringBuilder {
            return this.#insertText(index, value ? "True" : "False");
        })
        .add([Number, String], function (this: StringBuilder, index: number, value: string): StringBuilder {
            if (value === null) {
                return this.#insertChars(index, [], 0, 0);
            }
            return this.#insertText(index, value);
        })
        .add([Number, String, Number], function (this: StringBuilder, index: number, value: string, repeatCount: number): StringBuilder {
            if (value === null) {
                return this.#insertRepeated(index, "", repeatCount);
            }
            return this.#insertRepeated(index, value, repeatCount);
        })
        .add([Number, Number], function (this: StringBuilder, index: number, value: number): StringBuilder {
            return this.#insertText(index, "" + value);
        })
        .add([Number, Object], function (this: StringBuilder, index: number, value: {} | null): StringBuilder {
            if (value === null) {
                return this.#self();
            }

            return this.#insertText(index, value.toString());
        })
        .compile();

    /**
     * 向此实例的指定位置插入布尔值的字符串表示形式。
     * @param index 插入的位置。
     * @param value 要插入的布尔值。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: boolean): StringBuilder;
    /**
     * 向此实例的指定位置插入字符串的副本。
     * @param index 插入的位置。
     * @param value 要插入的字符串。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: string): StringBuilder;
    /**
     * 向此实例的指定位置插入字符串的指定数量的副本。
     * @param index 插入的位置。
     * @param value 要插入的字符串。
     * @param repeatCount 要插入的副本数。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: string, repeatCount: number): StringBuilder;
    /**
     * 向此实例的指定位置插入字符数组。
     * @param index 插入的位置。
     * @param value 要插入的字符数组。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: string[] | List<String>): StringBuilder;
    /**
     * 向此实例的指定位置插入字符子数组。
     * @param index 插入的位置。
     * @param value 字符数组。
     * @param startIndex value 中的起始位置。
     * @param charCount 要插入的字符数。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: string[] | List<String>, startIndex: number, charCount: number): StringBuilder;
    /**
     * 向此实例的指定位置插入数值的字符串表示形式。
     * @param index 插入的位置。
     * @param value 要插入的数值。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: number): StringBuilder;
    /**
     * 向此实例的指定位置插入对象的字符串表示形式。
     * @param index 插入的位置。
     * @param value 要插入的对象。
     * @returns 完成插入操作后对此实例的引用。
     */
    public insert(index: number, value: object): StringBuilder;
    public insert(...params: any): StringBuilder {
        if (params.length === 2) {
            const index = params[0];
            const value = params[1];
            if (typeof index === "number") {
                if (typeof value === "string") {
                    return this.#insertText(index, value);
                }
                if (typeof value === "number") {
                    return this.#insertText(index, "" + value);
                }
                if (typeof value === "boolean") {
                    return this.#insertText(index, value ? "True" : "False");
                }
                if (StringBuilder.#isStringList(value)) {
                    return this.#insertChars(index, value, 0, value.length);
                }
            }
        } else if (params.length === 3 && typeof params[0] === "number" && typeof params[1] === "string" && typeof params[2] === "number") {
            return this.#insertRepeated(params[0], params[1], params[2]);
        } else if (params.length === 4 && typeof params[0] === "number" && StringBuilder.#isStringList(params[1])) {
            return this.#insertChars(params[0], params[1], params[2], params[3]);
        }
        return StringBuilder.insertOverload.apply(this, params);
    }

    /**
     * [私有]移除指定范围字符的重载实现。
     */
    private static readonly removeOverload = overload([Number, Number], function (this: StringBuilder, startIndex: number, length: number): StringBuilder {
        if (!Number.isInteger(startIndex) || startIndex < 0) {
            throw new RangeError("“startIndex”超出范围。");
        }

        if (!Number.isInteger(length) || length < 0) {
            throw new RangeError("“length”超出范围。");
        }

        if (startIndex + length > this.length) {
            throw new RangeError("“startIndex”加“length”超出范围。");
        }

        this.#data.copyWithin(startIndex, startIndex + length, this.#length);
        this.#length -= length;
        return this.#self();
    }).compile();

    /**
     * 将指定范围的字符从此实例中移除。
     * @param startIndex 此实例中开始移除操作的从零开始的位置。
     * @param length 要删除的字符数。
     * @returns 切除操作完成后对此实例的引用。
     */
    public remove(startIndex: number, length: number): StringBuilder {
        return StringBuilder.removeOverload.apply(this, [startIndex, length]);
    }

    /**
     * [私有]替换字符的重载实现。
     */
    private static readonly replaceOverload = overload()
        .add([String, String], function (this: StringBuilder, oldValue: string, newValue: string): StringBuilder {
            return this.#replaceRange(oldValue, newValue, 0, this.length);
        })
        .add([String, String, Number, Number], function (this: StringBuilder, oldValue: string, newValue: string, startIndex: number, count: number): StringBuilder {
            return this.#replaceRange(oldValue, newValue, startIndex, count);
        })
        .compile();

    /**
     * 将此实例中出现的所有指定字符替换为其他指定字符。
     * @param oldValue 要替换的字符。
     * @param newValue 替换 oldValue 的字符。
     * @returns 对此实例的引用，其中 oldValue 的所有实例被 newValue 替换。
     */
    public replace(oldValue: string, newValue: string): StringBuilder;
    /**
     * 将此实例的子字符串中出现的所有指定字符替换为其他指定字符。
     * @param oldValue 要替换的字符。
     * @param newValue 替换 oldValue 的字符。
     * @param startIndex 此实例中子字符串开始的位置。
     * @param count 子字符串的长度。
     * @returns 对此实例的引用，其中从 startIndex 到 startIndex + count - 1 的范围内 oldValue 的所有实例被 newValue 替换。
     */
    public replace(oldValue: string, newValue: string, startIndex: number, count: number): StringBuilder;
    public replace(...params: any): StringBuilder {
        return StringBuilder.replaceOverload.apply(this, params);
    }

    /**
     * [私有]转换为字符串的重载实现。
     */
    private static readonly toStringOverload = overload()
        .add([], function (this: StringBuilder): string {
            return this.#rangeToString(0, this.#length);
        })
        .add([Number, Number], function (this: StringBuilder, startIndex: number, length: number): string {
            if (!Number.isInteger(startIndex) || startIndex < 0) {
                throw new RangeError("“startIndex”超出范围。");
            }

            if (!Number.isInteger(length) || length < 0) {
                throw new RangeError("“length”超出范围。");
            }

            if (startIndex + length > this.length) {
                throw new RangeError("“startIndex”加“length”超出范围。");
            }

            return this.#rangeToString(startIndex, length);
        })
        .compile();

    /**
     * 将此实例的值转换为 String。
     * @returns 其值与此实例相同的字符串。
     */
    public toString(): string;
    /**
     * 将此实例中子字符串的值转换为 String。
     * @param startIndex 此实例内子字符串的起始位置。
     * @param length 子字符串的长度。
     * @returns 一个字符串，其值与此实例的指定子字符串相同。
     */
    public toString(startIndex: number, length: number): string;
    public toString(...params: any): string {
        if (params.length === 0) {
            return this.#rangeToString(0, this.#length);
        }
        if (params.length === 2 && typeof params[0] === "number" && typeof params[1] === "number") {
            const startIndex = params[0];
            const length = params[1];
            if (!Number.isInteger(startIndex) || startIndex < 0) {
                throw new RangeError("“startIndex”超出范围。");
            }
            if (!Number.isInteger(length) || length < 0) {
                throw new RangeError("“length”超出范围。");
            }
            if (startIndex + length > this.length) {
                throw new RangeError("“startIndex”加“length”超出范围。");
            }
            return this.#rangeToString(startIndex, length);
        }
        return StringBuilder.toStringOverload.apply(this, params);
    }
}
