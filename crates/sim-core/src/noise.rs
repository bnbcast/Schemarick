//! Deterministic zero-dependency smooth value noise in 1D, 2D, 3D, and 4D (range `[0, 1]`).

#[inline]
fn fade(t: f64) -> f64 {
    t * t * (3.0 - 2.0 * t)
}

#[inline]
fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

/// Hash mixing for value noise. The wrapping arithmetic is intentional
/// (1259-style avalanche mixing), not overflow-dependent logic, which is why
/// it is the only wrapping math allowed in the crate under release builds.
#[inline]
fn hash4(x: i64, y: i64, z: i64, w: i64) -> f64 {
    let mut h = (x as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15)
        ^ (y as u64).wrapping_mul(0xbf58_476d_1ce4_e5b9)
        ^ (z as u64).wrapping_mul(0x94d0_49bb_1331_11eb)
        ^ (w as u64).wrapping_mul(0x2545_f491_4f6c_dd1d);
    h ^= h >> 30;
    h = h.wrapping_mul(0xbf58_476d_1ce4_e5b9);
    h ^= h >> 27;
    h = h.wrapping_mul(0x94d0_49bb_1331_11eb);
    h ^= h >> 31;
    (h as f64) / (u64::MAX as f64)
}

pub fn noise_1d(x: f64) -> f64 {
    noise_4d(x, 0.0, 0.0, 0.0)
}

pub fn noise_2d(x: f64, y: f64) -> f64 {
    noise_4d(x, y, 0.0, 0.0)
}

pub fn noise_3d(x: f64, y: f64, z: f64) -> f64 {
    noise_4d(x, y, z, 0.0)
}

pub fn noise_4d(x: f64, y: f64, z: f64, w: f64) -> f64 {
    if !x.is_finite() || !y.is_finite() || !z.is_finite() || !w.is_finite() {
        return 0.5;
    }
    let ix = x.floor() as i64;
    let iy = y.floor() as i64;
    let iz = z.floor() as i64;
    let iw = w.floor() as i64;
    let fx = fade(x - x.floor());
    let fy = fade(y - y.floor());
    let fz = fade(z - z.floor());
    let fw = fade(w - w.floor());

    let mut c = [0.0f64; 16];
    for (idx, slot) in c.iter_mut().enumerate() {
        let dx = (idx & 1) as i64;
        let dy = ((idx >> 1) & 1) as i64;
        let dz = ((idx >> 2) & 1) as i64;
        let dw = ((idx >> 3) & 1) as i64;
        *slot = hash4(ix + dx, iy + dy, iz + dz, iw + dw);
    }
    for i in 0..8 {
        c[i] = lerp(c[i * 2], c[i * 2 + 1], fx);
    }
    for i in 0..4 {
        c[i] = lerp(c[i * 2], c[i * 2 + 1], fy);
    }
    for i in 0..2 {
        c[i] = lerp(c[i * 2], c[i * 2 + 1], fz);
    }
    lerp(c[0], c[1], fw)
}

/// Deterministic SplitMix64 PRNG for reproducible noise sampling and Monte Carlo
/// sweeps. Identical seeds always produce identical sequences on every target.
#[derive(Debug, Clone)]
pub struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    /// Uniform `f64` in `[0, 1)` built from the top 53 bits (exactly representable).
    pub fn next_f64(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64) * (1.0 / ((1u64 << 53) as f64))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noise_is_deterministic_and_bounded() {
        let a = noise_2d(1.25, 3.75);
        let b = noise_2d(1.25, 3.75);
        assert_eq!(a, b);
        assert!((0.0..=1.0).contains(&a));
        let c = noise_4d(0.2, 1.3, 2.4, 3.5);
        assert!((0.0..=1.0).contains(&c));
    }

    #[test]
    fn non_finite_coordinates_return_neutral_value() {
        assert_eq!(noise_1d(f64::NAN), 0.5);
        assert_eq!(noise_2d(1.0, f64::INFINITY), 0.5);
        assert_eq!(noise_4d(0.0, 0.0, 0.0, f64::NEG_INFINITY), 0.5);
    }

    #[test]
    fn seeded_prng_is_reproducible_and_in_range() {
        let mut a = SplitMix64::new(42);
        let mut b = SplitMix64::new(42);
        for _ in 0..64 {
            assert_eq!(a.next_u64(), b.next_u64(), "same seed must produce the same stream");
        }
        let mut d = SplitMix64::new(7);
        for _ in 0..64 {
            let f = d.next_f64();
            assert!((0.0..1.0).contains(&f), "next_f64 out of range: {f}");
        }
        assert_ne!(SplitMix64::new(42).next_u64(), SplitMix64::new(43).next_u64());
    }
}
