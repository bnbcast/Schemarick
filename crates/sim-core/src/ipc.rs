//! Zero-dependency IPC-D-356 bare-board electrical test netlist writer.

/// Format a signed coordinate in tenths of a mil (`+000000` / `-000000`).
pub fn format_ipc_coord(px: f64, mm_per_px: f64) -> String {
    let mil_per_mm = 1000.0 / 25.4;
    let tenths_mil = (px * mm_per_px * mil_per_mm * 10.0).round() as i64;
    let sign = if tenths_mil >= 0 { '+' } else { '-' };
    format!("{sign}{:06}", tenths_mil.abs())
}

/// Format a single IPC-D-356 record (`317...`) for a through-hole test pad.
pub fn format_ipc_record(
    net_name: &str,
    refdes: &str,
    pin_id: &str,
    x_px: f64,
    y_px: f64,
    mm_per_px: f64,
) -> String {
    let net: String = net_name.chars().take(14).collect();
    let r: String = refdes.to_ascii_uppercase().chars().take(6).collect();
    let p: String = pin_id.chars().take(4).collect();
    let x = format_ipc_coord(x_px, mm_per_px);
    let y = format_ipc_coord(y_px, mm_per_px);
    format!("317{net:<14}{r:<6}-{p:<4}D0315PA00X{x}Y{y}X0000Y0000R000 S3\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_ipc_pitch_coordinate() {
        let mm_per_px = 2.54 / 18.0;
        assert_eq!(format_ipc_coord(18.0, mm_per_px), "+001000");
        assert_eq!(format_ipc_coord(-18.0, mm_per_px), "-001000");
        let rec = format_ipc_record("N1", "r1", "1", 18.0, 36.0, mm_per_px);
        assert!(rec.starts_with("317N1"));
        assert!(rec.contains("R1    -1   "));
        assert!(rec.contains("X+001000Y+002000"));
    }
}
