//! Zero-dependency bit-banged SoftI2C & UART 8N1 protocol analyzers for logic traces.

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum I2cEvent {
    Start,
    Stop,
    Byte(u8),
}

/// Decode sampled `(sda, scl)` logic levels into I2C START, STOP, and 8-bit data events.
pub fn decode_i2c(samples: &[(bool, bool)]) -> Vec<I2cEvent> {
    let mut events = Vec::new();
    let mut prev = match samples.first() {
        Some(&s) => s,
        None => return events,
    };
    let mut in_frame = false;
    let mut shift = 0u8;
    let mut bits = 0u8;

    for &(sda, scl) in &samples[1..] {
        let (p_sda, p_scl) = prev;
        // START: SDA falling while SCL high
        if p_scl && scl && p_sda && !sda {
            events.push(I2cEvent::Start);
            in_frame = true;
            shift = 0;
            bits = 0;
        } else if p_scl && scl && !p_sda && sda {
            // STOP: SDA rising while SCL high
            events.push(I2cEvent::Stop);
            in_frame = false;
            bits = 0;
        } else if in_frame && !p_scl && scl {
            // Rising SCL edge samples SDA bit (8 data bits + 1 ACK skipped)
            if bits < 8 {
                shift = (shift << 1) | (sda as u8);
                bits += 1;
                if bits == 8 {
                    events.push(I2cEvent::Byte(shift));
                    shift = 0;
                }
            } else {
                bits = 0; // ACK/NACK bit consumed
            }
        }
        prev = (sda, scl);
    }
    events
}

/// Decode an oversampled UART 8N1 bitstream (`samples_per_bit >= 1`) into bytes.
pub fn decode_uart_8n1(samples: &[bool], samples_per_bit: usize) -> Vec<u8> {
    let spb = samples_per_bit.max(1);
    let mut out = Vec::new();
    let mut i = 0usize;
    while i + spb * 10 <= samples.len() {
        if samples[i] {
            i += 1;
            continue;
        }
        // Start bit detected (LOW); sample center of each of the 8 LSB-first data bits.
        let mut byte = 0u8;
        for b in 0..8 {
            let idx = i + spb * (b + 1) + spb / 2;
            if samples.get(idx).copied().unwrap_or(false) {
                byte |= 1 << b;
            }
        }
        out.push(byte);
        i += spb * 10;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_uart_ascii_a() {
        // 'A' = 0x41 = 0b0100_0001 (LSB first: 1,0,0,0,0,0,1,0)
        let mut frame = vec![true, true, false]; // idle + start
        for b in 0..8 {
            frame.push(((0x41 >> b) & 1) == 1);
        }
        frame.push(true); // stop
        assert_eq!(decode_uart_8n1(&frame, 1), vec![b'A']);
    }

    #[test]
    fn decodes_i2c_start_byte_stop() {
        let mut s = vec![(true, true), (false, true)]; // START
        for b in (0..8).rev() {
            let bit = ((0x5a >> b) & 1) == 1;
            s.push((bit, false));
            s.push((bit, true));
        }
        s.push((false, false));
        s.push((false, true)); // ACK
        s.push((true, true));  // STOP
        assert_eq!(decode_i2c(&s), vec![I2cEvent::Start, I2cEvent::Byte(0x5a), I2cEvent::Stop]);
    }
}
