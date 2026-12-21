/* Deterministic DRC corpora:
 *  - 100-board synthetic negative suite: each board injects exactly one known defect.
 *  - 20-board known-good industrial reference suite: must produce zero false positives.
 * Both are generated from plain data (no random seeds), so results are reproducible.
 */
import { runDrc, type DrcBoardInput, type DrcRunOptions } from './drc-checks.ts';

export interface DrcCorpusCase {
  id: string;
  defect: string;
  expectedRuleId: string;
  board: DrcBoardInput;
  options?: DrcRunOptions;
}

export interface DrcNegativeCorpusReport {
  total: number;
  detected: number;
  missed: Array<{ id: string; defect: string; expectedRuleId: string; foundRuleIds: string[] }>;
  pass: boolean;
}

export interface DrcKnownGoodCorpusReport {
  total: number;
  clean: number;
  failures: Array<{ index: number; ruleIds: string[]; messages: string[] }>;
  pass: boolean;
}

export function cleanReferenceBoard(): DrcBoardInput {
  return {
    widthMm: 30,
    heightMm: 30,
    thicknessMm: 1.6,
    pads: [
      { id: 'P1', ref: 'R1', pin: '1', net: 'SIG', layer: 'top', x: 10, y: 10, widthMm: 1, heightMm: 1.2, smd: true },
      { id: 'P2', ref: 'R1', pin: '2', net: 'SIG', layer: 'top', x: 12, y: 10, widthMm: 1, heightMm: 1.2, smd: true }
    ],
    tracks: [
      { id: 'T1', net: 'SIG', layer: 'top', widthMm: 0.25, points: [{ x: 10, y: 10 }, { x: 12, y: 10 }] }
    ],
    components: [
      { ref: 'R1', x: 11, y: 10, widthMm: 3, depthMm: 1.5, heightMm: 0.5, twoPadPassive: true }
    ],
    maskExpansionMm: 0.05
  };
}

function cloneBoard(board: DrcBoardInput): DrcBoardInput {
  return JSON.parse(JSON.stringify(board)) as DrcBoardInput;
}

interface Injector {
  defect: string;
  expectedRuleId: string;
  mutate: (board: DrcBoardInput) => DrcRunOptions | undefined;
}

const INJECTORS: Injector[] = [
  {
    defect: 'pad-to-pad clearance', expectedRuleId: 'DRC-CLR-001',
    mutate: (b) => {
      b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 13.05, y: 10, widthMm: 1, heightMm: 1, smd: true });
      return undefined;
    }
  },
  {
    defect: 'track-to-track clearance', expectedRuleId: 'DRC-CLR-002',
    mutate: (b) => {
      b.pads = [];
      b.components = [];
      b.tracks = [
        { id: 'TA', net: 'A', layer: 'top', widthMm: 0.25, points: [{ x: 5, y: 5 }, { x: 15, y: 5 }] },
        { id: 'TB', net: 'B', layer: 'top', widthMm: 0.25, points: [{ x: 5, y: 5.35 }, { x: 15, y: 5.35 }] }
      ];
      return undefined;
    }
  },
  {
    defect: 'pad-to-track clearance', expectedRuleId: 'DRC-CLR-003',
    mutate: (b) => {
      b.tracks = [{ id: 'TX', net: 'OTHER', layer: 'top', widthMm: 0.25, points: [{ x: 8.5, y: 10.78 }, { x: 11.0, y: 10.78 }] }];
      return undefined;
    }
  },
  {
    defect: 'minimum trace width', expectedRuleId: 'DRC-MFG-001',
    mutate: (b) => {
      b.tracks = [{ id: 'TW', net: 'SIG', layer: 'top', widthMm: 0.05, points: [{ x: 10, y: 10 }, { x: 12, y: 10 }] }];
      return undefined;
    }
  },
  {
    defect: 'minimum drill', expectedRuleId: 'DRC-MFG-002',
    mutate: (b) => {
      b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.1, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom' }];
      return undefined;
    }
  },
  {
    defect: 'annular ring', expectedRuleId: 'DRC-MFG-003',
    mutate: (b) => {
      b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.2, padMm: 0.25, fromLayer: 'top', toLayer: 'bottom' }];
      return undefined;
    }
  },
  {
    defect: 'hole-to-hole clearance', expectedRuleId: 'DRC-MFG-004',
    mutate: (b) => {
      b.holes = [
        { id: 'H1', x: 20, y: 20, drillMm: 0.3, plated: false },
        { id: 'H2', x: 20.5, y: 20, drillMm: 0.3, plated: false }
      ];
      return undefined;
    }
  },
  {
    defect: 'drill aspect ratio', expectedRuleId: 'DRC-MFG-005',
    mutate: (b) => {
      b.thicknessMm = 3.2;
      b.holes = [{ id: 'H1', x: 20, y: 20, drillMm: 0.2, plated: false }];
      return undefined;
    }
  },
  {
    defect: 'routed-edge clearance', expectedRuleId: 'DRC-CLR-004',
    mutate: (b) => {
      b.pads?.push({ id: 'PE', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 0.2, y: 15, widthMm: 0.3, heightMm: 1, smd: true });
      return undefined;
    }
  },
  {
    defect: 'V-score edge clearance', expectedRuleId: 'DRC-CLR-004',
    mutate: (b) => {
      b.edgeSegments = [
        { x1: 0, y1: 0, x2: 0, y2: 30, kind: 'vscore' },
        { x1: 0, y1: 0, x2: 30, y2: 0, kind: 'routed' },
        { x1: 30, y1: 0, x2: 30, y2: 30, kind: 'routed' },
        { x1: 0, y1: 30, x2: 30, y2: 30, kind: 'routed' }
      ];
      b.pads?.push({ id: 'PE', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 0.5, y: 15, widthMm: 0.3, heightMm: 1, smd: true });
      return undefined;
    }
  },
  {
    defect: 'mask sliver', expectedRuleId: 'DRC-MFG-006',
    mutate: (b) => {
      b.pads = [
        { id: 'M1', ref: 'R2', pin: '1', net: 'A', layer: 'top', x: 10, y: 10, widthMm: 1, heightMm: 1, smd: true },
        { id: 'M2', ref: 'R2', pin: '2', net: 'A', layer: 'top', x: 11.15, y: 10, widthMm: 1, heightMm: 1, smd: true }
      ];
      b.tracks = [];
      b.components = [];
      return undefined;
    }
  },
  {
    defect: 'mask registration margin', expectedRuleId: 'DRC-MFG-007',
    mutate: (b) => {
      b.maskExpansionMm = 0;
      return undefined;
    }
  },
  {
    defect: 'silkscreen over pad', expectedRuleId: 'DRC-ASY-001',
    mutate: (b) => {
      b.silkscreen = [{ id: 'S1', minX: 9.6, minY: 9.5, maxX: 10.4, maxY: 10.5 }];
      return undefined;
    }
  },
  {
    defect: 'silkscreen over via', expectedRuleId: 'DRC-ASY-002',
    mutate: (b) => {
      b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom' }];
      b.silkscreen = [{ id: 'S1', minX: 19.8, minY: 19.8, maxX: 20.2, maxY: 20.2 }];
      return undefined;
    }
  },
  {
    defect: 'silkscreen outside outline', expectedRuleId: 'DRC-ASY-003',
    mutate: (b) => {
      b.silkscreen = [{ id: 'S1', minX: -1, minY: 5, maxX: 1, maxY: 6 }];
      return undefined;
    }
  },
  {
    defect: 'courtyard overlap', expectedRuleId: 'DRC-ASY-004',
    mutate: (b) => {
      b.components?.push({ ref: 'R2', x: 11, y: 10, widthMm: 3, depthMm: 1.5, heightMm: 0.5 });
      return undefined;
    }
  },
  {
    defect: 'component height vs enclosure', expectedRuleId: 'DRC-ASY-005',
    mutate: (b) => {
      b.enclosureHeightMm = 0.4;
      return undefined;
    }
  },
  {
    defect: 'missing paste aperture', expectedRuleId: 'DRC-ASY-006',
    mutate: (b) => {
      if (b.pads?.[0]) b.pads[0].pasteAperture = false;
      return undefined;
    }
  },
  {
    defect: 'paste on through-hole pad', expectedRuleId: 'DRC-ASY-007',
    mutate: (b) => {
      b.pads?.push({ id: 'PTH1', ref: 'J1', pin: '1', net: 'SIG', layer: 'top', x: 20, y: 20, widthMm: 1.6, heightMm: 1.6, smd: false, drillMm: 0.8, plated: true, pasteAperture: true });
      return undefined;
    }
  },
  {
    defect: 'tombstone thermal imbalance', expectedRuleId: 'DRC-ASY-008',
    mutate: (b) => {
      if (b.pads?.[0]) b.pads[0].connectedToPlane = true;
      return undefined;
    }
  },
  {
    defect: 'via-in-pad without fill', expectedRuleId: 'DRC-ASY-009',
    mutate: (b) => {
      b.vias = [{ id: 'V1', net: 'SIG', x: 10, y: 10, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom', capped: false }];
      return undefined;
    }
  },
  {
    defect: 'missing fiducials for fine pitch', expectedRuleId: 'DRC-ASY-010',
    mutate: (b) => {
      if (b.components?.[0]) b.components[0].finePitchMm = 0.5;
      return undefined;
    }
  },
  {
    defect: 'test-point coverage', expectedRuleId: 'DRC-ASY-011',
    mutate: () => ({ testPointTargetPct: 100 })
  },
  {
    defect: 'mounting-hole copper keepout', expectedRuleId: 'DRC-ASY-012',
    mutate: (b) => {
      b.mountingHoles = [{ id: 'MH1', x: 10, y: 10, holeDiameterMm: 3, headDiameterMm: 6, washerDiameterMm: 7, plated: false }];
      return undefined;
    }
  },
  {
    defect: 'unrouted airwire', expectedRuleId: 'DRC-ELE-001',
    mutate: (b) => {
      b.airwires = [{ id: 'A1', netA: 'SIG', netB: 'OTHER', from: { x: 10, y: 10 }, to: { x: 20, y: 20 } }];
      return undefined;
    }
  },
  {
    defect: 'short between nets', expectedRuleId: 'DRC-ELE-002',
    mutate: (b) => {
      b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 12, y: 10, widthMm: 1, heightMm: 1.2, smd: true });
      return undefined;
    }
  },
  {
    defect: 'isolated copper island', expectedRuleId: 'DRC-ELE-003',
    mutate: (b) => {
      b.tracks?.push({ id: 'TI', net: 'ISO', layer: 'top', widthMm: 0.2, points: [{ x: 20, y: 20 }, { x: 24, y: 20 }, { x: 24, y: 24 }, { x: 20, y: 24 }, { x: 20, y: 20 }] });
      return undefined;
    }
  },
  {
    defect: 'dangling trace stub', expectedRuleId: 'DRC-ELE-004',
    mutate: (b) => {
      b.tracks?.push({ id: 'TS', net: 'SIG', layer: 'top', widthMm: 0.2, points: [{ x: 12, y: 10 }, { x: 15, y: 10 }] });
      return undefined;
    }
  },
  {
    defect: 'starved thermal relief', expectedRuleId: 'DRC-ELE-005',
    mutate: (b) => {
      b.thermals = [{ id: 'TH1', padId: 'P1', net: 'SIG', spokes: 1 }];
      return undefined;
    }
  },
  {
    defect: 'copper imbalance', expectedRuleId: 'DRC-ELE-006',
    mutate: (b) => {
      b.pours = [
        { id: 'PT', net: 'SIG', layer: 'top', minX: 0, minY: 0, maxX: 30, maxY: 30 },
        { id: 'PB', net: 'SIG', layer: 'bottom', minX: 0, minY: 0, maxX: 3, maxY: 3 }
      ];
      return undefined;
    }
  },
  {
    defect: 'plated mounting hole without net', expectedRuleId: 'DRC-ELE-007',
    mutate: (b) => {
      b.mountingHoles = [{ id: 'MH1', x: 25, y: 25, holeDiameterMm: 3, headDiameterMm: 6, washerDiameterMm: 7, plated: true }];
      return undefined;
    }
  },
  {
    defect: 'undocumented controlled impedance', expectedRuleId: 'DRC-DOC-001',
    mutate: (b) => {
      if (b.tracks?.[0]) b.tracks[0].controlledImpedanceOhm = 50;
      return undefined;
    }
  },
  {
    defect: 'high-voltage spacing', expectedRuleId: 'DRC-CLR-005',
    mutate: (b) => {
      b.netVoltagesV = { SIG: 0, OTHER: 400 };
      b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 13.05, y: 10, widthMm: 1, heightMm: 1, smd: true });
      return undefined;
    }
  },
  {
    defect: 'trace current capacity', expectedRuleId: 'DRC-IPC-001',
    mutate: (b) => {
      if (b.tracks?.[0]) b.tracks[0].currentA = 3;
      return undefined;
    }
  }
];

export function buildSyntheticNegativeCorpus(count = 100): DrcCorpusCase[] {
  const base = cleanReferenceBoard();
  const cases: DrcCorpusCase[] = [];
  for (let i = 0; i < count; i++) {
    const injector = INJECTORS[i % INJECTORS.length];
    if (!injector) continue;
    const board = cloneBoard(base);
    const options = injector.mutate(board);
    cases.push({
      id: `NEG-${String(i + 1).padStart(3, '0')}`,
      defect: injector.defect,
      expectedRuleId: injector.expectedRuleId,
      board,
      ...(options ? { options } : {})
    });
  }
  return cases;
}

export function evaluateNegativeCorpus(cases: DrcCorpusCase[] = buildSyntheticNegativeCorpus()): DrcNegativeCorpusReport {
  const missed: DrcNegativeCorpusReport['missed'] = [];
  let detected = 0;
  for (const testCase of cases) {
    const report = runDrc(testCase.board, testCase.options ?? {});
    if (report.violations.some((v) => v.ruleId === testCase.expectedRuleId)) detected++;
    else missed.push({
      id: testCase.id,
      defect: testCase.defect,
      expectedRuleId: testCase.expectedRuleId,
      foundRuleIds: [...new Set(report.violations.map((v) => v.ruleId))]
    });
  }
  return { total: cases.length, detected, missed, pass: missed.length === 0 };
}

export function knownGoodBoard(index: number): DrcBoardInput {
  const width = 25 + index * 3;
  const height = 20 + (index % 5) * 4;
  const padCount = 2 + (index % 5);
  const net = `NET${index}`;
  const y = height / 2;
  const startX = 8;
  const pitch = 3;
  const pads = Array.from({ length: padCount }, (_, i) => ({
    id: `K${index}-P${i + 1}`,
    ref: `K${index}`,
    pin: String(i + 1),
    net,
    layer: 'top' as const,
    x: startX + i * pitch,
    y,
    widthMm: 1,
    heightMm: 1.2,
    smd: true
  }));
  const tracks = pads.slice(1).map((pad, i) => {
    const prev = pads[i] ?? pad;
    return {
      id: `K${index}-T${i + 1}`,
      net,
      layer: 'top' as const,
      widthMm: 0.25,
      points: [{ x: prev.x, y: prev.y }, { x: pad.x, y: pad.y }]
    };
  });
  const span = (padCount - 1) * pitch;
  return {
    widthMm: width,
    heightMm: height,
    thicknessMm: 1.6,
    pads,
    tracks,
    components: [{
      ref: `K${index}`,
      x: startX + span / 2,
      y,
      widthMm: span + 3,
      depthMm: 2,
      heightMm: 0.5 + (index % 3) * 0.3,
      twoPadPassive: padCount === 2
    }],
    maskExpansionMm: 0.05 + (index % 3) * 0.05
  };
}

export function buildKnownGoodCorpus(count = 20): DrcBoardInput[] {
  return Array.from({ length: count }, (_, i) => knownGoodBoard(i));
}

export function evaluateKnownGoodCorpus(boards: DrcBoardInput[] = buildKnownGoodCorpus()): DrcKnownGoodCorpusReport {
  const failures: DrcKnownGoodCorpusReport['failures'] = [];
  boards.forEach((board, index) => {
    const report = runDrc(board);
    if (report.violations.length > 0) {
      failures.push({ index, ruleIds: [...new Set(report.violations.map((v) => v.ruleId))], messages: report.violations.map((v) => v.message) });
    }
  });
  return { total: boards.length, clean: boards.length - failures.length, failures, pass: failures.length === 0 };
}
