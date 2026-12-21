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
        // Recursion is structurally bounded: the median split halves the slice,
        // so depth <= ceil(log2(n)) + 1 for any n that fits in memory. No
        // explicit cap is needed (and a cap would have to drop items).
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

    /// Height of the tree (0 for an empty BVH). The median split keeps this
    /// O(log n), which is what makes clearance queries scale on large boards.
    pub fn depth(&self) -> usize {
        fn measure(nodes: &[Node], index: Option<usize>) -> usize {
            match index.and_then(|i| nodes.get(i)) {
                None => 0,
                Some(node) => 1 + measure(nodes, node.left).max(measure(nodes, node.right)),
            }
        }
        measure(&self.nodes, self.root)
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

    #[test]
    fn broad_phase_stays_subquadratic_on_large_sets() {
        let n = 2000usize;
        let items: Vec<Aabb2> = (0..n)
            .map(|i| {
                let x = i as f64 * 2.0;
                Aabb2 { id: i as u32, min_x: x, min_y: 0.0, max_x: x + 0.5, max_y: 0.5 }
            })
            .collect();
        let bvh = Bvh2::build(items.clone());

        let log2 = (n as f64).log2().ceil() as usize;
        assert!(bvh.depth() <= log2 * 2 + 1, "depth {} should be O(log n) for n={n}", bvh.depth());

        // Every query only returns the adjacent boxes: O(n) hits instead of n*(n-1)/2 pairs.
        let total_hits: usize = items.iter().map(|item| bvh.query_clearance(item, 2.0).len()).sum();
        assert!(total_hits > 0);
        assert!(total_hits <= 2 * n, "broad phase returned {total_hits} hits for n={n}, expected O(n)");
        assert_eq!(bvh.query_clearance(&items[0], 2.0), vec![1]);
    }

    #[test]
    fn handles_empty_degenerate_duplicate_and_nan_inputs() {
        let empty = Bvh2::build(Vec::new());
        assert_eq!(empty.depth(), 0);
        let probe = Aabb2 { id: 0, min_x: 0.0, min_y: 0.0, max_x: 0.0, max_y: 0.0 };
        assert!(empty.query_clearance(&probe, 0.0).is_empty());

        // Zero-area boxes with identical centroids must still split and query.
        let point = Aabb2 { id: 7, min_x: 1.0, min_y: 1.0, max_x: 1.0, max_y: 1.0 };
        let duplicates = vec![point, Aabb2 { id: 8, ..point }, Aabb2 { id: 9, ..point }];
        let bvh = Bvh2::build(duplicates);
        let hits = bvh.query_clearance(&point, 0.0);
        assert_eq!(hits.len(), 2, "all duplicates within clearance, self excluded");
        assert!(!hits.contains(&7));

        // NaN coordinates must not panic or corrupt the arena.
        let nan_items = vec![
            Aabb2 { id: 0, min_x: f64::NAN, min_y: 0.0, max_x: 1.0, max_y: 1.0 },
            Aabb2 { id: 1, min_x: 0.0, min_y: 0.0, max_x: 1.0, max_y: 1.0 },
        ];
        let bvh = Bvh2::build(nan_items);
        assert_eq!(bvh.depth(), 2);
        for id in bvh.query_clearance(&probe, 1.0) {
            assert!(id <= 1, "query returned an item id that was never inserted: {id}");
        }
    }
}
