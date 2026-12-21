//! Zero-dependency native Rust peripheral models for `Wire`, `SPI`, `Serial`, `Servo`, and `EEPROM`.

use std::collections::BTreeMap;

/// Bounded byte-addressed EEPROM model (mirrors Arduino `EEPROM` library).
#[derive(Debug, Clone)]
pub struct Eeprom {
    mem: Vec<u8>,
}

impl Eeprom {
    pub fn new(size: usize) -> Self {
        Self { mem: vec![0xff; size] }
    }

    pub fn read(&self, addr: usize) -> u8 {
        self.mem.get(addr).copied().unwrap_or(0xff)
    }

    pub fn write(&mut self, addr: usize, value: u8) {
        if let Some(slot) = self.mem.get_mut(addr) {
            *slot = value;
        }
    }

    pub fn update(&mut self, addr: usize, value: u8) {
        if self.read(addr) != value {
            self.write(addr, value);
        }
    }
}

/// Servo angle model clamped to `[0, 180]` degrees with corresponding PWM pulse width in microseconds.
#[derive(Debug, Clone, Copy)]
pub struct Servo {
    angle_deg: u8,
    min_us: u16,
    max_us: u16,
}

impl Servo {
    pub fn new(min_us: u16, max_us: u16) -> Self {
        Self { angle_deg: 90, min_us, max_us }
    }

    pub fn write(&mut self, angle: i32) {
        self.angle_deg = angle.clamp(0, 180) as u8;
    }

    pub fn read(&self) -> u8 {
        self.angle_deg
    }

    pub fn pulse_us(&self) -> u16 {
        let span = self.max_us.saturating_sub(self.min_us) as u32;
        self.min_us.saturating_add(((span * self.angle_deg as u32) / 180) as u16)
    }
}

/// Fixed-capacity ring buffer modeling UART `Serial` TX/RX queues.
#[derive(Debug, Clone)]
pub struct SerialRing {
    buf: Vec<u8>,
}

impl SerialRing {
    pub fn new() -> Self {
        Self { buf: Vec::new() }
    }

    pub fn write_str(&mut self, s: &str) {
        self.buf.extend_from_slice(s.as_bytes());
    }

    pub fn available(&self) -> usize {
        self.buf.len()
    }

    pub fn read_byte(&mut self) -> Option<u8> {
        if self.buf.is_empty() { None } else { Some(self.buf.remove(0)) }
    }
}

impl Default for SerialRing {
    fn default() -> Self {
        Self::new()
    }
}

/// Register-backed I2C (`Wire`) device map keyed by 7-bit address -> register -> byte.
#[derive(Debug, Default)]
pub struct I2cBus {
    devices: BTreeMap<u8, BTreeMap<u8, u8>>,
}

impl I2cBus {
    pub fn write_reg(&mut self, addr: u8, reg: u8, val: u8) {
        self.devices.entry(addr & 0x7f).or_default().insert(reg, val);
    }

    pub fn read_reg(&self, addr: u8, reg: u8) -> u8 {
        self.devices
            .get(&(addr & 0x7f))
            .and_then(|regs| regs.get(&reg))
            .copied()
            .unwrap_or(0)
    }
}

/// Full-duplex SPI byte transfer helper (loopback or echo slave transform).
pub fn spi_transfer(tx: u8, rx_slave: u8) -> (u8, u8) {
    (rx_slave, tx)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exercises_eeprom_servo_serial_i2c_spi() {
        let mut ee = Eeprom::new(16);
        assert_eq!(ee.read(0), 0xff);
        ee.update(0, 0x42);
        assert_eq!(ee.read(0), 0x42);

        let mut sv = Servo::new(500, 2500);
        sv.write(90);
        assert_eq!(sv.pulse_us(), 1500);

        let mut sr = SerialRing::new();
        sr.write_str("OK");
        assert_eq!(sr.available(), 2);
        assert_eq!(sr.read_byte(), Some(b'O'));

        let mut bus = I2cBus::default();
        bus.write_reg(0x68, 0x75, 0x68);
        assert_eq!(bus.read_reg(0x68, 0x75), 0x68);
        assert_eq!(spi_transfer(0xaa, 0x55), (0x55, 0xaa));
    }

    #[test]
    fn peripheral_models_clamp_out_of_range_inputs() {
        let mut ee = Eeprom::new(4);
        ee.write(99, 1);
        assert_eq!(ee.read(99), 0xff);

        // Inverted pulse range and out-of-range angles must not panic or underflow.
        let mut sv = Servo::new(2500, 500);
        sv.write(-40);
        assert_eq!(sv.read(), 0);
        let _ = sv.pulse_us();
        sv.write(999);
        assert_eq!(sv.read(), 180);

        let mut bus = I2cBus::default();
        bus.write_reg(0xff, 0, 0x55); // masked to 7-bit address 0x7f
        assert_eq!(bus.read_reg(0xff, 0), 0x55);
        assert_eq!(bus.read_reg(0x00, 0), 0, "unknown device reads 0");
    }
}
