//! Zero-dependency LZ4 block format compressor & decompressor for compact share links.

fn push_len(out: &mut Vec<u8>, mut extra: usize) {
    while extra >= 255 {
        out.push(255);
        extra -= 255;
    }
    out.push(extra as u8);
}

fn read_len(src: &[u8], pos: &mut usize, mut len: usize) -> Result<usize, &'static str> {
    if len == 15 {
        loop {
            let b = *src.get(*pos).ok_or("truncated length")? as usize;
            *pos += 1;
            len = len.checked_add(b).ok_or("length overflow")?;
            if b != 255 {
                break;
            }
        }
    }
    Ok(len)
}

/// Compress `input` into a raw LZ4 block byte vector.
pub fn compress_block(input: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(input.len());
    let mut anchor = 0usize;
    let mut i = 0usize;

    while i + 4 <= input.len() {
        let start = i.saturating_sub(4096);
        let mut best_off = 0usize;
        let mut best_len = 0usize;

        let mut j = start;
        while j < i {
            if input[j] == input[i]
                && input[j + 1] == input[i + 1]
                && input[j + 2] == input[i + 2]
                && input[j + 3] == input[i + 3]
            {
                let mut m = 4usize;
                while i + m < input.len() && input[j + m] == input[i + m] {
                    m += 1;
                }
                if m > best_len {
                    best_len = m;
                    best_off = i - j;
                }
            }
            j += 1;
        }

        if best_len >= 4 && best_off <= u16::MAX as usize {
            let lit_len = i - anchor;
            let lit_nib = lit_len.min(15) as u8;
            let match_extra = best_len - 4;
            let match_nib = match_extra.min(15) as u8;
            out.push((lit_nib << 4) | match_nib);
            if lit_len >= 15 {
                push_len(&mut out, lit_len - 15);
            }
            out.extend_from_slice(&input[anchor..i]);
            out.extend_from_slice(&(best_off as u16).to_le_bytes());
            if match_extra >= 15 {
                push_len(&mut out, match_extra - 15);
            }
            i += best_len;
            anchor = i;
        } else {
            i += 1;
        }
    }

    // Trailing literals
    let lit_len = input.len() - anchor;
    if lit_len > 0 || input.is_empty() {
        let lit_nib = lit_len.min(15) as u8;
        out.push(lit_nib << 4);
        if lit_len >= 15 {
            push_len(&mut out, lit_len - 15);
        }
        out.extend_from_slice(&input[anchor..]);
    }
    out
}

/// Absolute ceiling on decompressed output regardless of the caller's limit,
/// so a malicious block can never request an unbounded allocation.
pub const MAX_DECOMPRESSED_BYTES: usize = 64 * 1024 * 1024;

/// Decompress a raw LZ4 block with strict bounds checking and an output cap.
pub fn decompress_block(src: &[u8], max_out: usize) -> Result<Vec<u8>, &'static str> {
    let max_out = max_out.min(MAX_DECOMPRESSED_BYTES);
    let mut out = Vec::new();
    let mut pos = 0usize;

    while pos < src.len() {
        let token = src[pos];
        pos += 1;
        let lit_len = read_len(src, &mut pos, (token >> 4) as usize)?;
        let lit_end = pos.checked_add(lit_len).ok_or("literal length overflow")?;
        if lit_end > src.len() {
            return Err("truncated literals");
        }
        let next_out_lit = out.len().checked_add(lit_len).ok_or("output length overflow")?;
        if next_out_lit > max_out {
            return Err("output limit exceeded");
        }
        out.extend_from_slice(&src[pos..lit_end]);
        pos = lit_end;

        if pos >= src.len() {
            break;
        }
        let off_end = pos.checked_add(2).ok_or("offset length overflow")?;
        if off_end > src.len() {
            return Err("truncated offset");
        }
        let off = u16::from_le_bytes([src[pos], src[pos + 1]]) as usize;
        pos = off_end;
        if off == 0 || off > out.len() {
            return Err("invalid match offset");
        }
        let match_len = read_len(src, &mut pos, (token & 0x0f) as usize)?
            .checked_add(4)
            .ok_or("match length overflow")?;
        let next_out_match = out.len().checked_add(match_len).ok_or("output length overflow")?;
        if next_out_match > max_out {
            return Err("output limit exceeded");
        }
        for _ in 0..match_len {
            let b = out[out.len() - off];
            out.push(b);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_repetitive_circuit_json() {
        let sample = br#"{"parts":[{"slug":"resistor","ohms":220},{"slug":"resistor","ohms":220},{"slug":"resistor","ohms":220}]}"#;
        let packed = compress_block(sample);
        assert!(packed.len() < sample.len());
        let unpacked = decompress_block(&packed, 4096).expect("valid lz4 block");
        assert_eq!(unpacked, sample);
    }

    #[test]
    fn round_trips_empty_and_incompressible_input() {
        assert_eq!(compress_block(&[]), vec![0u8]);
        assert_eq!(decompress_block(&[0u8], 16), Ok(Vec::new()));
        let noise: Vec<u8> = (0..=255u8).cycle().take(1000).collect();
        let packed = compress_block(&noise);
        assert_eq!(decompress_block(&packed, 1000), Ok(noise));
    }

    #[test]
    fn rejects_truncated_streams_and_invalid_offsets() {
        let packed = compress_block(b"aaaaaaaaaaaaaaaaaaaaaaaa");
        for cut in 1..packed.len() {
            let _ = decompress_block(&packed[..cut], 4096);
        }
        assert!(decompress_block(&packed[..packed.len() - 1], 4096).is_err() || packed.is_empty());

        // Token with a match but offset 0.
        let bad_offset = [0x10u8, b'a', 0x00, 0x00];
        assert_eq!(decompress_block(&bad_offset, 4096), Err("invalid match offset"));

        // Output cap is enforced before allocating.
        let packed = compress_block(b"0123456789");
        assert_eq!(decompress_block(&packed, 4), Err("output limit exceeded"));
    }
}
