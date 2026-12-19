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
}
