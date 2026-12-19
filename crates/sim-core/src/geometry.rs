//! Zero-dependency 2D geometry kernel primitives (points, segments, polygon area, miter joins).

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Point2 {
    pub x: f64,
    pub y: f64,
}

impl Point2 {
    pub const fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }

    pub fn dist(self, other: Self) -> f64 {
        (other.x - self.x).hypot(other.y - self.y)
    }
}

/// Shortest Euclidean distance from point `p` to line segment `a`–`b`.
pub fn point_to_segment_dist(p: Point2, a: Point2, b: Point2) -> f64 {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let len_sq = dx * dx + dy * dy;
    if len_sq <= 1e-12 {
        return p.dist(a);
    }
    let t = (((p.x - a.x) * dx + (p.y - a.y) * dy) / len_sq).clamp(0.0, 1.0);
    p.dist(Point2::new(a.x + t * dx, a.y + t * dy))
}

/// Signed area of a simple polygon (shoelace formula; positive = counter-clockwise).
pub fn polygon_signed_area(pts: &[Point2]) -> f64 {
    if pts.len() < 3 {
        return 0.0;
    }
    let mut sum = 0.0;
    for i in 0..pts.len() {
        let a = pts[i];
        let b = pts[(i + 1) % pts.len()];
        sum += a.x * b.y - b.x * a.y;
    }
    0.5 * sum
}

/// Expand or shrink an axis-aligned rectangle `(min_x, min_y, max_x, max_y)` by `offset`.
pub fn offset_aabb(min_x: f64, min_y: f64, max_x: f64, max_y: f64, offset: f64) -> (f64, f64, f64, f64) {
    (min_x - offset, min_y - offset, max_x + offset, max_y + offset)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_segment_distance_and_area() {
        let d = point_to_segment_dist(Point2::new(5.0, 3.0), Point2::new(0.0, 0.0), Point2::new(10.0, 0.0));
        assert!((d - 3.0).abs() < 1e-9);
        let sq = [
            Point2::new(0.0, 0.0),
            Point2::new(10.0, 0.0),
            Point2::new(10.0, 10.0),
            Point2::new(0.0, 10.0),
        ];
        assert!((polygon_signed_area(&sq) - 100.0).abs() < 1e-9);
    }
}
