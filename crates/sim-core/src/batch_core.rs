//! Pure-Rust kernels mirroring the roadmap batch helpers (no-panic, zero dependencies).
//!
//! Covers:
//! - Backward-Euler transient RC MNA solver (`solve_transient_rc`)
//! - Dense/sparse linear solver with partial pivoting (`solve_linear_system`)
//! - Ironbow false-color thermal gradient mapping (`temperature_to_rgb`)
//! - MIDI note-to-frequency conversion (`midi_to_hz`)
//! - PCM sample RMS and ADC quantization (`pcm_rms_and_peak_adc`)

/// Result of a single-node RC step transient simulation using backward Euler MNA.
#[derive(Debug, Clone, PartialEq)]
pub struct TransientRcResult {
    pub times_sec: Vec<f64>,
    pub node_voltages_v: Vec<f64>,
    pub branch_currents_a: Vec<f64>,
}

/// Solve an RC charging step response with backward Euler companion modeling.
pub fn solve_transient_rc(
    v_source: f64,
    resistance_ohm: f64,
    capacitance_f: f64,
    duration_sec: f64,
    steps: usize,
) -> TransientRcResult {
    let n = steps.max(2);
    let dt = duration_sec.max(1e-12) / (n as f64);
    let g_r = 1.0 / resistance_ohm.max(1e-6);
    let g_c = capacitance_f.max(1e-12) / dt;
    let denom = g_r + g_c;

    let mut times_sec = Vec::with_capacity(n + 1);
    let mut node_voltages_v = Vec::with_capacity(n + 1);
    let mut branch_currents_a = Vec::with_capacity(n + 1);
    let mut v_cap = 0.0_f64;

    for i in 0..=n {
        times_sec.push((i as f64) * dt);
        node_voltages_v.push(v_cap);
        branch_currents_a.push((v_source - v_cap) * g_r);
        let i_eq = g_c * v_cap;
        v_cap = (v_source * g_r + i_eq) / denom;
    }

    TransientRcResult {
        times_sec,
        node_voltages_v,
        branch_currents_a,
    }
}

/// Solve `A * x = b` via Gaussian elimination with partial pivoting (flat row-major matrix).
pub fn solve_linear_system(n: usize, matrix: &[f64], rhs: &[f64]) -> Option<Vec<f64>> {
    if matrix.len() != n.saturating_mul(n) || rhs.len() != n {
        return None;
    }
    let mut a = matrix.to_vec();
    let mut b = rhs.to_vec();

    for i in 0..n {
        let mut pivot_row = i;
        let mut pivot_abs = a[i * n + i].abs();
        for r in (i + 1)..n {
            let v = a[r * n + i].abs();
            if v > pivot_abs {
                pivot_abs = v;
                pivot_row = r;
            }
        }
        if pivot_row != i {
            for c in i..n {
                a.swap(i * n + c, pivot_row * n + c);
            }
            b.swap(i, pivot_row);
        }
        let diag = a[i * n + i];
        if diag.abs() < 1e-12 {
            continue;
        }
        for r in (i + 1)..n {
            let factor = a[r * n + i] / diag;
            if factor == 0.0 {
                continue;
            }
            for c in i..n {
                let sub = factor * a[i * n + c];
                a[r * n + c] -= sub;
            }
            let b_sub = factor * b[i];
            b[r] -= b_sub;
        }
    }

    let mut x = vec![0.0_f64; n];
    for i in (0..n).rev() {
        let mut sum = b[i];
        for c in (i + 1)..n {
            sum -= a[i * n + c] * x[c];
        }
        let diag = a[i * n + i];
        x[i] = if diag.abs() < 1e-12 { 0.0 } else { sum / diag };
    }
    Some(x)
}

/// Convert a temperature in Celsius into an RGB ironbow false-color tuple.
pub fn temperature_to_rgb(temp_c: f64, min_c: f64, max_c: f64) -> (u8, u8, u8) {
    let span = (max_c - min_c).max(1.0);
    let t = ((temp_c - min_c) / span).clamp(0.0, 1.0);
    let r = (510.0 * t).clamp(0.0, 255.0).round() as u8;
    let g = (510.0 * (t - 0.35)).clamp(0.0, 255.0).round() as u8;
    let b = (255.0 * (1.0 - 2.2 * (t - 0.25).abs())).clamp(0.0, 255.0).round() as u8;
    (r, g, b)
}

/// Convert a MIDI note number (69 = A4) to frequency in Hz.
pub fn midi_to_hz(note: i32) -> f64 {
    440.0 * 2.0_f64.powf(((note - 69) as f64) / 12.0)
}

/// Compute RMS amplitude and peak unsigned ADC reading for normalized `[-1.0, 1.0]` PCM samples.
pub fn pcm_rms_and_peak_adc(samples: &[f32], bit_depth: u32) -> (f64, u32) {
    if samples.is_empty() {
        return (0.0, 0);
    }
    let clamped_bits = bit_depth.clamp(1, 24);
    let max_val = ((1_u64 << clamped_bits) - 1) as f64;
    let mid = max_val * 0.5;
    let mut sum_sq = 0.0_f64;
    let mut peak = 0_u32;
    for &raw in samples {
        // NaN/Inf would otherwise poison the RMS and silently map to ADC 0.
        let s = if raw.is_finite() { (raw as f64).clamp(-1.0, 1.0) } else { 0.0 };
        sum_sq += s * s;
        let adc = (mid + s * mid).round().clamp(0.0, max_val) as u32;
        if adc > peak {
            peak = adc;
        }
    }
    ((sum_sq / (samples.len() as f64)).sqrt(), peak)
}

/// Outcome of an isolated batch run: successful results and per-job failures.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BatchReport<T> {
    pub results: Vec<(usize, T)>,
    pub failures: Vec<(usize, String)>,
}

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    if let Some(s) = payload.downcast_ref::<&str>() {
        (*s).to_string()
    } else if let Some(s) = payload.downcast_ref::<String>() {
        s.clone()
    } else {
        "non-string panic payload".to_string()
    }
}

/// Run every job, catching panics so one bad circuit cannot abort the batch.
///
/// On `wasm32` a panic aborts the module (`panic = "abort"`), so the real
/// isolation boundary there is the JS worker; this helper makes native/CLI
/// batches fault-tolerant and reports which job failed with what message.
pub fn run_isolated_jobs<T, F>(jobs: &[F]) -> BatchReport<T>
where
    F: Fn(usize) -> T + std::panic::UnwindSafe,
{
    let mut results = Vec::new();
    let mut failures = Vec::new();
    for (i, job) in jobs.iter().enumerate() {
        match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| job(i))) {
            Ok(value) => results.push((i, value)),
            Err(payload) => failures.push((i, panic_message(payload.as_ref()))),
        }
    }
    BatchReport { results, failures }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rc_charges_above_98_percent_at_5_tau() {
        let res = solve_transient_rc(5.0, 1000.0, 1e-6, 0.005, 50);
        let last = res.node_voltages_v.last().copied().unwrap_or(0.0);
        assert!(last > 4.9, "expected >4.9V, got {last}");
    }

    #[test]
    fn linear_system_solves_2x2() {
        let x = solve_linear_system(2, &[2.0, 1.0, 1.0, 3.0], &[5.0, 5.0]);
        assert!(x.is_some());
        if let Some(v) = x {
            assert!((v[0] - 2.0).abs() < 1e-6);
            assert!((v[1] - 1.0).abs() < 1e-6);
        }
    }

    #[test]
    fn midi_a4_is_440hz() {
        assert!((midi_to_hz(69) - 440.0).abs() < 1e-9);
    }

    #[test]
    fn thermal_rgb_in_range() {
        let (r, g, b) = temperature_to_rgb(80.0, 20.0, 100.0);
        assert_eq!(r, 255);
        assert!(g > 0);
        let _ = b;
    }

    #[test]
    fn batch_isolates_panicking_jobs() {
        let jobs: [fn(usize) -> usize; 3] = [
            |i| i * 10,
            |i| if i == 1 { panic!("bad circuit") } else { i },
            |i| i + 1,
        ];
        let report = run_isolated_jobs(&jobs);
        assert_eq!(report.results, vec![(0, 0), (2, 3)]);
        assert_eq!(report.failures.len(), 1);
        assert_eq!(report.failures[0].0, 1);
        assert!(report.failures[0].1.contains("bad circuit"));
    }

    #[test]
    fn kernels_are_bitwise_deterministic() {
        let a = solve_transient_rc(5.0, 1000.0, 1e-6, 0.005, 50);
        let b = solve_transient_rc(5.0, 1000.0, 1e-6, 0.005, 50);
        assert_eq!(a, b, "same inputs must give bit-identical traces");
        let samples = [0.1f32, -0.2, 0.3];
        assert_eq!(pcm_rms_and_peak_adc(&samples, 12), pcm_rms_and_peak_adc(&samples, 12));
    }

    #[test]
    fn pcm_ignores_non_finite_samples() {
        let clean = pcm_rms_and_peak_adc(&[0.5, -0.5], 8);
        let dirty = pcm_rms_and_peak_adc(&[0.5, f32::NAN, -0.5, f32::INFINITY], 8);
        assert!(dirty.0.is_finite() && clean.0.is_finite());
        assert_eq!(dirty.1, clean.1);
    }
}
