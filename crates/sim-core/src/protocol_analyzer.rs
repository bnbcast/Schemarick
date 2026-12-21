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
    let frame_len = spb.saturating_mul(10);
    let mut out = Vec::new();
    let mut i = 0usize;
    while i.checked_add(frame_len).is_some_and(|end| end <= samples.len()) {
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
        i += frame_len;
    }
    out
}

/// One decoded UART 8N1 frame with framing diagnostics.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UartFrame {
    pub byte: u8,
    pub start_bit_ok: bool,
    pub stop_bit_ok: bool,
}

/// Decode 8N1 frames with framing diagnostics.
///
/// Partial trailing frames are ignored, samples are taken at bit centres, and a
/// broken stop bit resynchronises on the next start edge instead of trusting a
/// fixed frame stride, so modest baud-rate drift cannot shift every later byte.
pub fn decode_uart_8n1_frames(samples: &[bool], samples_per_bit: usize) -> Vec<UartFrame> {
    let spb = samples_per_bit.max(1);
    let frame_len = spb.saturating_mul(10);
    let mut out = Vec::new();
    let mut i = 0usize;
    while i.checked_add(frame_len).is_some_and(|end| end <= samples.len()) {
        if samples[i] {
            i += 1;
            continue;
        }
        let start_center = i + spb / 2;
        let start_bit_ok = !samples.get(start_center).copied().unwrap_or(true);
        if !start_bit_ok {
            i += 1; // glitch shorter than half a bit
            continue;
        }
        let mut byte = 0u8;
        for b in 0..8 {
            if samples.get(i + spb * (b + 1) + spb / 2).copied().unwrap_or(false) {
                byte |= 1 << b;
            }
        }
        let stop_bit_ok = samples.get(i + spb * 9 + spb / 2).copied().unwrap_or(false);
        out.push(UartFrame { byte, start_bit_ok, stop_bit_ok });
        i += if stop_bit_ok { frame_len } else { 1 };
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

    fn uart_frame(byte: u8, spb: f64) -> Vec<bool> {
        let mut bits = vec![false]; // start
        for b in 0..8 {
            bits.push(((byte >> b) & 1) == 1);
        }
        bits.push(true); // stop
        let mut out = Vec::new();
        let mut emitted = 0usize;
        let mut elapsed = 0.0f64;
        for bit in bits {
            // Fractional samples-per-bit accumulates so drift is realistic
            // (e.g. 16.5 -> 17,16,17,16... samples) instead of a rounded uniform stride.
            elapsed += spb;
            let target = elapsed.round() as usize;
            out.extend(std::iter::repeat(bit).take(target - emitted));
            emitted = target;
        }
        out
    }

    #[test]
    fn decodes_frames_with_framing_diagnostics() {
        let frame = uart_frame(b'A', 1.0);
        assert_eq!(
            decode_uart_8n1_frames(&frame, 1),
            vec![UartFrame { byte: b'A', start_bit_ok: true, stop_bit_ok: true }]
        );

        // Corrupted stop bit is reported instead of silently dropping the byte.
        let mut bad_stop = frame.clone();
        let last = bad_stop.len() - 1;
        bad_stop[last] = false;
        let frames = decode_uart_8n1_frames(&bad_stop, 1);
        assert_eq!(frames.len(), 1);
        assert_eq!(frames[0].byte, b'A');
        assert!(!frames[0].stop_bit_ok);
    }

    #[test]
    fn partial_frames_are_ignored_and_drift_is_tolerated() {
        let frame = uart_frame(b'Z', 16.0);
        // Truncated trailing frame: fewer than 10 bit periods remain.
        let partial = &frame[..frame.len() - 10];
        assert!(decode_uart_8n1_frames(partial, 16).is_empty());

        // 3% baud drift (actual 16.5 samples/bit, configured 16) still decodes.
        let drifted = uart_frame(b'Z', 16.5);
        let frames = decode_uart_8n1_frames(&drifted, 16);
        assert_eq!(frames.first().map(|f| (f.byte, f.stop_bit_ok)), Some((b'Z', true)));

        // A short LOW glitch is not mistaken for a start bit.
        let mut glitch = vec![true; 80];
        glitch[5] = false;
        glitch[6] = false;
        assert!(decode_uart_8n1_frames(&glitch, 4).is_empty());
    }

    #[test]
    fn absurd_samples_per_bit_do_not_overflow() {
        let samples = [false, true, false, true];
        assert!(decode_uart_8n1(&samples, usize::MAX).is_empty());
        assert!(decode_uart_8n1_frames(&samples, usize::MAX).is_empty());
    }

    #[test]
    fn i2c_partial_and_repeated_start_frames_are_safe() {
        // Truncated frame: no complete byte is emitted, and nothing panics.
        let truncated = [(true, true), (false, true), (false, false), (true, false), (true, true)];
        let events = decode_i2c(&truncated);
        assert!(events.iter().all(|e| !matches!(e, I2cEvent::Byte(_))));

        // Repeated START resets the shift register instead of emitting a byte.
        let mut s = vec![(true, true), (false, true)];
        for _ in 0..4 {
            s.push((true, false));
            s.push((true, true));
        }
        s.push((false, true)); // repeated START
        s.push((true, true));  // STOP
        let events = decode_i2c(&s);
        assert!(events.iter().filter(|e| matches!(e, I2cEvent::Start)).count() >= 2);
        assert!(events.iter().any(|e| matches!(e, I2cEvent::Stop)));
    }
}
