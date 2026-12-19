//! Zero-dependency Excellon metric drill file writer (PTH & NPTH).

/// Format a complete Excellon drill file (`METRIC,TZ`) for a single tool diameter and hole list.
pub fn build_excellon_drl(
    tool_dia_mm: f64,
    label: &str,
    holes_px: &[(f64, f64)],
    mm_per_px: f64,
) -> String {
    let mut out = String::from("M48\nMETRIC,TZ\n");
    out.push_str(&format!("; {label}: {}\n", holes_px.len()));
    out.push_str(&format!("T1C{tool_dia_mm:.3}\n%\nG90\nG05\nT1\n"));
    for &(x_px, y_px) in holes_px {
        out.push_str(&format!("X{:.3}Y{:.3}\n", x_px * mm_per_px, y_px * mm_per_px));
    }
    out.push_str("M30\n");
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_metric_pth_excellon() {
        let mm_per_px = 2.54 / 18.0;
        let drl = build_excellon_drl(0.8, "PTH Plated holes", &[(18.0, 36.0)], mm_per_px);
        assert!(drl.starts_with("M48\nMETRIC,TZ\n"));
        assert!(drl.contains("T1C0.800"));
        assert!(drl.contains("X2.540Y5.080"));
        assert!(drl.ends_with("M30\n"));
    }
}
