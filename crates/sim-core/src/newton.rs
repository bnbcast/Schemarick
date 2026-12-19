//! Zero-dependency Newton-Raphson nonlinear solver for diode / series-resistor networks.

/// Solve the operating point voltage `Vd` (in volts) across a Shockley diode in series
/// with resistor `r_ohms` driven by voltage source `vs_volts`.
/// Uses damped Newton-Raphson with clamped exponent to guarantee finite convergence.
pub fn solve_diode_series(
    vs_volts: f64,
    r_ohms: f64,
    is_amps: f64,
    n_vt: f64,
    max_iters: usize,
) -> f64 {
    if !vs_volts.is_finite() || r_ohms <= 0.0 || is_amps <= 0.0 || n_vt <= 0.0 {
        return 0.0;
    }
    if vs_volts <= 0.0 {
        return vs_volts;
    }
    let mut vd = 0.65_f64.min(vs_volts);
    for _ in 0..max_iters.max(1) {
        let exp_arg = (vd / n_vt).clamp(-40.0, 40.0);
        let exp_v = exp_arg.exp();
        let id = is_amps * (exp_v - 1.0);
        let did = (is_amps / n_vt) * exp_v;
        // f(Vd) = id - (vs - Vd)/R = 0
        let f = id - (vs_volts - vd) / r_ohms;
        let df = did + 1.0 / r_ohms;
        let step = (f / df).clamp(-0.2, 0.2);
        vd = (vd - step).clamp(-0.5, vs_volts);
        if step.abs() < 1e-7 {
            break;
        }
    }
    vd
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solves_silicon_diode_forward_drop() {
        // 5V source through 330 ohm resistor into typical 1N4148-like silicon diode
        let vd = solve_diode_series(5.0, 330.0, 2.52e-9, 0.02585 * 1.752, 60);
        assert!(vd > 0.55 && vd < 0.85, "unexpected Vd={vd}");
    }
}
