//! Zero-dependency AutoCAD R12 DXF mechanical outline writer.

/// Emit a DXF `LINE` entity on the given layer in millimeters.
pub fn format_dxf_line(layer: &str, ax: f64, ay: f64, bx: f64, by: f64) -> String {
    format!(
        "0\nLINE\n8\n{layer}\n10\n{ax:.3}\n20\n{ay:.3}\n30\n0.0\n11\n{bx:.3}\n21\n{by:.3}\n31\n0.0\n"
    )
}

/// Emit a DXF `CIRCLE` entity on the given layer in millimeters.
pub fn format_dxf_circle(layer: &str, cx: f64, cy: f64, radius_mm: f64) -> String {
    format!("0\nCIRCLE\n8\n{layer}\n10\n{cx:.3}\n20\n{cy:.3}\n30\n0.0\n40\n{radius_mm:.3}\n")
}

/// Build a rectangular PCB mechanical outline DXF with optional corner mounting holes.
pub fn build_outline_dxf(width_mm: f64, height_mm: f64, hole_radius_mm: f64, inset_mm: f64) -> String {
    let mut out = String::from("0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n");
    out.push_str(&format_dxf_line("OUTLINE", 0.0, 0.0, width_mm, 0.0));
    out.push_str(&format_dxf_line("OUTLINE", width_mm, 0.0, width_mm, height_mm));
    out.push_str(&format_dxf_line("OUTLINE", width_mm, height_mm, 0.0, height_mm));
    out.push_str(&format_dxf_line("OUTLINE", 0.0, height_mm, 0.0, 0.0));
    if hole_radius_mm > 0.0 {
        for &(hx, hy) in &[
            (inset_mm, inset_mm),
            (width_mm - inset_mm, inset_mm),
            (inset_mm, height_mm - inset_mm),
            (width_mm - inset_mm, height_mm - inset_mm),
        ] {
            out.push_str(&format_dxf_circle("HOLES", hx, hy, hole_radius_mm));
        }
    }
    out.push_str("0\nENDSEC\n0\nEOF\n");
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emits_rectangular_dxf_with_holes() {
        let dxf = build_outline_dxf(50.0, 30.0, 1.6, 3.0);
        assert!(dxf.contains("SECTION\n2\nENTITIES"));
        assert!(dxf.matches("\nLINE\n").count() == 4);
        assert!(dxf.matches("\nCIRCLE\n").count() == 4);
        assert!(dxf.ends_with("EOF\n"));
    }
}
