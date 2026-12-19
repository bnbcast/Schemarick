//! Zero-dependency thermal-relief spoke geometry generator for PCB ground-pour pads.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ThermalSpoke {
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub width: f64,
}

/// Generate 4 orthogonal (or 45°-rotated) thermal-relief spokes connecting a pad to a pour.
pub fn thermal_spokes(
    cx: f64,
    cy: f64,
    pad_radius: f64,
    clearance: f64,
    spoke_width: f64,
    diagonal: bool,
) -> [ThermalSpoke; 4] {
    let inner = pad_radius.max(0.1);
    let outer = inner + clearance.max(0.15);
    let base_angle = if diagonal { std::f64::consts::FRAC_PI_4 } else { 0.0 };
    let mut spokes = [ThermalSpoke {
        x1: 0.0,
        y1: 0.0,
        x2: 0.0,
        y2: 0.0,
        width: spoke_width.max(0.1),
    }; 4];
    for (i, spoke) in spokes.iter_mut().enumerate() {
        let ang = base_angle + (i as f64) * std::f64::consts::FRAC_PI_2;
        let (sin_a, cos_a) = ang.sin_cos();
        spoke.x1 = cx + inner * cos_a;
        spoke.y1 = cy + inner * sin_a;
        spoke.x2 = cx + outer * cos_a;
        spoke.y2 = cy + outer * sin_a;
    }
    spokes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_four_orthogonal_spokes() {
        let s = thermal_spokes(10.0, 20.0, 1.0, 0.4, 0.3, false);
        assert!((s[0].x1 - 11.0).abs() < 1e-9);
        assert!((s[0].x2 - 11.4).abs() < 1e-9);
        assert!((s[1].y2 - 21.4).abs() < 1e-9);
    }
}
