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

// ─────────────────────────────────────────
// 信息对象大小查找表（用于遍历 IOA）
// 每个 TypeID 对应的单个信息对象数据体大小（不含 IOA 地址）
// ─────────────────────────────────────────

const INFO_OBJ_SIZE: Record<number, number> = {
  1: 1,   3: 1,   5: 2,   7: 5,   9: 3,   11: 3,  13: 5,  15: 5,
  2: 4,   4: 4,
  30: 8,  31: 8,  34: 10, 35: 10, 36: 10,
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

  // 解析信息对象地址列表
  const ioaList: number[] = [];
  const bodyStart = 6;
  const remaining = bytes.length - bodyStart;

  if (remaining >= 3 && objCount > 0) {
    const objDataSize = INFO_OBJ_SIZE[typeId];

    if (sq) {
      // SQ=1：连续地址，仅首个 IOA 出现在数据中
      ioaList.push(readIoa(bytes, bodyStart));
      const baseIoa = ioaList[0];
      for (let i = 1; i < objCount; i++) {
        ioaList.push(baseIoa + i);
      }
    } else if (objDataSize !== undefined) {
      // SQ=0：每个信息对象都带 3 字节 IOA
      const stride = 3 + objDataSize;
      for (let i = 0; i < objCount; i++) {
        const ioaOffset = bodyStart + i * stride;
        if (ioaOffset + 3 > bytes.length) break;
        ioaList.push(readIoa(bytes, ioaOffset));
      }
    } else {
      // 未知类型，仅尝试读取第一个 IOA
      if (remaining >= 3) {
        ioaList.push(readIoa(bytes, bodyStart));
      }
    }
  }

  return { typeId, typeName, sq, objCount, cot, cotName, pn, test, originatorAddr, commonAddr, ioaList };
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
