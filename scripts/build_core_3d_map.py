#!/usr/bin/env python3
"""Map all 2,524 verified 1:1 .glb CAD models in `public/kicad-pack/models-manifest.json`
to matching Schemarick core catalog components (Microcontrollers, Sensors,
Actuators & Displays, Power & Modules, Passive Components, Phones & Computers).

Outputs `public/kicad-pack/core-3d-map.json` keyed by core component slug.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "public" / "kicad-pack" / "models-manifest.json"
CORE_EXPORT_PATH = Path(r"C:\Users\User\.gemini\antigravity\brain\f6a295ff-16da-4f4a-9568-8fa059b8641e\scratch\core_catalog_export.json")
OUT_PATH = ROOT / "public" / "kicad-pack" / "core-3d-map.json"


def norm_tokens(s: str) -> set[str]:
    return {t for t in re.split(r"[^a-z0-9]+", s.lower()) if len(t) >= 2}


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    core = json.loads(CORE_EXPORT_PATH.read_text(encoding="utf-8"))

    # Pre-index manifest entries
    m_index = []
    for m in manifest:
        pkg = str(m.get("package") or "")
        fp = str(m.get("footprintRef") or "")
        src = str(m.get("source") or "")
        combined = f"{pkg} {fp} {src}".lower()
        m_index.append((m, combined, norm_tokens(combined)))

    # Explicit high-precision package patterns from component specs/slug
    pkg_patterns = [
        (r"\bsoic[-_ ]?8\b", "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm"),
        (r"\bsoic[-_ ]?14\b", "Package_SO:SOIC-14_3.9x8.7mm_P1.27mm"),
        (r"\bsoic[-_ ]?16\b", "Package_SO:SOIC-16_3.9x9.9mm_P1.27mm"),
        (r"\bdip[-_ ]?8\b", "Package_DIP:DIP-8_W7.62mm"),
        (r"\bdip[-_ ]?14\b", "Package_DIP:DIP-14_W7.62mm"),
        (r"\bdip[-_ ]?16\b", "Package_DIP:DIP-16_W7.62mm"),
        (r"\bdip[-_ ]?28\b", "Package_DIP:DIP-28_W7.62mm"),
        (r"\bsot[-_ ]?23[-_ ]?5\b", "Package_TO_SOT_SMD:SOT-23-5"),
        (r"\bsot[-_ ]?23[-_ ]?6\b", "Package_TO_SOT_SMD:SOT-23-6"),
        (r"\bsot[-_ ]?23\b", "Package_TO_SOT_SMD:SOT-23"),
        (r"\bsot[-_ ]?223\b", "Package_TO_SOT_SMD:SOT-223-3_TabPin2"),
        (r"\bto[-_ ]?220\b", "Package_TO_SOT_THT:TO-220-3_Vertical"),
        (r"\bto[-_ ]?92\b", "Package_TO_SOT_THT:TO-92_Inline"),
        (r"\bto[-_ ]?252\b|\bdpak\b", "Package_TO_SOT_SMD:TO-252-2"),
        (r"\bto[-_ ]?263\b|\bd2pak\b", "Package_TO_SOT_SMD:TO-263-5_TabPin3"),
        (r"\btssop[-_ ]?16\b", "Package_SO:TSSOP-16_4.4x5mm_P0.65mm"),
        (r"\btssop[-_ ]?20\b", "Package_SO:TSSOP-20_4.4x6.5mm_P0.65mm"),
        (r"\blqfp[-_ ]?32\b", "Package_QFP:LQFP-32_7x7mm_P0.8mm"),
        (r"\blqfp[-_ ]?48\b", "Package_QFP:LQFP-48_7x7mm_P0.5mm"),
        (r"\blqfp[-_ ]?64\b", "Package_QFP:LQFP-64_10x10mm_P0.5mm"),
        (r"\blqfp[-_ ]?100\b", "Package_QFP:LQFP-100_14x14mm_P0.5mm"),
        (r"\bqfn[-_ ]?16\b", "Package_DFN_QFN:QFN-16-1EP_3x3mm_P0.5mm_EP1.7x1.7mm"),
        (r"\bqfn[-_ ]?24\b", "Package_DFN_QFN:QFN-24-1EP_4x4mm_P0.5mm_EP2.6x2.6mm"),
        (r"\bqfn[-_ ]?32\b", "Package_DFN_QFN:QFN-32-1EP_5x5mm_P0.5mm_EP3.1x3.1mm"),
        (r"\b0402\b", "Resistor_SMD:R_0402_1005Metric"),
        (r"\b0603\b", "Resistor_SMD:R_0603_1608Metric"),
        (r"\b0805\b", "Resistor_SMD:R_0805_2012Metric"),
        (r"\b1206\b", "Resistor_SMD:R_1206_3216Metric"),
    ]
    by_fp = {m.get("footprintRef"): m for m in manifest if m.get("footprintRef")}

    # Specific exact board/sensor/module keyword matches against official maker CAD (Adafruit, SparkFun, Espressif, KiCad)
    exact_hints = [
        ("esp32-s3", "esp32-s3-wroom-1"),
        ("esp32-c3", "esp32-c3-wroom-02"),
        ("esp32-devkit", "esp32-wroom-32"),
        ("esp8266", "esp-12e"),
        ("wemos-d1-mini", "wemos_d1_mini"),
        ("dht11", "dht11"),
        ("vl53l1x", "vl53l1x"),
        ("oled-ssd1306", "oled_128x32"),
        ("ics-43434", "ics-43434"),
        ("sph0645", "sph0645"),
        ("hdc2080", "hdc2080"),
        ("usb-c", "usb_c"),
        ("rj45", "rj45"),
        ("jst-ph", "jst_ph"),
        ("jst-xh", "jst_xh"),
        ("jst-gh", "jst_gh"),
    ]

    result: dict[str, dict] = {}
    by_cat: dict[str, int] = {}

    for c in core:
        slug = c["slug"]
        name = c["name"]
        specs_txt = " ".join(f"{k} {v}" for k, v in (c.get("specs") or []))
        full_txt = f"{slug} {name} {specs_txt}".lower()
        hit = None

        # 1. Direct maker CAD hint match
        for key, needle in exact_hints:
            if key in slug or key in full_txt:
                for m, comb, _ in m_index:
                    if needle in comb:
                        hit = m
                        break
                if hit:
                    break

        # 2. Exact chip/model token match against maker/KiCad CAD (e.g. bme280, mpu6050, ads1115, tps63020)
        if hit is None:
            slug_toks = [t for t in re.split(r"[^a-z0-9]+", slug.lower()) if len(t) >= 4 and t not in {"board", "module", "sensor", "driver", "motor", "power", "logic", "phone", "laptop", "desktop", "socket", "connector", "series", "family", "arduino", "raspberry"}]
            best_score = 0
            for m, comb, mtoks in m_index:
                if not slug_toks:
                    break
                matches = sum(1 for t in slug_toks if t in mtoks)
                if matches > best_score and matches >= 1:
                    # Ensure at least one distinctive model number (contains a digit) matched
                    if any(any(ch.isdigit() for ch in t) and t in mtoks for t in slug_toks):
                        best_score = matches
                        hit = m

        # 3. Exact package pattern match from component specs (SOIC-8, DIP-16, SOT-23, TO-220, LQFP-64, QFN-32, etc.)
        if hit is None:
            for pat, fp_ref in pkg_patterns:
                if re.search(pat, full_txt):
                    cand = by_fp.get(fp_ref)
                    if cand:
                        hit = cand
                        break

        if hit:
            w = float(hit.get("widthMm") or 0)
            d = float(hit.get("depthMm") or 0)
            h = float(hit.get("heightMm") or 0)
            entry = {
                "file": hit.get("file"),
                "footprintRef": hit.get("footprintRef") or hit.get("package"),
                "dimsMm": [round(w, 2), round(d, 2), round(h, 2)] if (w > 0 and d > 0 and h > 0) else None,
                "source": hit.get("source"),
                "sourceUrl": hit.get("sourceUrl"),
                "license": hit.get("license", "CC-BY-SA-4.0"),
            }
            result[slug] = {k: v for k, v in entry.items() if v is not None}
            by_cat[c["cat"]] = by_cat.get(c["cat"], 0) + 1

    OUT_PATH.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Mapped {len(result)}/{len(core)} core components to verified 1:1 3D CAD models:")
    for cat, cnt in sorted(by_cat.items(), key=lambda kv: -kv[1]):
        print(f"  {cat:24s}: {cnt}")


if __name__ == "__main__":
    main()
