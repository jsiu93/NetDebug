/**
 * [INPUT]: hex 字符串（LogView 帧数据）
 * [OUTPUT]: 结构化 IEC 60870-5-104 APDU/ASDU 解析结果
 * [POS]: 纯解析模块，零 UI 依赖，零副作用
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */

// ─────────────────────────────────────────
// 接口定义
// ─────────────────────────────────────────

export type UCommandType =
  | "STARTDT_ACT"
  | "STARTDT_CON"
  | "STOPDT_ACT"
  | "STOPDT_CON"
  | "TESTFR_ACT"
  | "TESTFR_CON";

export interface Iec104Asdu {
  typeId: number;
  typeName: string;
  sq: boolean;
  objCount: number;
  cot: number;
  cotName: string;
  pn: boolean;
  test: boolean;
  originatorAddr: number;
  commonAddr: number;
  ioaList: number[];
  measuredValues?: Iec104MeasuredValue[];
  integratedTotals?: Iec104IntegratedTotal[];
}

export interface Iec104QualityDescriptor {
  raw: number;
  overflow: boolean;
  blocked: boolean;
  substituted: boolean;
  nonTopical: boolean;
  invalid: boolean;
}

export interface Iec104TimeTag {
  millisOfMinute: number;
  second: number;
  millisecond: number;
  minute: number;
  hour: number;
  dayOfMonth: number;
  dayOfWeek: number;
  month: number;
  year: number;
  summerTime: boolean;
  invalid: boolean;
  text: string;
}

export interface Iec104MeasuredValue {
  ioa: number;
  value: number;
  rawValue?: number;
  quality: Iec104QualityDescriptor;
  timeTag?: Iec104TimeTag;
}

export interface Iec104BinaryCounterReading {
  value: number;
  rawFlags: number;
  sequenceNumber: number;
  carry: boolean;
  adjusted: boolean;
  invalid: boolean;
}

export interface Iec104IntegratedTotal {
  ioa: number;
  bcr: Iec104BinaryCounterReading;
  timeTag?: Iec104TimeTag;
}

export interface Iec104Apdu {
  raw: string;
  length: number;
  frameType: "I" | "S" | "U";
  ssn?: number;
  rsn?: number;
  uType?: UCommandType;
  asdu?: Iec104Asdu;
}

export interface Iec104ParseResult {
  ok: boolean;
  apdus: Iec104Apdu[];
  error?: string;
}

// ─────────────────────────────────────────
// 类型标识查找表（覆盖常用类型）
// ─────────────────────────────────────────

const TYPE_ID_MAP: Record<number, string> = {
  1: "M_SP_NA_1 单点遥信",
  2: "M_SP_TA_1 带时标单点遥信",
  3: "M_DP_NA_1 双点遥信",
  4: "M_DP_TA_1 带时标双点遥信",
  5: "M_ST_NA_1 步位置信息",
  7: "M_BO_NA_1 比特串",
  9: "M_ME_NA_1 归一化遥测",
  11: "M_ME_NB_1 标度化遥测",
  13: "M_ME_NC_1 短浮点遥测",
  15: "M_IT_NA_1 累计量",
  30: "M_SP_TB_1 带CP56时标单点遥信",
  31: "M_DP_TB_1 带CP56时标双点遥信",
  34: "M_ME_TD_1 带CP56归一化遥测",
  35: "M_ME_TE_1 带CP56标度化遥测",
  36: "M_ME_TF_1 带CP56短浮点遥测",
  37: "M_IT_TB_1 带CP56时标累计量",
  45: "C_SC_NA_1 单点遥控",
  46: "C_DC_NA_1 双点遥控",
  47: "C_RC_NA_1 步调节遥控",
  48: "C_SE_NA_1 归一化设点",
  49: "C_SE_NB_1 标度化设点",
  50: "C_SE_NC_1 短浮点设点",
  58: "C_SC_TA_1 带时标单点遥控",
  59: "C_DC_TA_1 带时标双点遥控",
  70: "M_EI_NA_1 初始化结束",
  100: "C_IC_NA_1 总召唤",
  101: "C_CI_NA_1 电度总召唤",
  102: "C_RD_NA_1 读命令",
  103: "C_CS_NA_1 时钟同步",
  104: "C_TS_NA_1 测试命令",
  105: "C_RP_NA_1 复位进程",
  107: "C_TS_TA_1 带时标测试命令"
};

// ─────────────────────────────────────────
// 传输原因查找表
// ─────────────────────────────────────────

const COT_MAP: Record<number, string> = {
  1: "周期/循环",
  2: "背景扫描",
  3: "自发",
  4: "初始化",
  5: "请求/被请求",
  6: "激活",
  7: "激活确认",
  8: "停止激活",
  9: "停止激活确认",
  10: "激活终止",
  11: "远程命令引起的返送信息",
  12: "当地命令引起的返送信息",
  13: "文件传输",
  20: "响应总召唤",
  37: "响应电度总召唤",
  44: "未知类型标识",
  45: "未知传输原因",
  46: "未知公共地址",
  47: "未知信息对象地址"
};

// ─────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────

/** hex 字符串转字节数组，忽略空格 */
function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, "");
  if (clean.length % 2 !== 0) {
    throw new Error("hex 长度必须为偶数");
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    const val = Number.parseInt(clean.slice(i, i + 2), 16);
    if (Number.isNaN(val)) {
      throw new Error(`无效 hex 字符: ${clean.slice(i, i + 2)}`);
    }
    bytes[i / 2] = val;
  }
  return bytes;
}

/** 从字节数组切片还原 hex 字符串 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
}

/** 读取 3 字节信息对象地址（小端） */
function readIoa(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

/** 按小端读取 IEEE754 float32，IEC104 遥测值字段采用该编码 */
function readFloat32LE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset + offset,
    4
  );
  return view.getFloat32(0, true);
}

/** 按小端读取有符号 int16，适用于 NVA/SVA 数值字段 */
function readInt16LE(bytes: Uint8Array, offset: number): number {
  const raw = bytes[offset] | (bytes[offset + 1] << 8);
  return raw > 0x7fff ? raw - 0x10000 : raw;
}

/** 按小端读取有符号 int32，适用于 BCR 累计量数值字段 */
function readInt32LE(bytes: Uint8Array, offset: number): number {
  const raw =
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24);
  return raw;
}

/** 解码 QDS 品质位，位定义与 lib60870 常量保持一致 */
function decodeQualityDescriptor(raw: number): Iec104QualityDescriptor {
  return {
    raw,
    overflow: (raw & 0x01) !== 0,
    blocked: (raw & 0x10) !== 0,
    substituted: (raw & 0x20) !== 0,
    nonTopical: (raw & 0x40) !== 0,
    invalid: (raw & 0x80) !== 0
  };
}

/** 解码 CP56Time2a 时标 */
function parseCp56Time2a(bytes: Uint8Array, offset: number): Iec104TimeTag | undefined {
  if (offset + 7 > bytes.length) {
    return undefined;
  }

  const millisOfMinute = bytes[offset] | (bytes[offset + 1] << 8);
  const minuteByte = bytes[offset + 2];
  const hourByte = bytes[offset + 3];
  const dayByte = bytes[offset + 4];
  const monthByte = bytes[offset + 5];
  const yearByte = bytes[offset + 6];

  const second = Math.floor(millisOfMinute / 1000);
  const millisecond = millisOfMinute % 1000;
  const minute = minuteByte & 0x3f;
  const invalid = (minuteByte & 0x80) !== 0;
  const hour = hourByte & 0x1f;
  const summerTime = (hourByte & 0x80) !== 0;
  const dayOfMonth = dayByte & 0x1f;
  const dayOfWeek = (dayByte >> 5) & 0x07;
  const month = monthByte & 0x0f;
  const year = 2000 + (yearByte & 0x7f);
  const text = `${year}-${String(month).padStart(2, "0")}-${String(dayOfMonth).padStart(2, "0")} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(millisecond).padStart(3, "0")}`;

  return {
    millisOfMinute,
    second,
    millisecond,
    minute,
    hour,
    dayOfMonth,
    dayOfWeek,
    month,
    year,
    summerTime,
    invalid,
    text
  };
}

/** 通用测量值解析器，统一处理 SQ=0/1 的对象遍历 */
function parseMeasuredValues(
  bytes: Uint8Array,
  bodyStart: number,
  sq: boolean,
  objCount: number,
  valueLength: number,
  decodeValue: (bytes: Uint8Array, offset: number, ioa: number) => Iec104MeasuredValue
): Iec104MeasuredValue[] {
  if (objCount === 0) {
    return [];
  }

  const measuredValues: Iec104MeasuredValue[] = [];

  if (sq) {
    if (bodyStart + 3 > bytes.length) {
      return measuredValues;
    }

    const baseIoa = readIoa(bytes, bodyStart);
    let cursor = bodyStart + 3;

    for (let index = 0; index < objCount; index++) {
      if (cursor + valueLength > bytes.length) {
        break;
      }

      measuredValues.push(decodeValue(bytes, cursor, baseIoa + index));

      cursor += valueLength;
    }

    return measuredValues;
  }

  let cursor = bodyStart;
  for (let index = 0; index < objCount; index++) {
    if (cursor + 3 + valueLength > bytes.length) {
      break;
    }

    const ioa = readIoa(bytes, cursor);
    measuredValues.push(decodeValue(bytes, cursor + 3, ioa));

    cursor += 3 + valueLength;
  }

  return measuredValues;
}

/** 解析 M_ME_NA_1 归一化遥测值（NVA + QDS） */
function parseMeasuredValueNormalized(
  bytes: Uint8Array,
  bodyStart: number,
  sq: boolean,
  objCount: number
): Iec104MeasuredValue[] {
  return parseMeasuredValues(bytes, bodyStart, sq, objCount, 3, (buffer, offset, ioa) => {
    const rawValue = readInt16LE(buffer, offset);
    return {
      ioa,
      rawValue,
      value: rawValue / 32767,
      quality: decodeQualityDescriptor(buffer[offset + 2])
    };
  });
}

/** 解析 M_ME_NB_1 标度化遥测值（SVA + QDS） */
function parseMeasuredValueScaled(
  bytes: Uint8Array,
  bodyStart: number,
  sq: boolean,
  objCount: number
): Iec104MeasuredValue[] {
  return parseMeasuredValues(bytes, bodyStart, sq, objCount, 3, (buffer, offset, ioa) => {
    const rawValue = readInt16LE(buffer, offset);
    return {
      ioa,
      rawValue,
      value: rawValue,
      quality: decodeQualityDescriptor(buffer[offset + 2])
    };
  });
}

/** 解析 M_ME_NC_1 短浮点遥测值（float + QDS） */
function parseMeasuredValueShort(
  bytes: Uint8Array,
  bodyStart: number,
  sq: boolean,
  objCount: number
): Iec104MeasuredValue[] {
  return parseMeasuredValues(bytes, bodyStart, sq, objCount, 5, (buffer, offset, ioa) => ({
    ioa,
    value: readFloat32LE(buffer, offset),
    quality: decodeQualityDescriptor(buffer[offset + 4])
  }));
}

/** 解析 M_ME_TF_1 带时标短浮点遥测值（float + QDS + CP56Time2a） */
function parseMeasuredValueShortWithTime(
  bytes: Uint8Array,
  bodyStart: number,
  sq: boolean,
  objCount: number
): Iec104MeasuredValue[] {
  return parseMeasuredValues(bytes, bodyStart, sq, objCount, 12, (buffer, offset, ioa) => ({
    ioa,
    value: readFloat32LE(buffer, offset),
    quality: decodeQualityDescriptor(buffer[offset + 4]),
    timeTag: parseCp56Time2a(buffer, offset + 5)
  }));
}

/** 解析 BCR 累计量字段，位定义参照 IEC104/lib60870 */
function parseBinaryCounterReading(bytes: Uint8Array, offset: number): Iec104BinaryCounterReading {
  const rawFlags = bytes[offset + 4];
  return {
    value: readInt32LE(bytes, offset),
    rawFlags,
    sequenceNumber: rawFlags & 0x1f,
    carry: (rawFlags & 0x20) !== 0,
    adjusted: (rawFlags & 0x40) !== 0,
    invalid: (rawFlags & 0x80) !== 0
  };
}

/** 解析累计量对象（M_IT_NA_1/M_IT_TB_1） */
function parseIntegratedTotals(
  bytes: Uint8Array,
  bodyStart: number,
  sq: boolean,
  objCount: number,
  withTimeTag: boolean
): Iec104IntegratedTotal[] {
  if (objCount === 0) {
    return [];
  }

  const valueLength = withTimeTag ? 12 : 5;
  const totals: Iec104IntegratedTotal[] = [];

  if (sq) {
    if (bodyStart + 3 > bytes.length) {
      return totals;
    }

    const baseIoa = readIoa(bytes, bodyStart);
    let cursor = bodyStart + 3;

    for (let index = 0; index < objCount; index++) {
      if (cursor + valueLength > bytes.length) {
        break;
      }

      totals.push({
        ioa: baseIoa + index,
        bcr: parseBinaryCounterReading(bytes, cursor),
        timeTag: withTimeTag ? parseCp56Time2a(bytes, cursor + 5) : undefined
      });
      cursor += valueLength;
    }

    return totals;
  }

  let cursor = bodyStart;
  for (let index = 0; index < objCount; index++) {
    if (cursor + 3 + valueLength > bytes.length) {
      break;
    }

    totals.push({
      ioa: readIoa(bytes, cursor),
      bcr: parseBinaryCounterReading(bytes, cursor + 3),
      timeTag: withTimeTag ? parseCp56Time2a(bytes, cursor + 8) : undefined
    });
    cursor += 3 + valueLength;
  }

  return totals;
}

// ─────────────────────────────────────────
// 信息对象大小查找表（用于遍历 IOA）
// 每个 TypeID 对应的单个信息对象数据体大小（不含 IOA 地址）
// ─────────────────────────────────────────

const INFO_OBJ_SIZE: Record<number, number> = {
  1: 1,   3: 1,   5: 2,   7: 5,   9: 3,   11: 3,  13: 5,  15: 5,
  2: 4,   4: 4,
  30: 8,  31: 8,  34: 10, 35: 10, 36: 12, 37: 12,
  45: 1,  46: 1,  47: 1,  48: 3,  49: 3,  50: 5,
  58: 8,  59: 8,
  70: 1,
  100: 1, 101: 1, 102: 0, 103: 7, 104: 2, 105: 1, 107: 9
};

// ─────────────────────────────────────────
// U 帧命令字解码
// ─────────────────────────────────────────

function decodeUType(ctrl1: number): UCommandType | undefined {
  // 控制域第1字节的高6位确定 U 帧命令类型
  if (ctrl1 & 0x04) return ctrl1 & 0x08 ? undefined : "STARTDT_ACT";
  if (ctrl1 & 0x08) return "STARTDT_CON";
  if (ctrl1 & 0x10) return "STOPDT_ACT";
  if (ctrl1 & 0x20) return "STOPDT_CON";
  if (ctrl1 & 0x40) return "TESTFR_ACT";
  if (ctrl1 & 0x80) return "TESTFR_CON";
  return undefined;
}

// ─────────────────────────────────────────
// ASDU 头部解析
// ─────────────────────────────────────────

function parseAsdu(bytes: Uint8Array): Iec104Asdu {
  // ASDU 最小长度：类型(1) + VSQ(1) + COT(2) + 源发站(1) + 公共地址(2) = 7
  // 注意：按 IEC104 标准 COT 为 2 字节，源发站地址为 1 字节（嵌入 COT 高字节），公共地址为 2 字节
  if (bytes.length < 6) {
    throw new Error("ASDU 数据不足");
  }

  const typeId = bytes[0];
  const typeName = TYPE_ID_MAP[typeId] ?? `未知类型(${typeId})`;

  const vsq = bytes[1];
  const sq = (vsq & 0x80) !== 0;
  const objCount = vsq & 0x7f;

  const cotByte = bytes[2];
  const cot = cotByte & 0x3f;
  const pn = (cotByte & 0x40) !== 0;
  const test = (cotByte & 0x80) !== 0;
  const cotName = COT_MAP[cot] ?? `未知原因(${cot})`;

  const originatorAddr = bytes[3];
  const commonAddr = bytes[4] | (bytes[5] << 8);

  // 解析信息对象地址列表与可识别的值结构
  const ioaList: number[] = [];
  let measuredValues: Iec104MeasuredValue[] | undefined;
  let integratedTotals: Iec104IntegratedTotal[] | undefined;
  const bodyStart = 6;
  const remaining = bytes.length - bodyStart;

  if (remaining >= 3 && objCount > 0) {
    if (typeId === 9) {
      measuredValues = parseMeasuredValueNormalized(bytes, bodyStart, sq, objCount);
    } else if (typeId === 11) {
      measuredValues = parseMeasuredValueScaled(bytes, bodyStart, sq, objCount);
    } else if (typeId === 13) {
      measuredValues = parseMeasuredValueShort(bytes, bodyStart, sq, objCount);
    } else if (typeId === 36) {
      measuredValues = parseMeasuredValueShortWithTime(bytes, bodyStart, sq, objCount);
    } else if (typeId === 15) {
      integratedTotals = parseIntegratedTotals(bytes, bodyStart, sq, objCount, false);
    } else if (typeId === 37) {
      integratedTotals = parseIntegratedTotals(bytes, bodyStart, sq, objCount, true);
    }

    if (measuredValues) {
      for (const item of measuredValues) {
        ioaList.push(item.ioa);
      }
    }
    if (integratedTotals) {
      for (const item of integratedTotals) {
        ioaList.push(item.ioa);
      }
    }

    const objDataSize = INFO_OBJ_SIZE[typeId];
    if (ioaList.length === 0 && sq) {
      // SQ=1：连续地址，仅首个 IOA 出现在数据中
      ioaList.push(readIoa(bytes, bodyStart));
      const baseIoa = ioaList[0];
      for (let i = 1; i < objCount; i++) {
        ioaList.push(baseIoa + i);
      }
    } else if (ioaList.length === 0 && objDataSize !== undefined) {
      // SQ=0：每个信息对象都带 3 字节 IOA
      const stride = 3 + objDataSize;
      for (let i = 0; i < objCount; i++) {
        const ioaOffset = bodyStart + i * stride;
        if (ioaOffset + 3 > bytes.length) break;
        ioaList.push(readIoa(bytes, ioaOffset));
      }
    } else if (ioaList.length === 0) {
      // 未知类型，仅尝试读取第一个 IOA
      if (remaining >= 3) {
        ioaList.push(readIoa(bytes, bodyStart));
      }
    }
  }

  return {
    typeId,
    typeName,
    sq,
    objCount,
    cot,
    cotName,
    pn,
    test,
    originatorAddr,
    commonAddr,
    ioaList,
    measuredValues,
    integratedTotals
  };
}

// ─────────────────────────────────────────
// 单 APDU 解析
// ─────────────────────────────────────────

function parseApdu(bytes: Uint8Array): Iec104Apdu {
  // APDU 最小长度：起始(1) + 长度(1) + 控制域(4) = 6
  if (bytes.length < 6) {
    throw new Error("APDU 长度不足");
  }
  if (bytes[0] !== 0x68) {
    throw new Error("起始字节不是 0x68");
  }

  const apduLen = bytes[1];
  const raw = bytesToHex(bytes.slice(0, apduLen + 2));
  const ctrl1 = bytes[2];

  // 判断帧类型：bit0=0 → I帧, bit0=1 且 bit1=0 → S帧, bit0=1 且 bit1=1 → U帧
  if ((ctrl1 & 0x01) === 0) {
    // I 帧：发送序号和接收序号各占 15 位
    const ssn = (bytes[2] | (bytes[3] << 8)) >> 1;
    const rsn = (bytes[4] | (bytes[5] << 8)) >> 1;
    const result: Iec104Apdu = { raw, length: apduLen, frameType: "I", ssn, rsn };

    // I 帧携带 ASDU
    if (apduLen > 4) {
      try {
        result.asdu = parseAsdu(bytes.slice(6, apduLen + 2));
      } catch {
        // ASDU 解析失败不影响 APDU 层
      }
    }
    return result;
  }

  if ((ctrl1 & 0x02) === 0) {
    // S 帧
    const rsn = (bytes[4] | (bytes[5] << 8)) >> 1;
    return { raw, length: apduLen, frameType: "S", rsn };
  }

  // U 帧
  const uType = decodeUType(ctrl1);
  return { raw, length: apduLen, frameType: "U", uType };
}

// ─────────────────────────────────────────
// 入口：切分多 APDU 并逐个解析
// ─────────────────────────────────────────

export function parseIec104(hexStr: string): Iec104ParseResult {
  if (!hexStr || hexStr.trim().length === 0) {
    return { ok: false, apdus: [], error: "空数据" };
  }

  let bytes: Uint8Array;
  try {
    bytes = hexToBytes(hexStr);
  } catch (e) {
    return { ok: false, apdus: [], error: `hex 解析失败: ${(e as Error).message}` };
  }

  if (bytes.length < 6) {
    return { ok: false, apdus: [], error: "数据不足，至少需要 6 字节" };
  }

  const apdus: Iec104Apdu[] = [];
  let offset = 0;

  while (offset < bytes.length) {
    // 寻找起始字节 0x68
    if (bytes[offset] !== 0x68) {
      offset++;
      continue;
    }

    // 长度字段
    if (offset + 1 >= bytes.length) break;
    const apduLen = bytes[offset + 1];
    const totalLen = apduLen + 2;

    if (offset + totalLen > bytes.length) {
      // 数据不完整，跳过
      break;
    }

    try {
      apdus.push(parseApdu(bytes.slice(offset, offset + totalLen)));
    } catch {
      // 单帧解析失败，继续下一帧
    }
    offset += totalLen;
  }

  if (apdus.length === 0) {
    return { ok: false, apdus: [], error: "未找到有效 IEC104 帧" };
  }

  return { ok: true, apdus };
}
