//! Zero-dependency iterative radix-2 Cooley-Tukey FFT & magnitude spectrum DSP helper.

use std::f64::consts::PI;

/// In-place radix-2 Cooley-Tukey FFT over `(re, im)` slices whose length must be a power of 2.
///
/// Operates on the shorter of the two slices and is a no-op for non-power-of-two
/// lengths, so it can never index out of bounds or overflow its stage counter.
pub fn fft_in_place(re: &mut [f64], im: &mut [f64]) {
    let n = re.len().min(im.len());
    if n <= 1 || !n.is_power_of_two() {
        return;
    }

    // Bit-reversal permutation
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while (j & bit) != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }

    // Butterfly stages
    let mut len = 2usize;
    while len <= n {
        let ang = -2.0 * PI / (len as f64);
        let wlen_r = ang.cos();
        let wlen_i = ang.sin();
        let half = len >> 1;
        let mut start = 0usize;
        while start < n {
            let mut wr = 1.0;
            let mut wi = 0.0;
            for k in 0..half {
                let u_r = re[start + k];
                let u_i = im[start + k];
                let v_r = re[start + k + half] * wr - im[start + k + half] * wi;
                let v_i = re[start + k + half] * wi + im[start + k + half] * wr;
                re[start + k] = u_r + v_r;
                im[start + k] = u_i + v_i;
                re[start + k + half] = u_r - v_r;
                im[start + k + half] = u_i - v_i;
                let next_wr = wr * wlen_r - wi * wlen_i;
                wi = wr * wlen_i + wi * wlen_r;
                wr = next_wr;
            }
            start += len;
        }
        len = match len.checked_mul(2) {
            Some(next) => next,
            None => break,
        };
    }
}

/// Compute single-sided magnitude spectrum of a real signal (length power of 2).
///
/// Returns an empty spectrum for empty, non-power-of-two, or non-finite input so
/// a single NaN sample cannot silently poison every downstream bin.
pub fn magnitude_spectrum(samples: &[f64]) -> Vec<f64> {
    let n = samples.len();
    if n == 0 || !n.is_power_of_two() || samples.iter().any(|s| !s.is_finite()) {
        return Vec::new();
    }
    let mut re = samples.to_vec();
    let mut im = vec![0.0; n];
    fft_in_place(&mut re, &mut im);
    let scale = 1.0 / (n as f64);
    (0..n / 2).map(|k| re[k].hypot(im[k]) * scale).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_single_sine_bin() {
        let n = 16;
        let samples: Vec<f64> = (0..n).map(|i| (2.0 * PI * 3.0 * (i as f64) / (n as f64)).sin()).collect();
        let spec = magnitude_spectrum(&samples);
        assert_eq!(spec.len(), 8);
        assert!(spec[3] > 0.49);
        assert!(spec[1] < 1e-9);
    }

    #[test]
    fn non_power_of_two_and_mismatched_lengths_are_safe_noops() {
        let mut re = [1.0, 2.0, 3.0];
        let mut im = [0.0; 5];
        fft_in_place(&mut re, &mut im);
        assert_eq!(re, [1.0, 2.0, 3.0], "non-power-of-two must not be touched");
        assert!(magnitude_spectrum(&re).is_empty());

        let mut re = [1.0, 2.0, 3.0, 4.0];
        let mut im = [0.0, 0.0];
        fft_in_place(&mut re, &mut im);
        assert!(re.iter().all(|v| v.is_finite()));
    }

    #[test]
    fn non_finite_samples_do_not_poison_the_spectrum() {
        assert!(magnitude_spectrum(&[0.0, f64::NAN, 0.0, 0.0]).is_empty());
        assert!(magnitude_spectrum(&[0.0, f64::INFINITY, 0.0, 0.0]).is_empty());
    }

    #[test]
    fn impulse_has_flat_unit_spectrum() {
        let mut samples = vec![0.0; 8];
        samples[0] = 8.0;
        let spec = magnitude_spectrum(&samples);
        assert_eq!(spec.len(), 4);
        for (k, mag) in spec.iter().enumerate() {
            assert!((mag - 1.0).abs() < 1e-12, "bin {k} = {mag}");
        }
    }
}
