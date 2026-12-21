/* Axis-aligned bounding-volume hierarchy (BVH) used as the DRC broad phase.
 * Mirrors the role of crates/sim-core/src/bvh.rs in the Rust core so the JS DRC
 * scales O(n log n) on large boards instead of testing every pair O(n²).
 */
import { aabbExpand, aabbOverlap, aabbUnion, type Aabb2 } from './drc-util.ts';

export interface BvhItem extends Aabb2 {
  id: string;
}

interface BvhNode {
  box: Aabb2;
  left?: BvhNode;
  right?: BvhNode;
  items?: BvhItem[];
}

export interface BvhScalingSample {
  n: number;
  candidatePairs: number;
  nodeVisits: number;
  pairRatio: number;
  visitRatio: number;
}

export interface BvhScalingReport {
  samples: BvhScalingSample[];
  /** True when 4x items causes far less than 16x pair growth (quadratic would be 16x). */
  subquadratic: boolean;
  details: string;
}

const LEAF_SIZE = 8;

export class Bvh2 {
  private readonly root: BvhNode | null;
  private readonly itemCount: number;
  private lastVisits = 0;

  private constructor(root: BvhNode | null, itemCount: number) {
    this.root = root;
    this.itemCount = itemCount;
  }

  static build(items: ReadonlyArray<BvhItem>): Bvh2 {
    return new Bvh2(items.length === 0 ? null : Bvh2.buildNode([...items]), items.length);
  }

  private static buildNode(items: BvhItem[]): BvhNode {
    const first = items[0];
    if (!first) throw new Error('BVH node requires at least one item.');
    const box = items.reduce<Aabb2>((acc, item) => aabbUnion(acc, item), first);
    if (items.length <= LEAF_SIZE) return { box, items };
    const width = box.maxX - box.minX;
    const height = box.maxY - box.minY;
    const axis = width >= height ? 'x' : 'y';
    items.sort((a, b) => (axis === 'x' ? (a.minX + a.maxX) - (b.minX + b.maxX) : (a.minY + a.maxY) - (b.minY + b.maxY)));
    const mid = Math.floor(items.length / 2);
    return {
      box,
      left: Bvh2.buildNode(items.slice(0, mid)),
      right: Bvh2.buildNode(items.slice(mid))
    };
  }

  get size(): number {
    return this.itemCount;
  }

  get lastQueryNodeVisits(): number {
    return this.lastVisits;
  }

  /** All items whose box overlaps `query` (optionally grown by a clearance margin). */
  query(query: Aabb2, margin = 0): BvhItem[] {
    const out: BvhItem[] = [];
    const target = margin === 0 ? query : aabbExpand(query, margin);
    this.lastVisits = 0;
    const visit = (node: BvhNode | undefined): void => {
      if (!node) return;
      this.lastVisits++;
      if (!aabbOverlap(node.box, target)) return;
      if (node.items) {
        for (const item of node.items) if (aabbOverlap(item, target)) out.push(item);
        return;
      }
      visit(node.left);
      visit(node.right);
    };
    visit(this.root ?? undefined);
    return out;
  }

  get depth(): number {
    const measure = (node: BvhNode | undefined): number => (node ? 1 + Math.max(measure(node.left), measure(node.right)) : 0);
    return measure(this.root ?? undefined);
  }
}

/**
 * Counts broad-phase candidate pairs for a set of boxes, i.e. how many pairs the
 * clearance checker would actually measure. With a BVH this grows ~O(n log n);
 * a naive all-pairs loop would be n(n-1)/2.
 */
export function countBroadPhasePairs(items: ReadonlyArray<BvhItem>, margin = 0): { pairs: number; nodeVisits: number } {
  const tree = Bvh2.build(items);
  let pairs = 0;
  let nodeVisits = 0;
  for (const item of items) {
    const hits = tree.query(item, margin);
    nodeVisits += tree.lastQueryNodeVisits;
    pairs += hits.filter((h) => h.id !== item.id).length;
  }
  return { pairs: pairs / 2, nodeVisits };
}

/** Deterministic scattered boxes for scaling measurements. */
export function makeScalingItems(n: number): BvhItem[] {
  const out: BvhItem[] = [];
  const side = Math.ceil(Math.sqrt(n));
  const pitch = 2;
  for (let i = 0; i < n; i++) {
    const x = (i % side) * pitch;
    const y = Math.floor(i / side) * pitch;
    out.push({ id: `b${i}`, minX: x, minY: y, maxX: x + 0.5, maxY: y + 0.5 });
  }
  return out;
}

export function measureBvhScaling(
  sizes: ReadonlyArray<number> = [100, 400, 1600],
  margin = 1.0,
  factory: (n: number) => BvhItem[] = makeScalingItems
): BvhScalingReport {
  const samples: BvhScalingSample[] = [];
  for (const n of sizes) {
    const { pairs, nodeVisits } = countBroadPhasePairs(factory(n), margin);
    const prev = samples[samples.length - 1];
    samples.push({
      n,
      candidatePairs: pairs,
      nodeVisits,
      pairRatio: prev ? Math.round((pairs / Math.max(1, prev.candidatePairs)) * 100) / 100 : 1,
      visitRatio: prev ? Math.round((nodeVisits / Math.max(1, prev.nodeVisits)) * 100) / 100 : 1
    });
  }
  const last = samples[samples.length - 1];
  const first = samples[0];
  const sizeRatio = last && first ? last.n / first.n : 1;
  const pairRatio = last && first ? last.candidatePairs / Math.max(1, first.candidatePairs) : 1;
  const quadraticRatio = sizeRatio * sizeRatio;
  return {
    samples,
    subquadratic: pairRatio < quadraticRatio * 0.5,
    details: `n×${sizeRatio}: candidate pairs ×${pairRatio.toFixed(2)} vs quadratic ×${quadraticRatio.toFixed(2)}`
  };
}
