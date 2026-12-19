//! Zero-dependency ASCII STL & Wavefront OBJ 3D PCB slab mesh builders.

fn stl_tri(nx: f64, ny: f64, nz: f64, a: [f64; 3], b: [f64; 3], c: [f64; 3]) -> String {
    format!(
        "facet normal {nx} {ny} {nz}\n  outer loop\n    vertex {:.3} {:.3} {:.3}\n    vertex {:.3} {:.3} {:.3}\n    vertex {:.3} {:.3} {:.3}\n  endloop\nendfacet\n",
        a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]
    )
}

/// Build a watertight ASCII STL rectangular PCB slab in millimeters.
pub fn build_pcb_stl(width_mm: f64, height_mm: f64, thickness_mm: f64) -> String {
    let w = width_mm.max(1.0);
    let h = height_mm.max(1.0);
    let t = thickness_mm.max(0.2);
    let p = [
        [0.0, 0.0, 0.0],
        [w, 0.0, 0.0],
        [w, h, 0.0],
        [0.0, h, 0.0],
        [0.0, 0.0, t],
        [w, 0.0, t],
        [w, h, t],
        [0.0, h, t],
    ];
    let mut out = String::from("solid schemarick_pcb\n");
    out.push_str(&stl_tri(0.0, 0.0, -1.0, p[0], p[2], p[1]));
    out.push_str(&stl_tri(0.0, 0.0, -1.0, p[0], p[3], p[2]));
    out.push_str(&stl_tri(0.0, 0.0, 1.0, p[4], p[5], p[6]));
    out.push_str(&stl_tri(0.0, 0.0, 1.0, p[4], p[6], p[7]));
    out.push_str(&stl_tri(0.0, -1.0, 0.0, p[0], p[1], p[5]));
    out.push_str(&stl_tri(0.0, -1.0, 0.0, p[0], p[5], p[4]));
    out.push_str(&stl_tri(1.0, 0.0, 0.0, p[1], p[2], p[6]));
    out.push_str(&stl_tri(1.0, 0.0, 0.0, p[1], p[6], p[5]));
    out.push_str(&stl_tri(0.0, 1.0, 0.0, p[2], p[3], p[7]));
    out.push_str(&stl_tri(0.0, 1.0, 0.0, p[2], p[7], p[6]));
    out.push_str(&stl_tri(-1.0, 0.0, 0.0, p[3], p[0], p[4]));
    out.push_str(&stl_tri(-1.0, 0.0, 0.0, p[3], p[4], p[7]));
    out.push_str("endsolid schemarick_pcb\n");
    out
}

/// Build a Wavefront OBJ rectangular PCB slab in millimeters.
pub fn build_pcb_obj(width_mm: f64, height_mm: f64, thickness_mm: f64) -> String {
    let w = width_mm.max(1.0);
    let h = height_mm.max(1.0);
    let t = thickness_mm.max(0.2);
    format!(
        "# Schemarick PCB OBJ\nv 0 0 0\nv {w:.3} 0 0\nv {w:.3} {h:.3} 0\nv 0 {h:.3} 0\nv 0 0 {t:.3}\nv {w:.3} 0 {t:.3}\nv {w:.3} {h:.3} {t:.3}\nv 0 {h:.3} {t:.3}\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_twelve_triangle_stl_and_obj() {
        let stl = build_pcb_stl(50.0, 30.0, 1.6);
        assert_eq!(stl.matches("facet normal").count(), 12);
        let obj = build_pcb_obj(50.0, 30.0, 1.6);
        assert_eq!(obj.matches("\nv ").count(), 8);
        assert_eq!(obj.matches("\nf ").count(), 6);
    }
}
