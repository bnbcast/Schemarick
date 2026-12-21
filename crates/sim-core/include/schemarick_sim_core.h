/* Auto-maintained C ABI header for embedding Schemarick `sim-core` outside WASM. */
#ifndef SCHEMARICK_SIM_CORE_H
#define SCHEMARICK_SIM_CORE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/** Solve a resistive nodal network (returns 0 on success).
 *
 *  Return codes: 0 = success, -1 = null/misaligned pointer, -2 = count above
 *  the implementation cap. On success `out_volts` receives one voltage per net
 *  (NaN when the net floats) and `out_valid` receives 1 (solved) or 0 (floating)
 *  per net. All pointers are caller-owned; nothing is retained or freed.
 */
int32_t sch_solve_nodal_f64(
    size_t net_count,
    const uint32_t *edge_a,
    const uint32_t *edge_b,
    const double *edge_ohms,
    size_t edge_count,
    const uint32_t *fixed_nets,
    const double *fixed_volts,
    size_t fixed_count,
    double *out_volts,
    uint8_t *out_valid
);

/** Compute IEEE 802.3 CRC-32 checksum. */
uint32_t sch_crc32(const uint8_t *data, size_t len);

#ifdef __cplusplus
}
#endif

#endif /* SCHEMARICK_SIM_CORE_H */
