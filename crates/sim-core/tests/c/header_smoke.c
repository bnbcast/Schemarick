/* Compile-and-link smoke test for include/schemarick_sim_core.h (hardening 0885).
 * Built by scripts/check-c-header.ts with -Wall -Wextra -Werror. */
#include <assert.h>
#include <math.h>
#include <stdint.h>
#include <string.h>

#include "schemarick_sim_core.h"

int main(void) {
    /* Nodal divider: 10 V across 1k + 1k -> 5 V at the midpoint. */
    const uint32_t edge_a[2] = {0, 1};
    const uint32_t edge_b[2] = {1, 2};
    const double edge_ohms[2] = {1000.0, 1000.0};
    const uint32_t fixed_nets[2] = {0, 2};
    const double fixed_volts[2] = {10.0, 0.0};
    double out_volts[3] = {0.0, 0.0, 0.0};
    uint8_t out_valid[3] = {0, 0, 0};

    int32_t rc = sch_solve_nodal_f64(
        3,
        edge_a,
        edge_b,
        edge_ohms,
        2,
        fixed_nets,
        fixed_volts,
        2,
        out_volts,
        out_valid
    );
    assert(rc == 0);
    assert(out_valid[0] == 1 && out_valid[1] == 1 && out_valid[2] == 1);
    assert(fabs(out_volts[0] - 10.0) < 1e-9);
    assert(fabs(out_volts[1] - 5.0) < 1e-9);
    assert(fabs(out_volts[2] - 0.0) < 1e-9);

    /* Null output buffers are rejected before any write. */
    assert(sch_solve_nodal_f64(1, NULL, NULL, NULL, 0, NULL, NULL, 0, NULL, out_valid) == -1);

    /* IEEE 802.3 CRC-32 check vector. */
    const char *check = "123456789";
    assert(sch_crc32((const uint8_t *)check, strlen(check)) == 0xCBF43926u);
    assert(sch_crc32(NULL, 0) == 0);

    return 0;
}
