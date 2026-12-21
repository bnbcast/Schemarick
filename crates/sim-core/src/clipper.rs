//! Zero-dependency Sutherland-Hodgman polygon clipper for PCB copper-pour bounds.

use crate::geometry::Point2;

fn inside(p: Point2, a: Point2, b: Point2) -> bool {
    (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0.0
}

fn intersect(s: Point2, e: Point2, a: Point2, b: Point2) -> Point2 {
    let dc_x = a.x - b.x;
    let dc_y = a.y - b.y;
    let dp_x = s.x - e.x;
    let dp_y = s.y - e.y;
    let n1 = a.x * b.y - a.y * b.x;
    let n2 = s.x * e.y - s.y * e.x;
    let denom = dc_x * dp_y - dc_y * dp_x;
    if denom.abs() < 1e-12 {
        return s;
    }
    Point2::new(
        (n1 * dp_x - n2 * dc_x) / denom,
        (n1 * dp_y - n2 * dc_y) / denom,
    )
}

/// Clip `subject` polygon against a convex counter-clockwise `clip` polygon.
pub fn clip_polygon(subject: &[Point2], clip: &[Point2]) -> Vec<Point2> {
    if subject.is_empty() || clip.len() < 3 {
        return Vec::new();
    }
    let mut output = subject.to_vec();
    for i in 0..clip.len() {
        let a = clip[i];
        let b = clip[(i + 1) % clip.len()];
        let input = std::mem::take(&mut output);
        if input.is_empty() {
            break;
        }
        let mut s = input[input.len() - 1];
        for e in input {
            if inside(e, a, b) {
                if !inside(s, a, b) {
                    output.push(intersect(s, e, a, b));
                }
                output.push(e);
            } else if inside(s, a, b) {
                output.push(intersect(s, e, a, b));
            }
            s = e;
        }
    }
    output
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::polygon_signed_area;

    fn sq(x: f64, y: f64, size: f64) -> Vec<Point2> {
        vec![
            Point2::new(x, y),
            Point2::new(x + size, y),
            Point2::new(x + size, y + size),
            Point2::new(x, y + size),
        ]
    }

    fn assert_finite(points: &[Point2]) {
        for (i, p) in points.iter().enumerate() {
            assert!(
                p.x.is_finite() && p.y.is_finite(),
                "point {i} is not finite: ({}, {})",
                p.x,
                p.y
            );
        }
    }

    #[test]
    fn clips_overlapping_squares_to_exact_area() {
        let a = [
            Point2::new(0.0, 0.0),
            Point2::new(10.0, 0.0),
            Point2::new(10.0, 10.0),
            Point2::new(0.0, 10.0),
        ];
        let b = [
            Point2::new(5.0, 5.0),
            Point2::new(15.0, 5.0),
            Point2::new(15.0, 15.0),
            Point2::new(5.0, 15.0),
        ];
        let clipped = clip_polygon(&a, &b);
        assert!((polygon_signed_area(&clipped) - 25.0).abs() < 1e-9);
    }

    #[test]
    fn concave_subject_clips_to_exact_area() {
        let l_shape = [
            Point2::new(0.0, 0.0),
            Point2::new(4.0, 0.0),
            Point2::new(4.0, 1.0),
            Point2::new(1.0, 1.0),
            Point2::new(1.0, 4.0),
            Point2::new(0.0, 4.0),
        ];
        let clipped = clip_polygon(&l_shape, &sq(0.0, 0.0, 2.5));
        assert_finite(&clipped);
        // Inside the 2.5 mm window the L covers a 2.5×1 bar plus a 1×1.5 bar.
        let area = polygon_signed_area(&clipped);
        assert!((area - 4.0).abs() < 1e-9, "area {area}");
    }

    #[test]
    fn hole_ring_keeps_its_clockwise_winding() {
        let outer = sq(0.0, 0.0, 4.0);
        let hole_ccw = sq(1.0, 1.0, 2.0);
        let hole_cw: Vec<Point2> = hole_ccw.iter().rev().copied().collect();
        let window = sq(-1.0, -1.0, 10.0);
        let clipped_outer = clip_polygon(&outer, &window);
        let clipped_hole = clip_polygon(&hole_cw, &window);
        assert_finite(&clipped_outer);
        assert_finite(&clipped_hole);
        assert!(polygon_signed_area(&clipped_outer) > 0.0);
        assert!(
            polygon_signed_area(&clipped_hole) < 0.0,
            "hole winding must survive clipping"
        );
        let net = polygon_signed_area(&clipped_outer) + polygon_signed_area(&clipped_hole);
        assert!((net - 12.0).abs() < 1e-9, "net copper {net}");
    }

    #[test]
    fn self_intersecting_subject_stays_finite_and_bounded() {
        let bowtie = [
            Point2::new(0.0, 0.0),
            Point2::new(2.0, 2.0),
            Point2::new(2.0, 0.0),
            Point2::new(0.0, 2.0),
        ];
        let clipped = clip_polygon(&bowtie, &sq(-1.0, -1.0, 5.0));
        assert_finite(&clipped);
        assert!(clipped.len() >= 3);
        assert!(polygon_signed_area(&clipped).abs() <= 4.0 + 1e-9);
        // Partially outside: intersections at the crossing edge must stay finite.
        let partial = clip_polygon(&bowtie, &sq(1.0, -1.0, 5.0));
        assert_finite(&partial);
    }

    #[test]
    fn collinear_and_duplicate_edges_are_handled() {
        // Convex clip window carrying extra collinear vertices on two edges.
        let clip = [
            Point2::new(0.0, 0.0),
            Point2::new(1.0, 0.0),
            Point2::new(2.0, 0.0),
            Point2::new(2.0, 1.0),
            Point2::new(2.0, 2.0),
            Point2::new(0.0, 2.0),
        ];
        let clipped = clip_polygon(&sq(0.5, 0.5, 1.0), &clip);
        assert_finite(&clipped);
        assert!((polygon_signed_area(&clipped) - 1.0).abs() < 1e-9);

        // Zero-area collinear subject: finite output, no NaN from parallel edges.
        let line = [
            Point2::new(0.0, 0.0),
            Point2::new(1.0, 1.0),
            Point2::new(2.0, 2.0),
        ];
        assert_finite(&clip_polygon(&line, &sq(-1.0, -1.0, 4.0)));

        // Duplicate consecutive vertices are tolerated.
        let dup = [
            Point2::new(0.0, 0.0),
            Point2::new(0.0, 0.0),
            Point2::new(2.0, 0.0),
            Point2::new(2.0, 0.0),
            Point2::new(2.0, 2.0),
            Point2::new(0.0, 2.0),
        ];
        let clipped_dup = clip_polygon(&dup, &sq(-1.0, -1.0, 4.0));
        assert_finite(&clipped_dup);
        assert!((polygon_signed_area(&clipped_dup) - 4.0).abs() < 1e-9);
    }

    #[test]
    fn degenerate_inputs_return_empty_without_panicking() {
        assert!(clip_polygon(&[], &sq(0.0, 0.0, 1.0)).is_empty());
        assert!(
            clip_polygon(
                &sq(0.0, 0.0, 1.0),
                &[Point2::new(0.0, 0.0), Point2::new(1.0, 1.0)]
            )
            .is_empty()
        );
        assert!(clip_polygon(&sq(5.0, 5.0, 1.0), &sq(0.0, 0.0, 2.0)).is_empty());
    }

    #[test]
    fn offset_then_clip_stays_finite_for_pathological_rings() {
        use crate::geometry::offset_polygon;

        let l_shape = [
            Point2::new(0.0, 0.0),
            Point2::new(4.0, 0.0),
            Point2::new(4.0, 1.0),
            Point2::new(1.0, 1.0),
            Point2::new(1.0, 4.0),
            Point2::new(0.0, 4.0),
        ];
        let grown = offset_polygon(&l_shape, 0.5, 4.0);
        assert_finite(&grown);
        assert!(polygon_signed_area(&grown) > polygon_signed_area(&l_shape));
        let clipped = clip_polygon(&grown, &sq(-1.0, -1.0, 10.0));
        assert_finite(&clipped);
        assert!(polygon_signed_area(&clipped) > 0.0);

        // A hole ring (clockwise) offsets in its own frame without NaN.
        let hole_cw: Vec<Point2> = sq(1.0, 1.0, 2.0).into_iter().rev().collect();
        assert_finite(&offset_polygon(&hole_cw, 0.2, 4.0));

        // Self-intersecting and collinear rings: no panic, no NaN.
        let bowtie = [
            Point2::new(0.0, 0.0),
            Point2::new(2.0, 2.0),
            Point2::new(2.0, 0.0),
            Point2::new(0.0, 2.0),
        ];
        assert_finite(&offset_polygon(&bowtie, 0.1, 4.0));
        let collinear = [
            Point2::new(0.0, 0.0),
            Point2::new(1.0, 0.0),
            Point2::new(2.0, 0.0),
            Point2::new(2.0, 1.0),
            Point2::new(0.0, 1.0),
        ];
        assert_finite(&offset_polygon(&collinear, 0.1, 4.0));
    }
}
