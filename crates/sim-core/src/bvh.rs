//! Zero-dependency 2D spatial BVH for fast DRC clearance & overlap queries.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Aabb2 {
    pub id: u32,
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl Aabb2 {
    pub fn overlaps(&self, other: &Self, clearance: f64) -> bool {
        self.min_x - clearance <= other.max_x
            && self.max_x + clearance >= other.min_x
            && self.min_y - clearance <= other.max_y
            && self.max_y + clearance >= other.min_y
    }

    fn union(&self, other: &Self) -> Self {
        Self {
            id: u32::MAX,
            min_x: self.min_x.min(other.min_x),
            min_y: self.min_y.min(other.min_y),
            max_x: self.max_x.max(other.max_x),
            max_y: self.max_y.max(other.max_y),
        }
    }

    fn center_x(&self) -> f64 {
        0.5 * (self.min_x + self.max_x)
    }

    fn center_y(&self) -> f64 {
        0.5 * (self.min_y + self.max_y)
    }
}

struct Node {
    bounds: Aabb2,
    left: Option<usize>,
    right: Option<usize>,
    leaf_item: Option<Aabb2>,
}

/// Flat arena-allocated 2D bounding volume hierarchy.
pub struct Bvh2 {
    nodes: Vec<Node>,
    root: Option<usize>,
}

impl Bvh2 {
    pub fn build(mut items: Vec<Aabb2>) -> Self {
        let mut nodes = Vec::with_capacity(items.len().saturating_mul(2));
        let root = if items.is_empty() {
            None
        } else {
            Some(Self::build_rec(&mut nodes, &mut items))
        };
        Self { nodes, root }
    }

    fn build_rec(nodes: &mut Vec<Node>, slice: &mut [Aabb2]) -> usize {
        if slice.len() == 1 {
            let idx = nodes.len();
            nodes.push(Node {
                bounds: slice[0],
                left: None,
                right: None,
                leaf_item: Some(slice[0]),
            });
            return idx;
        }

        let mut bounds = slice[0];
        for item in &slice[1..] {
            bounds = bounds.union(item);
        }
        let span_x = bounds.max_x - bounds.min_x;
        let span_y = bounds.max_y - bounds.min_y;
        if span_x >= span_y {
            slice.sort_unstable_by(|a, b| a.center_x().total_cmp(&b.center_x()));
        } else {
            slice.sort_unstable_by(|a, b| a.center_y().total_cmp(&b.center_y()));
        }
        let mid = slice.len() / 2;
        let left = Self::build_rec(nodes, &mut slice[..mid]);
        let right = Self::build_rec(nodes, &mut slice[mid..]);
        let idx = nodes.len();
        nodes.push(Node {
            bounds,
            left: Some(left),
            right: Some(right),
            leaf_item: None,
        });
        idx
    }

    /// Return all item IDs whose bounding box is within `clearance` of `query`.
    pub fn query_clearance(&self, query: &Aabb2, clearance: f64) -> Vec<u32> {
        let mut hits = Vec::new();
        let Some(root) = self.root else { return hits };
        let mut stack = vec![root];
        while let Some(ni) = stack.pop() {
            let node = &self.nodes[ni];
            if !node.bounds.overlaps(query, clearance) {
                continue;
            }
            if let Some(item) = node.leaf_item {
                if item.id != query.id {
                    hits.push(item.id);
                }
            } else {
                if let Some(l) = node.left {
                    stack.push(l);
                }
                if let Some(r) = node.right {
                    stack.push(r);
                }
            }
        }
        hits
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_nearby_boxes_within_clearance() {
        let items = vec![
            Aabb2 { id: 0, min_x: 0.0, min_y: 0.0, max_x: 10.0, max_y: 10.0 },
            Aabb2 { id: 1, min_x: 12.0, min_y: 0.0, max_x: 20.0, max_y: 10.0 },
            Aabb2 { id: 2, min_x: 100.0, min_y: 100.0, max_x: 110.0, max_y: 110.0 },
        ];
        let bvh = Bvh2::build(items.clone());
        assert_eq!(bvh.query_clearance(&items[0], 3.0), vec![1]);
        assert!(bvh.query_clearance(&items[0], 1.0).is_empty());
    }
}
