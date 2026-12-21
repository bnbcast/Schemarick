//! Zero-dependency compact binary catalog format (`.bin`) encoder & decoder.
//!
//! Layout is explicitly little-endian: every multi-byte field is written with
//! `to_le_bytes` and read byte-wise with `from_le_bytes`, so decoding makes no
//! alignment assumptions and behaves identically on 32-bit wasm32 and 64-bit hosts.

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
    // Optional integrity trailer: 4 little-endian CRC-32 bytes over everything
    // before them. Absent trailer (legacy v1 payloads) is accepted; any other
    // trailing garbage is rejected so dirty buffers never decode silently.
    if pos < data.len() {
        if data.len() - pos != 4 {
            return Err("trailing bytes after catalog payload");
        }
        let expected = u32::from_le_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]]);
        let actual = crate::crc::crc32(&data[..pos]);
        if expected != actual {
            return Err("catalog crc mismatch");
        }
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

    #[test]
    fn accepts_optional_crc_trailer_and_rejects_corruption() {
        let src = vec![BinPart { slug: "led".into(), name: "LED".into(), pin_count: 2 }];
        let mut sealed = encode_catalog(&src);
        let crc = crate::crc::crc32(&sealed);
        sealed.extend_from_slice(&crc.to_le_bytes());
        assert_eq!(decode_catalog(&sealed), Ok(src.clone()));

        let last = sealed.len() - 1;
        sealed[last] ^= 0xff;
        assert_eq!(decode_catalog(&sealed), Err("catalog crc mismatch"));
    }

    #[test]
    fn rejects_truncated_and_trailing_garbage() {
        let bin = encode_catalog(&[BinPart { slug: "r".into(), name: "R".into(), pin_count: 2 }]);
        assert!(decode_catalog(&bin[..bin.len() - 1]).is_err());
        let mut dirty = bin.clone();
        dirty.extend_from_slice(&[1, 2, 3]);
        assert_eq!(decode_catalog(&dirty), Err("trailing bytes after catalog payload"));
    }

    #[test]
    fn decodes_from_unaligned_slice() {
        // A one-byte prefix forces the decoder to read from an odd address,
        // proving the format uses explicit byte reads instead of aligned casts.
        let bin = encode_catalog(&[BinPart { slug: "x".into(), name: "X".into(), pin_count: 1 }]);
        let mut prefixed = vec![0u8];
        prefixed.extend_from_slice(&bin);
        assert_eq!(decode_catalog(&prefixed[1..]).expect("unaligned decode"), vec![BinPart { slug: "x".into(), name: "X".into(), pin_count: 1 }]);
    }
}
