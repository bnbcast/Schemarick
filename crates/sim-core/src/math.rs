//! Processing-compatible scalar & noise math helpers in Rust (mirrors `src/studio/creative2d.ts`).

/// Linearly remap `value` from `[start1, stop1]` to `[start2, stop2]`.
///
/// Degenerate spans and non-finite inputs return `start2` instead of quietly
/// producing `NaN`.
pub fn map_range(value: f64, start1: f64, stop1: f64, start2: f64, stop2: f64) -> f64 {
    if !value.is_finite() || !start1.is_finite() || !stop1.is_finite() || !start2.is_finite() || !stop2.is_finite() {
        return start2;
    }
    if (stop1 - start1).abs() < f64::EPSILON {
        return start2;
    }
    start2 + (stop2 - start2) * ((value - start1) / (stop1 - start1))
}

/// Clamp `n` into `[low, high]`.
///
/// `NaN` maps to `low`, `+Inf` to `high`, `-Inf` to `low` (documented, tested).
pub fn constrain(n: f64, low: f64, high: f64) -> f64 {
    n.max(low).min(high)
}

/// Linear interpolation between `start` and `stop` by `amt`.
pub fn lerp(start: f64, stop: f64, amt: f64) -> f64 {
    (stop - start) * amt + start
}

/// 2D Euclidean distance.
pub fn dist_2d(x1: f64, y1: f64, x2: f64, y2: f64) -> f64 {
    (x2 - x1).hypot(y2 - y1)
}

/// Degrees → radians.
pub fn radians(deg: f64) -> f64 {
    deg * std::f64::consts::PI / 180.0
}

/// Radians → degrees.
pub fn degrees(rad: f64) -> f64 {
    rad * 180.0 / std::f64::consts::PI
}

fn hash1(n: f64) -> f64 {
    let x = (n * 127.1 + 311.7).sin() * 43_758.545_312_3;
    x - x.floor()
}

/// Smooth 1D value noise in `[0, 1]`.
///
/// Non-finite coordinates return the neutral value `0.5` instead of `NaN`.
pub fn noise_1d(x: f64) -> f64 {
    if !x.is_finite() {
        return 0.5;
    }
    let i = x.floor();
    let f = x - i;
    let u = f * f * (3.0 - 2.0 * f);
    lerp(hash1(i), hash1(i + 1.0), u)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_and_constrains() {
        assert!((map_range(5.0, 0.0, 10.0, 0.0, 100.0) - 50.0).abs() < 1e-9);
        assert_eq!(constrain(15.0, 0.0, 10.0), 10.0);
        assert_eq!(constrain(-2.0, 0.0, 10.0), 0.0);
    }

    #[test]
    fn distance_and_angles() {
        assert!((dist_2d(0.0, 0.0, 3.0, 4.0) - 5.0).abs() < 1e-9);
        assert!((degrees(radians(180.0)) - 180.0).abs() < 1e-9);
    }

    #[test]
    fn noise_is_bounded() {
        for k in -20..20 {
            let v = noise_1d(k as f64 * 0.37);
            assert!((0.0..=1.0).contains(&v), "noise out of range: {v}");
        }
    }

    #[test]
    fn non_finite_inputs_are_handled_explicitly() {
        assert_eq!(map_range(f64::NAN, 0.0, 1.0, 5.0, 10.0), 5.0);
        assert_eq!(map_range(0.5, 0.0, f64::INFINITY, 5.0, 10.0), 5.0);
        assert!(map_range(0.5, 0.0, 1.0, f64::NAN, 10.0).is_nan());
        assert_eq!(constrain(f64::NAN, 0.0, 10.0), 0.0);
        assert_eq!(constrain(f64::INFINITY, 0.0, 10.0), 10.0);
        assert_eq!(constrain(f64::NEG_INFINITY, 0.0, 10.0), 0.0);
        assert_eq!(noise_1d(f64::NAN), 0.5);
        assert_eq!(noise_1d(f64::INFINITY), 0.5);
        assert!(lerp(0.0, 1.0, f64::NAN).is_nan(), "lerp stays loud on NaN");
    }
}
