//! Zero-dependency serpentine length-matching meander generator for high-speed traces.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TracePt {
    pub x: f64,
    pub y: f64,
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

    #[test]
    fn adds_length_with_serpentine_lobes() {
        let pts = generate_meander(0.0, 20.0, 5.0, 16.0, 4.0, 3.0);
        let len: f64 = pts.windows(2).map(|w| (w[1].x - w[0].x).hypot(w[1].y - w[0].y)).sum();
        assert!(len > 25.0);
        assert_eq!(pts.first().copied(), Some(TracePt { x: 0.0, y: 5.0 }));
        assert_eq!(pts.last().copied(), Some(TracePt { x: 20.0, y: 5.0 }));
    }
}
