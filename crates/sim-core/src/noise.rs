//! Deterministic zero-dependency smooth value noise in 1D, 2D, 3D, and 4D (range `[0, 1]`).

#[inline]
fn fade(t: f64) -> f64 {
    t * t * (3.0 - 2.0 * t)
}

#[inline]
fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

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
    let ix = x.floor() as i64;
    let iy = y.floor() as i64;
    let iz = z.floor() as i64;
    let iw = w.floor() as i64;
    let fx = fade(x - x.floor());
    let fy = fade(y - y.floor());
    let fz = fade(z - z.floor());
    let fw = fade(w - w.floor());

    let mut c = [0.0f64; 16];
    for idx in 0..16 {
        let dx = (idx & 1) as i64;
        let dy = ((idx >> 1) & 1) as i64;
        let dz = ((idx >> 2) & 1) as i64;
        let dw = ((idx >> 3) & 1) as i64;
        c[idx] = hash4(ix + dx, iy + dy, iz + dz, iw + dw);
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
}
