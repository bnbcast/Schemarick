//! Zero-dependency serpentine length-matching meander generator for high-speed traces.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TracePt {
    pub x: f64,
    pub y: f64,
}

/// Geometry rules for serpentine length tuning (mirrors the TS `MeanderSpec`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MeanderSpec {
    pub amplitude_mm: f64,
    pub spacing_mm: f64,
    pub bend_radius_mm: f64,
    pub trace_width_mm: f64,
    pub clearance_mm: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct MeanderValidation {
    pub ok: bool,
    pub errors: Vec<String>,
    pub required_spacing_mm: f64,
    pub min_bend_radius_mm: f64,
}

fn finite_or(value: f64, fallback: f64) -> f64 {
    if value.is_finite() {
        value
    } else {
        fallback
    }
}

fn round4(value: f64) -> f64 {
    (value * 10_000.0).round() / 10_000.0
}

/// Validate a meander tuning spec: spacing must clear the neighbouring trace,
/// amplitude must leave room for two bend radii, and bend radius must be at
/// least half the trace width (rounded bends).
pub fn validate_meander_spec(spec: &MeanderSpec) -> MeanderValidation {
    let mut errors = Vec::new();
    let w = finite_or(spec.trace_width_mm, 0.2).max(0.01);
    let clearance = finite_or(spec.clearance_mm, 0.2).max(0.0);
    let spacing = finite_or(spec.spacing_mm, 0.0);
    let amplitude = finite_or(spec.amplitude_mm, 0.0);
    let bend = finite_or(spec.bend_radius_mm, 0.0);
    let required_spacing = w + clearance;
    let min_bend = w / 2.0;
    if amplitude <= 0.0 {
        errors.push("Meander amplitude must be positive.".to_string());
    }
    if spacing < required_spacing - 1e-9 {
        errors.push(format!(
            "Meander spacing {spacing} mm < trace + clearance {required_spacing} mm (self-clearance violation)."
        ));
    }
    if bend < min_bend - 1e-9 {
        errors.push(format!("Bend radius {bend} mm < half trace width {min_bend} mm."));
    }
    let fits_two_bends = amplitude < 2.0 * bend;
    if amplitude > 0.0 && fits_two_bends {
        errors.push(format!("Amplitude {amplitude} mm cannot host two {bend} mm rounded bends."));
    }
    MeanderValidation {
        ok: errors.is_empty(),
        errors,
        required_spacing_mm: required_spacing,
        min_bend_radius_mm: min_bend,
    }
}

fn point_to_segment(px: f64, py: f64, a: TracePt, b: TracePt) -> f64 {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let len_sq = dx * dx + dy * dy;
    let t = if len_sq <= 1e-12 {
        0.0
    } else {
        (((px - a.x) * dx + (py - a.y) * dy) / len_sq).clamp(0.0, 1.0)
    };
    (px - (a.x + t * dx)).hypot(py - (a.y + t * dy))
}

/// Build a serpentine path along `dir` with `legs` excursions (TS mirror).
pub fn build_meander_path(start: TracePt, dir: TracePt, legs: usize, spec: &MeanderSpec) -> Vec<TracePt> {
    let n = legs.max(1);
    let amp = finite_or(spec.amplitude_mm, 0.5).max(0.05);
    let width = finite_or(spec.trace_width_mm, 0.2).max(0.01);
    let clearance = finite_or(spec.clearance_mm, 0.2).max(0.0);
    // Even when the spec is invalid (or no detour fits), never build legs closer
    // than trace width + clearance: self-clearance is a hard invariant.
    let spacing = finite_or(spec.spacing_mm, 0.4)
        .max(0.05)
        .max(width + clearance);
    let raw_len = dir.x.hypot(dir.y);
    let len = if raw_len > 0.0 { raw_len } else { 1.0 };
    let ux = dir.x / len;
    let uy = dir.y / len;
    let nx = -uy;
    let ny = ux;
    let mut pts = vec![start];
    let mut cx = start.x;
    let mut cy = start.y;
    for i in 0..n {
        pts.push(TracePt { x: round4(cx + nx * amp), y: round4(cy + ny * amp) });
        pts.push(TracePt { x: round4(cx + nx * amp + ux * spacing), y: round4(cy + ny * amp + uy * spacing) });
        pts.push(TracePt { x: round4(cx + ux * spacing), y: round4(cy + uy * spacing) });
        cx += ux * spacing;
        cy += uy * spacing;
        if i + 1 < n {
            pts.push(TracePt { x: round4(cx + ux * spacing), y: round4(cy + uy * spacing) });
            cx += ux * spacing;
            cy += uy * spacing;
        }
    }
    pts.push(TracePt { x: round4(cx + ux * spacing), y: round4(cy + uy * spacing) });
    pts
}

/// Minimum distance between non-adjacent meander segments (mm).
pub fn meander_min_self_clearance(points: &[TracePt]) -> f64 {
    let segs: Vec<(TracePt, TracePt)> = points
        .windows(2)
        .filter_map(|w| match w {
            [a, b] => Some((*a, *b)),
            _ => None,
        })
        .collect();
    let mut min = f64::INFINITY;
    for (i, s) in segs.iter().enumerate() {
        for t in segs.iter().skip(i + 2) {
            let d = point_to_segment(s.0.x, s.0.y, t.0, t.1)
                .min(point_to_segment(s.1.x, s.1.y, t.0, t.1))
                .min(point_to_segment(t.0.x, t.0.y, s.0, s.1))
                .min(point_to_segment(t.1.x, t.1.y, s.0, s.1));
            if d < min {
                min = d;
            }
        }
    }
    if min.is_finite() {
        round4(min)
    } else {
        f64::INFINITY
    }
}

/// Generate a horizontal serpentine meander between `(x_start, y)` and `(x_end, y)`
/// adding approximately `extra_len` of copper path length.
pub fn generate_meander(
    x_start: f64,
    x_end: f64,
    y: f64,
    extra_len: f64,
    pitch: f64,
    max_amp: f64,
) -> Vec<TracePt> {
    let span = x_end - x_start;
    if extra_len <= 1e-6 || span.abs() < pitch * 2.0 || pitch <= 0.0 || max_amp <= 0.0 {
        return vec![TracePt { x: x_start, y }, TracePt { x: x_end, y }];
    }
    let dir = if span >= 0.0 { 1.0 } else { -1.0 };
    let lobes = ((span.abs() / pitch).floor() as usize).max(1);
    let amp = (extra_len / (2.0 * lobes as f64)).min(max_amp);
    let step = span.abs() / (lobes as f64);

    let mut pts = Vec::with_capacity(lobes * 4 + 2);
    pts.push(TracePt { x: x_start, y });
    for i in 0..lobes {
        let sign = if i % 2 == 0 { 1.0 } else { -1.0 };
        let x0 = x_start + dir * (i as f64) * step;
        let x1 = x0 + dir * step * 0.25;
        let x2 = x0 + dir * step * 0.75;
        let x3 = x0 + dir * step;
        pts.push(TracePt { x: x1, y: y + sign * amp });
        pts.push(TracePt { x: x2, y: y + sign * amp });
        pts.push(TracePt { x: x3, y });
    }
    pts
}

#[cfg(test)]
mod tests {
    use super::*;

    fn good_spec() -> MeanderSpec {
        MeanderSpec {
            amplitude_mm: 1.0,
            spacing_mm: 0.5,
            bend_radius_mm: 0.1,
            trace_width_mm: 0.2,
            clearance_mm: 0.2,
        }
    }

    #[test]
    fn adds_length_with_serpentine_lobes() {
        let pts = generate_meander(0.0, 20.0, 5.0, 16.0, 4.0, 3.0);
        let len: f64 = pts.windows(2).map(|w| (w[1].x - w[0].x).hypot(w[1].y - w[0].y)).sum();
        assert!(len > 25.0);
        assert_eq!(pts.first().copied(), Some(TracePt { x: 0.0, y: 5.0 }));
        assert_eq!(pts.last().copied(), Some(TracePt { x: 20.0, y: 5.0 }));
    }

    #[test]
    fn validates_self_clearance_amplitude_and_bend_radius() {
        let good = good_spec();
        let ok = validate_meander_spec(&good);
        assert!(ok.ok, "{:?}", ok.errors);
        assert!((ok.required_spacing_mm - 0.4).abs() < 1e-9);
        assert!((ok.min_bend_radius_mm - 0.1).abs() < 1e-9);

        let tight = validate_meander_spec(&MeanderSpec { spacing_mm: 0.3, ..good });
        assert!(!tight.ok);
        assert!(tight.errors.iter().any(|e| e.contains("self-clearance")));

        let flat = validate_meander_spec(&MeanderSpec { amplitude_mm: 0.1, ..good });
        assert!(!flat.ok);
        assert!(flat.errors.iter().any(|e| e.contains("rounded bends")));

        let sharp = validate_meander_spec(&MeanderSpec { bend_radius_mm: 0.02, ..good });
        assert!(!sharp.ok);
        assert!(sharp.errors.iter().any(|e| e.contains("Bend radius")));
    }

    #[test]
    fn built_serpentine_keeps_self_clearance() {
        let spec = good_spec();
        let path = build_meander_path(TracePt { x: 0.0, y: 0.0 }, TracePt { x: 1.0, y: 0.0 }, 4, &spec);
        assert!(path.len() > 5);
        assert!(meander_min_self_clearance(&path) >= 0.4 - 1e-6);
    }

    #[test]
    fn invalid_spacing_is_raised_to_the_clearance_invariant() {
        // spacing 0.1 < width 0.2 + clearance 0.2: the builder must not emit it.
        let spec = MeanderSpec { spacing_mm: 0.1, ..good_spec() };
        assert!(!validate_meander_spec(&spec).ok);
        let path = build_meander_path(TracePt { x: 0.0, y: 0.0 }, TracePt { x: 1.0, y: 0.0 }, 4, &spec);
        let min = meander_min_self_clearance(&path);
        assert!(min >= 0.4 - 1e-6, "self clearance {min} violates trace+clearance");
    }

    #[test]
    fn no_valid_detour_falls_back_to_a_straight_segment() {
        // Zero pitch / zero amplitude: generate_meander has no room for lobes.
        assert_eq!(
            generate_meander(0.0, 10.0, 2.0, 5.0, 0.0, 1.0),
            vec![TracePt { x: 0.0, y: 2.0 }, TracePt { x: 10.0, y: 2.0 }]
        );
        assert_eq!(
            generate_meander(0.0, 10.0, 2.0, 5.0, 1.0, 0.0),
            vec![TracePt { x: 0.0, y: 2.0 }, TracePt { x: 10.0, y: 2.0 }]
        );
        // Non-finite spec values never produce NaN coordinates.
        let spec = MeanderSpec {
            amplitude_mm: f64::NAN,
            spacing_mm: f64::INFINITY,
            bend_radius_mm: f64::NAN,
            trace_width_mm: f64::NAN,
            clearance_mm: f64::NAN,
        };
        let path = build_meander_path(TracePt { x: 0.0, y: 0.0 }, TracePt { x: 1.0, y: 0.0 }, 3, &spec);
        assert!(path.iter().all(|p| p.x.is_finite() && p.y.is_finite()));
    }
}
