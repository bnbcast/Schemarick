//! Industrial-grade EDA kernels in pure Rust (zero dependencies, no-panic).
//!
//! Mirrors `src/studio/industrial-engine.ts`:
//! - Net class classification (`classify_net_class`)
//! - Thermal junction derating (`compute_thermal_derating`)
//! - IPC-2141 microstrip / differential impedance (`compute_microstrip_impedance`)
//! - Release-readiness gate scoring (`evaluate_release_gate`)
//! - BOM lifecycle / single-source risk scoring (`compute_bom_risk_score`)

/// Classified net class kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NetClassKind {
    Default,
    Power,
    HighSpeed,
    DifferentialPair,
    Analog,
    HighVoltage,
}

/// Classify a net name into its industrial net class.
pub fn classify_net_class(net_name: &str) -> NetClassKind {
    let u = net_name.trim().to_ascii_uppercase();
    if u.starts_with("AC_") || u.starts_with("MAINS") || u.starts_with("HV_") || u.starts_with("LINE") || u.starts_with("NEUTRAL") {
        return NetClassKind::HighVoltage;
    }
    if u.contains("USB") || u.contains("CAN_H") || u.contains("CAN_L") || u.ends_with("_P") || u.ends_with("_N") {
        return NetClassKind::DifferentialPair;
    }
    if u.contains("CLK") || u.contains("SCK") || u.contains("SCLK") || u.contains("XTAL") || u.contains("SDIO") {
        return NetClassKind::HighSpeed;
    }
    if matches!(u.as_str(), "VCC" | "VDD" | "5V" | "3V3" | "3.3V" | "12V" | "VBAT" | "VIN" | "GND" | "AGND" | "DGND" | "PGND") {
        return NetClassKind::Power;
    }
    if u.contains("ADC") || u.contains("AIN") || u.contains("SENSE") || u.contains("VREF") {
        return NetClassKind::Analog;
    }
    NetClassKind::Default
}

/// Thermal status classification for a component.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThermalStatus {
    Ok,
    DerateWarn,
    OverTemp,
}

/// Result of a thermal derating computation.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ThermalDerating {
    pub junction_c: f64,
    pub margin_c: f64,
    pub utilization_pct: f64,
    pub status: ThermalStatus,
}

/// Compute `Tj = Ta + P * theta_ja` and derating utilization percentage.
pub fn compute_thermal_derating(
    ambient_c: f64,
    power_w: f64,
    theta_ja_c_per_w: f64,
    max_junction_c: f64,
) -> ThermalDerating {
    let tj = ambient_c + power_w.max(0.0) * theta_ja_c_per_w.max(0.1);
    let margin = max_junction_c - tj;
    let headroom = (max_junction_c - ambient_c).max(1.0);
    let util = ((tj - ambient_c) / headroom) * 100.0;
    let status = if tj >= max_junction_c {
        ThermalStatus::OverTemp
    } else if util >= 80.0 {
        ThermalStatus::DerateWarn
    } else {
        ThermalStatus::Ok
    };
    ThermalDerating {
        junction_c: tj,
        margin_c: margin,
        utilization_pct: util,
        status,
    }
}

/// Microstrip & edge-coupled differential-pair impedance result.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MicrostripImpedance {
    pub z0_ohm: f64,
    pub z_diff_ohm: f64,
    pub effective_er: f64,
    pub prop_delay_ps_per_mm: f64,
}

/// Compute single-ended and differential microstrip impedance (IPC-2141 approximation).
pub fn compute_microstrip_impedance(
    trace_width_mm: f64,
    dielectric_height_mm: f64,
    copper_thickness_mm: f64,
    relative_permittivity: f64,
    pair_spacing_mm: f64,
) -> MicrostripImpedance {
    let w = trace_width_mm.max(0.02);
    let h = dielectric_height_mm.max(0.02);
    let t = copper_thickness_mm.max(0.005);
    let er = relative_permittivity.max(1.0);
    let s = pair_spacing_mm.max(0.05);

    let z0 = ((87.0 / (er + 1.41).sqrt()) * ((5.98 * h) / (0.8 * w + t)).ln()).clamp(5.0, 250.0);
    let z_diff = (2.0 * z0 * (1.0 - 0.48 * (-0.96 * (s / h)).exp())).max(10.0);
    let eff_er = (er + 1.0) * 0.5 + ((er - 1.0) * 0.5) / (1.0 + 12.0 * (h / w)).sqrt();
    let delay = eff_er.sqrt() / 0.299792;

    MicrostripImpedance {
        z0_ohm: z0,
        z_diff_ohm: z_diff,
        effective_er: eff_er,
        prop_delay_ps_per_mm: delay,
    }
}

/// Evaluate pre-fab release gate readiness (`(ready, score_pct)`).
#[allow(clippy::too_many_arguments)]
pub fn evaluate_release_gate(
    erc_errors: u32,
    drc_errors: u32,
    unrouted_airwires: u32,
    over_temp_parts: u32,
    dnp_reviewed: bool,
    silkscreen_checked: bool,
    fiducials_placed: bool,
    gerbers_generated: bool,
) -> (bool, u8) {
    let checks = [
        erc_errors == 0,
        drc_errors == 0,
        unrouted_airwires == 0,
        over_temp_parts == 0,
        dnp_reviewed,
        silkscreen_checked,
        fiducials_placed,
        gerbers_generated,
    ];
    let passed = checks.iter().filter(|&&ok| ok).count() as u32;
    let score = ((passed * 100) / (checks.len() as u32)) as u8;
    let ready = erc_errors == 0 && drc_errors == 0 && unrouted_airwires == 0 && over_temp_parts == 0 && gerbers_generated;
    (ready, score)
}

/// Compute aggregate BOM risk score (`0..=100`).
pub fn compute_bom_risk_score(unique_skus: u32, at_risk_skus: u32, single_source_skus: u32) -> u8 {
    if unique_skus == 0 {
        return 0;
    }
    let raw = (at_risk_skus.saturating_mul(40).saturating_add(single_source_skus.saturating_mul(20))) / unique_skus;
    raw.min(100) as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_common_nets() {
        assert_eq!(classify_net_class("VCC"), NetClassKind::Power);
        assert_eq!(classify_net_class("USB_DP"), NetClassKind::DifferentialPair);
        assert_eq!(classify_net_class("SPI_SCLK"), NetClassKind::HighSpeed);
        assert_eq!(classify_net_class("AC_MAINS"), NetClassKind::HighVoltage);
        assert_eq!(classify_net_class("ADC_IN0"), NetClassKind::Analog);
        assert_eq!(classify_net_class("NET_7"), NetClassKind::Default);
    }

    #[test]
    fn thermal_derating_statuses() {
        assert_eq!(compute_thermal_derating(25.0, 0.05, 100.0, 150.0).status, ThermalStatus::Ok);
        assert_eq!(compute_thermal_derating(25.0, 1.0, 90.0, 125.0).status, ThermalStatus::DerateWarn);
        assert_eq!(compute_thermal_derating(25.0, 2.0, 80.0, 125.0).status, ThermalStatus::OverTemp);
    }

    #[test]
    fn microstrip_impedance_sane() {
        let si = compute_microstrip_impedance(0.35, 0.21, 0.035, 4.3, 0.2);
        assert!(si.z0_ohm > 30.0 && si.z0_ohm < 100.0);
        assert!(si.z_diff_ohm > si.z0_ohm);
    }

    #[test]
    fn release_gate_blocks_and_passes() {
        assert_eq!(evaluate_release_gate(1, 0, 0, 0, true, true, true, true).0, false);
        assert_eq!(evaluate_release_gate(0, 0, 0, 0, true, true, true, true), (true, 100));
    }
}
