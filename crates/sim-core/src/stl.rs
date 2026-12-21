//! Zero-dependency ASCII STL, Wavefront OBJ & glTF 2.0 3D PCB slab mesh builders.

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

fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };
        out.push(TABLE[b0 >> 2] as char);
        out.push(TABLE[((b0 & 0x03) << 4) | (b1 >> 4)] as char);
        out.push(if chunk.len() > 1 { TABLE[((b1 & 0x0f) << 2) | (b2 >> 6)] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[b2 & 0x3f] as char } else { '=' });
    }
    out
}

/// Build a self-contained glTF 2.0 JSON rectangular PCB slab (embedded base64 buffer, meters/mm scaled as raw units).
pub fn build_pcb_gltf(width_mm: f64, height_mm: f64, thickness_mm: f64) -> String {
    let w = width_mm.max(1.0) as f32;
    let h = height_mm.max(1.0) as f32;
    let t = thickness_mm.max(0.2) as f32;
    let verts: [[f32; 3]; 8] = [
        [0.0, 0.0, 0.0],
        [w, 0.0, 0.0],
        [w, h, 0.0],
        [0.0, h, 0.0],
        [0.0, 0.0, t],
        [w, 0.0, t],
        [w, h, t],
        [0.0, h, t],
    ];
    let indices: [u16; 36] = [
        0, 2, 1, 0, 3, 2, // bottom
        4, 5, 6, 4, 6, 7, // top
        0, 1, 5, 0, 5, 4, // front
        1, 2, 6, 1, 6, 5, // right
        2, 3, 7, 2, 7, 6, // back
        3, 0, 4, 3, 4, 7, // left
    ];
    let mut bin = Vec::with_capacity(8 * 12 + 36 * 2);
    for v in &verts {
        for c in v {
            bin.extend_from_slice(&c.to_le_bytes());
        }
    }
    for idx in &indices {
        bin.extend_from_slice(&idx.to_le_bytes());
    }
    let byte_len = bin.len(); // 96 + 72 = 168
    let b64 = base64_encode(&bin);
    format!(
        "{{\"asset\":{{\"version\":\"2.0\",\"generator\":\"schemarick-sim-core\"}},\"scene\":0,\"scenes\":[{{\"nodes\":[0]}}],\"nodes\":[{{\"mesh\":0,\"name\":\"PCB\"}}],\"meshes\":[{{\"primitives\":[{{\"attributes\":{{\"POSITION\":0}},\"indices\":1}}]}}],\"buffers\":[{{\"uri\":\"data:application/octet-stream;base64,{b64}\",\"byteLength\":{byte_len}}}],\"bufferViews\":[{{\"buffer\":0,\"byteOffset\":0,\"byteLength\":96,\"target\":34962}},{{\"buffer\":0,\"byteOffset\":96,\"byteLength\":72,\"target\":34963}}],\"accessors\":[{{\"bufferView\":0,\"componentType\":5126,\"count\":8,\"type\":\"VEC3\",\"min\":[0,0,0],\"max\":[{w},{h},{t}]}},{{\"bufferView\":1,\"componentType\":5123,\"count\":36,\"type\":\"SCALAR\"}}]}}"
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
        let gltf = build_pcb_gltf(50.0, 30.0, 1.6);
        assert!(gltf.contains("\"version\":\"2.0\""));
        assert!(gltf.contains("\"byteLength\":168"));
    }
}
