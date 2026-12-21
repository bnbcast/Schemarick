//! Zero-dependency compact binary catalog format (`.bin`) encoder & decoder.

const MAGIC: &[u8; 4] = b"SCHB";
const VERSION: u8 = 1;
const MAX_CATALOG_PARTS: usize = 100_000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BinPart {
    pub slug: String,
    pub name: String,
    pub pin_count: u16,
}

fn push_str(out: &mut Vec<u8>, s: &str) {
    let b = s.as_bytes();
    let clamped = &b[..b.len().min(u16::MAX as usize)];
    out.extend_from_slice(&(clamped.len() as u16).to_le_bytes());
    out.extend_from_slice(clamped);
}

fn read_str(data: &[u8], pos: &mut usize) -> Result<String, &'static str> {
    let len_end = pos.checked_add(2).ok_or("length offset overflow")?;
    if len_end > data.len() {
        return Err("truncated string length");
    }
    let len = u16::from_le_bytes([data[*pos], data[*pos + 1]]) as usize;
    *pos = len_end;
    let str_end = pos.checked_add(len).ok_or("string length overflow")?;
    if str_end > data.len() {
        return Err("truncated string bytes");
    }
    let s = std::str::from_utf8(&data[*pos..str_end]).map_err(|_| "invalid utf-8")?;
    *pos = str_end;
    Ok(s.to_string())
}

/// Encode catalog parts into compact `SCHB` binary format.
pub fn encode_catalog(parts: &[BinPart]) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(MAGIC);
    out.push(VERSION);
    out.extend_from_slice(&(parts.len() as u32).to_le_bytes());
    for p in parts {
        push_str(&mut out, &p.slug);
        push_str(&mut out, &p.name);
        out.extend_from_slice(&p.pin_count.to_le_bytes());
    }
    out
}

/// Decode catalog parts from `SCHB` binary format with strict bounds checking.
pub fn decode_catalog(data: &[u8]) -> Result<Vec<BinPart>, &'static str> {
    if data.len() < 9 || &data[0..4] != MAGIC || data[4] != VERSION {
        return Err("invalid SCHB header");
    }
    let count = u32::from_le_bytes([data[5], data[6], data[7], data[8]]) as usize;
    if count > MAX_CATALOG_PARTS {
        return Err("catalog part count exceeds maximum safe limit");
    }
    let mut pos = 9usize;
    let mut parts = Vec::with_capacity(count.min(20_000));
    for _ in 0..count {
        let slug = read_str(data, &mut pos)?;
        let name = read_str(data, &mut pos)?;
        let pin_end = pos.checked_add(2).ok_or("pin count offset overflow")?;
        if pin_end > data.len() {
            return Err("truncated pin count");
        }
        let pin_count = u16::from_le_bytes([data[pos], data[pos + 1]]);
        pos = pin_end;
        parts.push(BinPart { slug, name, pin_count });
    }
    Ok(parts)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_compact_binary_catalog() {
        let src = vec![
            BinPart { slug: "arduino-uno".into(), name: "Arduino Uno R3".into(), pin_count: 28 },
            BinPart { slug: "resistor".into(), name: "Resistor 220 Ohm".into(), pin_count: 2 },
        ];
        let bin = encode_catalog(&src);
        assert_eq!(&bin[0..4], b"SCHB");
        let decoded = decode_catalog(&bin).expect("valid SCHB");
        assert_eq!(decoded, src);
    }
}
