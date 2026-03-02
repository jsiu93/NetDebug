/**
 * [INPUT]: 依赖 DataMode 与 PayloadInput 契约，接收用户输入的原始字符串
 * [OUTPUT]: 对外提供字节解码与帧格式化函数，统一 HEX 与文本语义
 * [POS]: net 模块的编解码基础设施，避免格式分支散落到业务流
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use anyhow::{anyhow, Result};

use crate::net::types::{DataMode, FrameData, PayloadInput};

pub fn decode_payload(input: &PayloadInput) -> Result<Vec<u8>> {
    match input.mode {
        DataMode::String => Ok(input.content.as_bytes().to_vec()),
        DataMode::Hex => decode_hex(&input.content),
    }
}

pub fn frame_from_bytes(bytes: &[u8]) -> FrameData {
    FrameData {
        hex: to_hex(bytes),
        text: String::from_utf8_lossy(bytes).to_string(),
    }
}

pub fn to_hex(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<String>>()
        .join(" ")
}

fn decode_hex(raw: &str) -> Result<Vec<u8>> {
    let sanitized: String = raw.chars().filter(|ch| !ch.is_whitespace()).collect();
    if sanitized.is_empty() {
        return Ok(Vec::new());
    }
    if sanitized.len() % 2 != 0 {
        return Err(anyhow!("HEX 字符串长度必须为偶数"));
    }

    let mut output = Vec::with_capacity(sanitized.len() / 2);
    for idx in (0..sanitized.len()).step_by(2) {
        let chunk = &sanitized[idx..idx + 2];
        let byte = u8::from_str_radix(chunk, 16)
            .map_err(|_| anyhow!("HEX 字符串包含非法字符: {chunk}"))?;
        output.push(byte);
    }
    Ok(output)
}
