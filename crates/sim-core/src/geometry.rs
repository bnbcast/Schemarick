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

/// Union of two axis-aligned rectangles.
pub fn aabb_union(a: (f64, f64, f64, f64), b: (f64, f64, f64, f64)) -> (f64, f64, f64, f64) {
    (a.0.min(b.0), a.1.min(b.1), a.2.max(b.2), a.3.max(b.3))
}

/// Intersection of two axis-aligned rectangles, or `None` if disjoint.
pub fn aabb_intersect(a: (f64, f64, f64, f64), b: (f64, f64, f64, f64)) -> Option<(f64, f64, f64, f64)> {
    let min_x = a.0.max(b.0);
    let min_y = a.1.max(b.1);
    let max_x = a.2.min(b.2);
    let max_y = a.3.min(b.3);
    if min_x <= max_x && min_y <= max_y {
        Some((min_x, min_y, max_x, max_y))
    } else {
        None
    }
}

/// Compute a clamped miter join offset point for three consecutive vertices `prev -> curr -> next`.
pub fn miter_join(prev: Point2, curr: Point2, next: Point2, offset: f64, miter_limit: f64) -> Point2 {
    let v1x = curr.x - prev.x;
    let v1y = curr.y - prev.y;
    let l1 = v1x.hypot(v1y);
    let v2x = next.x - curr.x;
    let v2y = next.y - curr.y;
    let l2 = v2x.hypot(v2y);
    if l1 <= 1e-12 || l2 <= 1e-12 {
        return curr;
    }
    let n1x = v1y / l1;
    let n1y = -v1x / l1;
    let n2x = v2y / l2;
    let n2y = -v2x / l2;
    let bx = n1x + n2x;
    let by = n1y + n2y;
    let bl = bx.hypot(by);
    if bl <= 1e-12 {
        return Point2::new(curr.x + n1x * offset, curr.y + n1y * offset);
    }
    let ux = bx / bl;
    let uy = by / bl;
    let dot = (ux * n1x + uy * n1y).abs().max(1.0 / miter_limit.max(1.0));
    let scale = offset / dot;
    Point2::new(curr.x + ux * scale, curr.y + uy * scale)
}

/// Offset a closed simple polygon outward (positive `offset`) or inward (negative) using clamped miter joins.
pub fn offset_polygon(pts: &[Point2], offset: f64, miter_limit: f64) -> Vec<Point2> {
    let n = pts.len();
    if n < 3 {
        return pts.to_vec();
    }
    (0..n)
        .map(|i| {
            let prev = pts[(i + n - 1) % n];
            let curr = pts[i];
            let next = pts[(i + 1) % n];
            miter_join(prev, curr, next, offset, miter_limit)
        })
        .collect()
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

    #[test]
    fn offsets_polygon_and_aabb_booleans() {
        let u = aabb_union((0.0, 0.0, 5.0, 5.0), (3.0, 2.0, 8.0, 9.0));
        assert_eq!(u, (0.0, 0.0, 8.0, 9.0));
        assert_eq!(aabb_intersect((0.0, 0.0, 5.0, 5.0), (3.0, 2.0, 8.0, 9.0)), Some((3.0, 2.0, 5.0, 5.0)));
        assert_eq!(aabb_intersect((0.0, 0.0, 1.0, 1.0), (5.0, 5.0, 6.0, 6.0)), None);
        let sq = [
            Point2::new(0.0, 0.0),
            Point2::new(10.0, 0.0),
            Point2::new(10.0, 10.0),
            Point2::new(0.0, 10.0),
        ];
        let out = offset_polygon(&sq, 1.0, 4.0);
        assert_eq!(out.len(), 4);
        assert!((polygon_signed_area(&out) - 144.0).abs() < 1e-6);
    }
}
