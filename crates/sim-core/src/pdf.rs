//! Zero-dependency single-page PDF 1.4 vector writer for 1:1 etch masks & schematics.

const PT_PER_MM: f64 = 72.0 / 25.4;

/// Single-page vector PDF builder using millimeter coordinates from bottom-left origin.
pub struct PdfDoc {
    width_pt: f64,
    height_pt: f64,
    ops: String,
}

impl PdfDoc {
    pub fn new_mm(width_mm: f64, height_mm: f64) -> Self {
        let w = if width_mm.is_finite() { width_mm.max(10.0) } else { 100.0 };
        let h = if height_mm.is_finite() { height_mm.max(10.0) } else { 100.0 };
        Self {
            width_pt: w * PT_PER_MM,
            height_pt: h * PT_PER_MM,
            ops: String::new(),
        }
    }

    pub fn line_mm(&mut self, x1: f64, y1: f64, x2: f64, y2: f64, stroke_mm: f64) {
        if !(x1.is_finite() && y1.is_finite() && x2.is_finite() && y2.is_finite() && stroke_mm.is_finite()) {
            return;
        }
        self.ops.push_str(&format!(
            "{:.3} w {:.3} {:.3} m {:.3} {:.3} l S\n",
            stroke_mm.max(0.01) * PT_PER_MM,
            x1 * PT_PER_MM,
            y1 * PT_PER_MM,
            x2 * PT_PER_MM,
            y2 * PT_PER_MM
        ));
    }

    pub fn rect_mm(&mut self, x: f64, y: f64, w: f64, h: f64, stroke_mm: f64) {
        if !(x.is_finite() && y.is_finite() && w.is_finite() && h.is_finite() && stroke_mm.is_finite()) {
            return;
        }
        self.ops.push_str(&format!(
            "{:.3} w {:.3} {:.3} {:.3} {:.3} re S\n",
            stroke_mm.max(0.01) * PT_PER_MM,
            x * PT_PER_MM,
            y * PT_PER_MM,
            w * PT_PER_MM,
            h * PT_PER_MM
        ));
    }

    pub fn text_mm(&mut self, x: f64, y: f64, size_pt: f64, text: &str) {
        if !(x.is_finite() && y.is_finite() && size_pt.is_finite() && size_pt > 0.0) {
            return;
        }
        let mut escaped = String::with_capacity(text.len());
        for ch in text.chars() {
            match ch {
                '\\' => escaped.push_str("\\\\"),
                '(' => escaped.push_str("\\("),
                ')' => escaped.push_str("\\)"),
                '\r' | '\n' => escaped.push(' '),
                _ => escaped.push(ch),
            }
        }
        self.ops.push_str(&format!(
            "BT /F1 {size_pt:.1} Tf {:.3} {:.3} Td ({escaped}) Tj ET\n",
            x * PT_PER_MM,
            y * PT_PER_MM
        ));
    }

    /// Serialize into a valid PDF 1.4 byte vector with accurate `xref` offsets.
    pub fn finish(&self) -> Vec<u8> {
        let mut out = Vec::from(b"%PDF-1.4\n".as_slice());
        let mut offsets = vec![0usize];

        let mut push_obj = |id: usize, body: &str| {
            offsets.push(out.len());
            out.extend_from_slice(format!("{id} 0 obj\n{body}\nendobj\n").as_bytes());
        };

        push_obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
        push_obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
        push_obj(
            3,
            &format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {:.2} {:.2}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
                self.width_pt, self.height_pt
            ),
        );
        push_obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
        push_obj(
            5,
            &format!("<< /Length {} >>\nstream\n{}endstream", self.ops.len(), self.ops),
        );

        let xref_pos = out.len();
        out.extend_from_slice(format!("xref\n0 {}\n0000000000 65535 f \n", offsets.len()).as_bytes());
        for off in &offsets[1..] {
            out.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
        }
        out.extend_from_slice(
            format!(
                "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n",
                offsets.len()
            )
            .as_bytes(),
        );
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emits_valid_pdf14_structure() {
        let mut doc = PdfDoc::new_mm(100.0, 60.0);
        doc.rect_mm(5.0, 5.0, 90.0, 50.0, 0.2);
        doc.text_mm(10.0, 10.0, 10.0, "Schemarick 1:1");
        let bytes = doc.finish();
        let txt = String::from_utf8(bytes).expect("ascii pdf");
        assert!(txt.starts_with("%PDF-1.4\n"));
        assert!(txt.contains("xref\n0 6\n"));
        assert!(txt.ends_with("%%EOF\n"));
    }
}
