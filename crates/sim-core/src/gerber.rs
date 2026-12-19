//! Zero-dependency RS-274X Gerber & Excellon drill helper primitives for Schemarick.

/// Convert a pixel coordinate into RS-274X 4.4 metric format (0.0001 mm units).
pub fn px_to_gerber_44(px: f64, mm_per_px: f64) -> i64 {
    (px * mm_per_px * 10_000.0).round() as i64
}

/// Format an RS-274X flash command (`D03*`) for a pad coordinate.
pub fn format_flash(x_px: f64, y_px: f64, mm_per_px: f64) -> String {
    let x = px_to_gerber_44(x_px, mm_per_px);
    let y = px_to_gerber_44(y_px, mm_per_px);
    format!("X{x}Y{y}D03*\n")
}

/// Format an RS-274X straight trace segment (`D02*` move + `D01*` draw).
pub fn format_trace(x1: f64, y1: f64, x2: f64, y2: f64, mm_per_px: f64) -> String {
    let ax = px_to_gerber_44(x1, mm_per_px);
    let ay = px_to_gerber_44(y1, mm_per_px);
    let bx = px_to_gerber_44(x2, mm_per_px);
    let by = px_to_gerber_44(y2, mm_per_px);
    format!("X{ax}Y{ay}D02*\nX{bx}Y{by}D01*\n")
}

/// Format an Excellon metric drill hit (`X...Y...`).
pub fn format_drill(x_px: f64, y_px: f64, mm_per_px: f64) -> String {
    format!("X{:.3}Y{:.3}\n", x_px * mm_per_px, y_px * mm_per_px)
}

/// Build a complete RS-274X / X2 Gerber layer document with pad flashes and trace segments.
pub fn build_gerber_layer(
    title: &str,
    pads_px: &[(f64, f64)],
    traces_px: &[(f64, f64, f64, f64)],
    mm_per_px: f64,
) -> String {
    let mut out = format!(
        "%FSLAX44Y44*%\n%MOMM*%\nG04 Schemarick {title}*\n%ADD10C,1.5000*%\n%ADD12C,0.4000*%\nG01*\nD10*\n"
    );
    for &(x, y) in pads_px {
        out.push_str(&format_flash(x, y, mm_per_px));
    }
    out.push_str("D12*\n");
    for &(x1, y1, x2, y2) in traces_px {
        out.push_str(&format_trace(x1, y1, x2, y2, mm_per_px));
    }
    out.push_str("M02*\n");
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_pitch_pixels_to_metric_44() {
        let mm_per_px = 2.54 / 18.0;
        assert_eq!(px_to_gerber_44(18.0, mm_per_px), 25_400);
        assert_eq!(format_flash(18.0, 0.0, mm_per_px), "X25400Y0D03*\n");
        assert_eq!(format_drill(18.0, 36.0, mm_per_px), "X2.540Y5.080\n");
        let layer = build_gerber_layer("Top Copper", &[(18.0, 0.0)], &[(0.0, 0.0, 18.0, 0.0)], mm_per_px);
        assert!(layer.starts_with("%FSLAX44Y44*%"));
        assert!(layer.ends_with("M02*\n"));
    }
}
