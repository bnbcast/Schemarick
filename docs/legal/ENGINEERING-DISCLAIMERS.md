# Engineering Disclaimers & Verification Guidance

Covers hardening item **0970**.

## Disclaimers

- Schemarick Studio is an **engineering aid**, not a certified design authority
  or a substitute for a licensed professional engineer.
- Simulation is **behavioural + resistive-nodal**, not a certified SPICE engine.
  Capacitors and inductors are open at DC, LEDs/diodes use linearized edges, and
  radios are state models. Analog, transient, thermal, RF, and EMC results are
  approximate.
- DRC/ERC check the rules they know about. They cannot prove a design is safe,
  manufacturable, or compliant with every standard or fab process.
- Datasheet values come from the cited revision and may be misread, outdated, or
  superseded. Always check the exact vendor revision.
- Generated Gerber, Excellon, CPL, and BOM files can contain errors. **Always
  verify them before ordering boards or assemblies.**

## Pre-fabrication verification checklist

- [ ] Schematic ERC clean; every power pin has a source and every net has a driver.
- [ ] DRC clean or every waiver documented (`docs/compliance/templates/drc-waiver.md`).
- [ ] Board outline closed, correct units, and matches mechanical constraints.
- [ ] Copper clearance and **safety creepage** measured against the datasheet and
      the applicable standard (e.g. IEC 60664 / 62368) for your voltage and
      pollution degree.
- [ ] Drill table matches every hole/via; tool sizes available at the fab.
- [ ] Copper-to-edge, annular ring, solder-mask expansion within fab capability.
- [ ] Differential pairs and impedance-controlled traces match the stack-up.
- [ ] Polarity: diodes, electrolytics, LEDs, connectors, IC pin 1.
- [ ] Thermal: power dissipation, junction temperature, derating.
- [ ] Assembly: BOM quantities, alternates, CPL rotations/offsets, fiducials.
- [ ] Fab notes: stack-up, thickness, finish, mask/silk color, controlled impedance.
- [ ] Render the Gerber set in an independent viewer and compare layer by layer.
- [ ] Order one prototype and test it before a production run.

## Safety-critical use

The software is not certified for SIL/ASIL/Class B/C use and must not be the sole
verification for life-support, automotive safety, aerospace, medical, or
mains-powered designs without independent review.

## High-voltage and batteries

Mains, high voltage, and lithium cells can injure or kill. Use isolation
transformers, proper creepage, fusing, and protection circuits; work with a
qualified engineer.

## Regulatory

EMC/EMI, safety, radio (FCC/CE/UKCA/ISED), and RoHS/REACH compliance are the
builder's responsibility. A schematic that simulates well is not automatically
compliant.

## Data

Your projects are your property. Always keep exports/backups: browser storage can
be cleared by the browser, the OS, or a private-mode session. Export JSON before
major changes.
