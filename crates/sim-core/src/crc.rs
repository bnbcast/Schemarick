//! Zero-dependency IEEE 802.3 CRC-32 checksum helper (matches `src/studio/zip.ts`).

/// Compute IEEE 802.3 CRC-32 over arbitrary byte slice.
pub fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xffff_ffffu32;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            if (crc & 1) != 0 {
                crc = (crc >> 1) ^ 0xedb8_8320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_standard_check_vector() {
        assert_eq!(crc32(b"123456789"), 0xcbf4_3926);
        assert_eq!(crc32(b""), 0x0000_0000);
    }

    #[test]
    fn matches_ieee_reference_vectors() {
        // Golden values produced by zlib's crc32 (the same IEEE 802.3 polynomial).
        assert_eq!(crc32(b"The quick brown fox jumps over the lazy dog"), 0x414f_a339);
        assert_eq!(crc32(&[0u8; 32]), 0x190a_55ad);
        assert_eq!(crc32(&[0x00, 0x01, 0x02, 0x03, 0xfe, 0xff, 0x80, 0x7f]), 0xea25_ae99);
    }

    #[test]
    fn deterministic_across_pseudo_random_inputs() {
        // xorshift64 stream (64 bytes) with the zlib crc32 golden value: guards
        // against accidental polynomial/reflection changes on random-looking data.
        let mut s = 0x9e37_79b9u32;
        let mut bytes = Vec::with_capacity(64);
        for _ in 0..64 {
            s ^= s << 13;
            s ^= s >> 17;
            s ^= s << 5;
            bytes.push((s & 0xff) as u8);
        }
        assert_eq!(crc32(&bytes), 0x1289_d11e);
        // Bit-flipping any byte must change the checksum (no trivial collisions).
        let base = crc32(&bytes);
        for i in [0usize, 17, 63] {
            let mut flipped = bytes.clone();
            flipped[i] ^= 0x01;
            assert_ne!(crc32(&flipped), base, "flip at {i} did not change the CRC");
        }
    }
}
