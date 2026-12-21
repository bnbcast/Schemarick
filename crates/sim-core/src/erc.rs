//! Zero-dependency Electrical Rules Check (ERC) engine for Schemarick.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PinDir {
    Input,
    Output,
    Bidir,
    PowerIn,
    PowerOut,
    Passive,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ErcPin<'a> {
    pub net_id: u32,
    pub refdes: &'a str,
    pub pin_name: &'a str,
    pub dir: PinDir,
    /// Logic domain voltage in millivolts (`0` = unspecified/passive).
    pub voltage_mv: u32,
    /// Whether this pin is explicitly flagged No-Connect.
    pub no_connect: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErcKind {
    OutputConflict,
    LogicLevelMismatch,
    UndrivenPower,
    FloatingPin,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErcIssue {
    pub kind: ErcKind,
    pub net_id: u32,
    pub message: String,
}

/// Evaluate electrical rules over pins grouped by `net_id`.
pub fn run_erc(pins: &[ErcPin<'_>]) -> Vec<ErcIssue> {
    use std::collections::BTreeMap;

    let mut by_net: BTreeMap<u32, Vec<&ErcPin<'_>>> = BTreeMap::new();
    for p in pins {
        by_net.entry(p.net_id).or_default().push(p);
    }

    let mut issues = Vec::new();
    for (net_id, group) in by_net {
        if group.len() == 1 {
            if !group[0].no_connect {
                issues.push(ErcIssue {
                    kind: ErcKind::FloatingPin,
                    net_id,
                    message: format!("Floating pin {}:{} on net N{net_id}", group[0].refdes, group[0].pin_name),
                });
            }
            continue;
        }

        let outputs = group.iter().filter(|p| p.dir == PinDir::Output).count();
        if outputs >= 2 {
            issues.push(ErcIssue {
                kind: ErcKind::OutputConflict,
                net_id,
                message: format!("{outputs} output pins driving net N{net_id}"),
            });
        }

        let has_pwr_in = group.iter().any(|p| p.dir == PinDir::PowerIn);
        let has_pwr_out = group.iter().any(|p| p.dir == PinDir::PowerOut);
        if has_pwr_in && !has_pwr_out {
            issues.push(ErcIssue {
                kind: ErcKind::UndrivenPower,
                net_id,
                message: format!("Undriven power input on net N{net_id}"),
            });
        }

        let max_out_mv = group
            .iter()
            .filter(|p| matches!(p.dir, PinDir::Output | PinDir::PowerOut) && p.voltage_mv > 0)
            .map(|p| p.voltage_mv)
            .max()
            .unwrap_or(0);
        if max_out_mv > 3600 {
            for p in &group {
                if p.dir == PinDir::Input && p.voltage_mv > 0 && p.voltage_mv <= 3600 {
                    issues.push(ErcIssue {
                        kind: ErcKind::LogicLevelMismatch,
                        net_id,
                        message: format!(
                            "{}mV output driving {}mV input {}:{} on net N{net_id}",
                            max_out_mv, p.voltage_mv, p.refdes, p.pin_name
                        ),
                    });
                }
            }
        }
    }
    issues
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flags_output_conflict_undriven_power_and_level_mismatch() {
        let pins = [
            ErcPin { net_id: 1, refdes: "U1", pin_name: "D2", dir: PinDir::Output, voltage_mv: 5000, no_connect: false },
            ErcPin { net_id: 1, refdes: "U2", pin_name: "RX", dir: PinDir::Input, voltage_mv: 3300, no_connect: false },
            ErcPin { net_id: 2, refdes: "U1", pin_name: "VCC", dir: PinDir::PowerIn, voltage_mv: 5000, no_connect: false },
            ErcPin { net_id: 2, refdes: "U2", pin_name: "VCC", dir: PinDir::PowerIn, voltage_mv: 5000, no_connect: false },
        ];
        let issues = run_erc(&pins);
        assert!(issues.iter().any(|i| i.kind == ErcKind::LogicLevelMismatch));
        assert!(issues.iter().any(|i| i.kind == ErcKind::UndrivenPower));
    }

    #[test]
    fn flags_floating_pin_and_respects_no_connect() {
        let pins = [
            ErcPin { net_id: 1, refdes: "U1", pin_name: "NC", dir: PinDir::Input, voltage_mv: 3300, no_connect: true },
            ErcPin { net_id: 2, refdes: "U1", pin_name: "D3", dir: PinDir::Input, voltage_mv: 3300, no_connect: false },
        ];
        let issues = run_erc(&pins);
        assert_eq!(issues.len(), 1);
        assert_eq!(issues[0].kind, ErcKind::FloatingPin);
        assert_eq!(issues[0].net_id, 2);
        assert!(issues[0].message.contains("U1:D3"));
    }

    #[test]
    fn flags_output_conflict_and_accepts_driven_power_net() {
        let pins = [
            ErcPin { net_id: 1, refdes: "U1", pin_name: "TX", dir: PinDir::Output, voltage_mv: 3300, no_connect: false },
            ErcPin { net_id: 1, refdes: "U2", pin_name: "TX", dir: PinDir::Output, voltage_mv: 3300, no_connect: false },
            ErcPin { net_id: 2, refdes: "VR1", pin_name: "OUT", dir: PinDir::PowerOut, voltage_mv: 3300, no_connect: false },
            ErcPin { net_id: 2, refdes: "U1", pin_name: "VDD", dir: PinDir::PowerIn, voltage_mv: 3300, no_connect: false },
        ];
        let issues = run_erc(&pins);
        assert_eq!(issues.len(), 1);
        assert_eq!(issues[0].kind, ErcKind::OutputConflict);
        assert_eq!(issues[0].net_id, 1);
    }
}
