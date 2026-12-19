//! Zero-dependency CSR sparse matrix & Conjugate Gradient solver for large nodal networks.

/// Compressed Sparse Row (CSR) matrix with `rows` rows.
#[derive(Debug, Clone)]
pub struct CsrMatrix {
    pub rows: usize,
    pub row_ptr: Vec<usize>,
    pub col_idx: Vec<usize>,
    pub values: Vec<f64>,
}

impl CsrMatrix {
    /// Build a CSR matrix from `(row, col, val)` triplets (summing duplicates).
    pub fn from_triplets(rows: usize, triplets: &[(usize, usize, f64)]) -> Self {
        let mut sorted = triplets.to_vec();
        sorted.sort_by_key(|&(r, c, _)| (r, c));

        let mut row_ptr = vec![0usize; rows + 1];
        let mut col_idx = Vec::with_capacity(sorted.len());
        let mut values = Vec::with_capacity(sorted.len());

        let mut prev_row: Option<usize> = None;
        for (r, c, v) in sorted {
            if r >= rows || v == 0.0 {
                continue;
            }
            if prev_row == Some(r) && col_idx.last().copied() == Some(c) {
                if let Some(last_v) = values.last_mut() {
                    *last_v += v;
                }
                continue;
            }
            col_idx.push(c);
            values.push(v);
            row_ptr[r + 1] += 1;
            prev_row = Some(r);
        }
        for i in 0..rows {
            row_ptr[i + 1] += row_ptr[i];
        }
        Self { rows, row_ptr, col_idx, values }
    }

    pub fn mat_vec(&self, x: &[f64], out: &mut [f64]) {
        for r in 0..self.rows {
            let mut sum = 0.0;
            for idx in self.row_ptr[r]..self.row_ptr[r + 1] {
                sum += self.values[idx] * x[self.col_idx[idx]];
            }
            out[r] = sum;
        }
    }
}

fn dot(a: &[f64], b: &[f64]) -> f64 {
    a.iter().zip(b.iter()).map(|(x, y)| x * y).sum()
}

/// Solve symmetric positive-definite `A x = b` using Conjugate Gradient.
pub fn solve_cg(a: &CsrMatrix, b: &[f64], tol: f64, max_iters: usize) -> Vec<f64> {
    let n = a.rows;
    let mut x = vec![0.0; n];
    let mut r = b.to_vec();
    let mut p = r.clone();
    let mut ap = vec![0.0; n];
    let mut rs_old = dot(&r, &r);
    let tol_sq = tol * tol;

    for _ in 0..max_iters {
        if rs_old <= tol_sq {
            break;
        }
        a.mat_vec(&p, &mut ap);
        let denom = dot(&p, &ap);
        if denom.abs() < 1e-18 {
            break;
        }
        let alpha = rs_old / denom;
        for i in 0..n {
            x[i] += alpha * p[i];
            r[i] -= alpha * ap[i];
        }
        let rs_new = dot(&r, &r);
        if rs_new <= tol_sq {
            break;
        }
        let beta = rs_new / rs_old;
        for i in 0..n {
            p[i] = r[i] + beta * p[i];
        }
        rs_old = rs_new;
    }
    x
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solves_spd_two_node_divider() {
        // 2x2 conductance matrix for 3 equal resistors in series (Vs = 10V)
        let a = CsrMatrix::from_triplets(
            2,
            &[(0, 0, 2.0), (0, 1, -1.0), (1, 0, -1.0), (1, 1, 2.0)],
        );
        let x = solve_cg(&a, &[10.0, 0.0], 1e-9, 20);
        assert!((x[0] - 20.0 / 3.0).abs() < 1e-6);
        assert!((x[1] - 10.0 / 3.0).abs() < 1e-6);
    }
}
