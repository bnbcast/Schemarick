import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePinInsertionFrames,
  renderAlligatorClipLeadSvg,
  renderBananaPlugCableSvg,
  renderUsbCableSvg,
  renderBatterySnapSvg,
  SchematicHierarchyTree,
  renderEmbeddedWaveformSvg,
  renderEmbeddedFormulaSvg,
  buildSchematicPdfWithIndex,
  pushAndShoveSegments,
  ripUpAndRetryOrder,
  exportPcbGltfJson,
  buildDistributorSearchUrls,
  createCustomPartDraft,
  attachPartSvgArtwork,
  bindSvgShapeToPin,
  movePinTerminalAnchor,
  CustomPartSimHookRegistry,
  buildCustomLibraryGistPayload,
  sortCommunityParts,
  cacheDatasheetPdf,
  getCachedDatasheetPdf,
  solveTransientMnaRc,
  Hd44780FourBitSim,
  FingerprintSensorSim,
  midiNoteToFrequencyHz,
  midiNoteName,
  pcmSamplesToAnalogAdc,
  createPcb3dSceneConfig,
  buildIc3dGeometrySpec,
  buildResistor3dSpec,
  buildCapacitor3dSpec,
  computeLed3dGlow,
  servoHornTransformDeg,
  buildPinHeader3dSpec,
  generateCopperReliefHeightmap,
  generateTurntableCameraAngles,
  parseEnclosureBoundsObj,
  checkSilkscreenLegibility,
  generate3dJumperArchPoints,
  GpuResourcePool,
  diffPcb3dRevisions,
  temperatureToThermalHex,
  LwwCircuitCrdt,
  pruneStalePresence,
  summarizeClassProgress,
  stepKeyboardWiringCursor,
  StudioPluginRegistry,
  auditPinoutRevision,
  computePwmVsDacSnrDb,
  autocompleteGlslToken,
  parseSerialChartLine,
  encodeArduinoUiEvent,
  formatOscRelayPacket,
  matchMqttTopic,
  ImmediateGuiState,
  scrubNumericToken,
  extractInlineHexColors,
  mergeHotReloadState,
  detectAssetPreviewKind,
  wrapSvgAsMinimalVectorPdf,
  tokenizeCodeLine,
  analyzeCppAstDiagnostics,
  buildStk500PageCommand,
  SandboxWorkerSupervisor,
  parseGitHubRepoUrl,
  MicroPythonPinSim,
  CircuitPythonNeoPixelSim,
  compileBlocksToArduinoCpp,
  createP5HardwareBridge,
  evaluateDataflowGraph,
  OfflineLibraryRegistryCache,
  buildSelfContainedArchiveManifest,
  benchmarkLibraryTick,
  validateCustomShimManifest,
  generateSketchThumbnailSvg,
  filterShowcaseWall,
  ComputeWorkerPool,
  selectCircuitRendererMode,
  solveSparseLinearSystem,
  createSwOfflineStatus,
  runHeadlessBatchSummary,
  buildHilCommandEnvelope,
  formatSriIntegrity,
  getStudioCapabilities
} from '../src/studio/studio-wiring.ts';

test('batch1: breadboard, schematic, PCB and export helpers', () => {
  const frames = computePinInsertionFrames([{ pinId: 'p1', targetHole: 'a1' }], 240);
  assert.equal(frames[0]?.seated, true);
  assert.equal(frames[0]?.offsetY, 0);
  assert.ok(renderAlligatorClipLeadSvg(0, 0, 50, 50).includes('alligator-lead'));
  assert.ok(renderBananaPlugCableSvg(0, 0, 50, 50, 'pos').includes('banana-cable'));
  assert.ok(renderUsbCableSvg(0, 0, 80, 20, 'USB-C').includes('USB-C'));
  assert.ok(renderBatterySnapSvg(10, 40, 20, 10, 30, 10, '9V').includes('9V'));

  const tree = new SchematicHierarchyTree();
  tree.addSheet({ id: 'root', title: 'Main', pageNumber: 1, parentId: null, ports: [], partIds: ['U1'] });
  tree.addSheet({ id: 'pwr', title: 'Power', pageNumber: 2, parentId: 'root', ports: [], partIds: ['U2'] });
  assert.equal(tree.flattenBreadthFirst().length, 2);
  assert.equal(tree.validateUniquePages().ok, true);

  assert.ok(renderEmbeddedWaveformSvg([0, 1, 0, -1], 0, 0).includes('polyline'));
  assert.ok(renderEmbeddedFormulaSvg('V = I * R', 0, 0).includes('V = I * R'));
  assert.ok(buildSchematicPdfWithIndex('Demo', [{ label: 'VCC', kind: 'net', page: 1, xPt: 100, yPt: 200 }]).includes('%PDF-1.4'));

  const shoved = pushAndShoveSegments(
    { id: 'a', net: 'N1', x1: 0, y1: 0, x2: 10, y2: 0, widthMm: 0.25 },
    [{ id: 'b', net: 'N2', x1: 0, y1: 0.1, x2: 10, y2: 0.1, widthMm: 0.25 }],
    0.25
  );
  assert.equal(shoved.shovedCount, 1);

  const retry = ripUpAndRetryOrder([{ net: 'CLK', priority: 1, routed: false, lengthMm: 10, conflicts: 2 }]);
  assert.ok(retry.passes >= 1);
  assert.equal(exportPcbGltfJson({ widthMm: 50, heightMm: 30 }).asset && true, true);
  assert.equal(buildDistributorSearchUrls('ATmega328P').length, 3);
});

test('batch2: part editor, transient MNA solver & peripherals', () => {
  let draft = createCustomPartDraft('My Sensor');
  const attached = attachPartSvgArtwork(draft, 'schematic', '<svg><rect/><script>alert(1)</script></svg>');
  assert.equal(attached.valid, true);
  assert.ok(!attached.draft.svgs.schematic.includes('<script'));
  draft = bindSvgShapeToPin(attached.draft, 'VCC', 'rect-1', 10, 20);
  draft = movePinTerminalAnchor(draft, 'VCC', 13, 24, 5);
  assert.equal(draft.pins[0]?.x, 15);
  assert.equal(draft.pins[0]?.y, 25);

  const hooks = new CustomPartSimHookRegistry();
  hooks.register('gain2', (inp) => ({ out: (inp.in ?? 0) * 2 }));
  assert.equal(hooks.evaluate('gain2', { in: 1.5 }, {}, 0.01)?.out, 3);

  assert.ok(buildCustomLibraryGistPayload('Bench', [draft]).files['bench.json']);
  assert.equal(sortCommunityParts([{ slug: 'a', name: 'A', author: 'u', downloads: 5, rating: 4, verified: false, tags: [] }, { slug: 'b', name: 'B', author: 'u', downloads: 2, rating: 5, verified: true, tags: [] }])[0]?.slug, 'b');
  cacheDatasheetPdf('ne555', new Uint8Array([1, 2, 3]));
  assert.equal(getCachedDatasheetPdf('ne555')?.length, 3);

  const rc = solveTransientMnaRc(5, 1000, 1e-6, 0.005, 50);
  assert.ok((rc.nodeVoltagesV[rc.nodeVoltagesV.length - 1] ?? NaN) > 4.9);

  const lcd = new Hd44780FourBitSim(16, 2);
  const code = 'A'.charCodeAt(0);
  lcd.pulseEnable(true, code >> 4);
  lcd.pulseEnable(true, code & 0xf);
  assert.equal(lcd.getLines()[0]?.[0], 'A');

  const fp = new FingerprintSensorSim();
  fp.enroll(7, 'abc');
  assert.equal(fp.match('abc').id, 7);
  assert.equal(midiNoteToFrequencyHz(69), 440);
  assert.equal(midiNoteName(60), 'C4');
  assert.ok(pcmSamplesToAnalogAdc(new Float32Array([0, 1, -1]), 12).peakAdc >= 4094);
});

test('batch3: 3D PCB viewer specs & utilities', () => {
  assert.equal(createPcb3dSceneConfig(60, 40).backend, 'webgl2');
  assert.equal(buildIc3dGeometrySpec('QFN', 32).hasExposedPad, true);
  assert.equal(buildResistor3dSpec(4700).bands[0], 'yellow');
  assert.equal(buildCapacitor3dSpec('electrolytic', 100).polarityStripe, true);
  assert.ok(computeLed3dGlow('#22c55e', 1).emissiveIntensity > 2);
  assert.equal(servoHornTransformDeg(90).rotationZDeg, 0);
  assert.equal(buildPinHeader3dSpec(1, 8, 'male', 'straight').pinsPerRow, 8);
  assert.equal(generateCopperReliefHeightmap(2, 2, new Uint8Array([0, 1, 0, 1])).length, 4);
  assert.equal(generateTurntableCameraAngles(12).length, 12);
  assert.equal(parseEnclosureBoundsObj('v 0 0 0\nv 10 20 30')?.vertexCount, 2);
  assert.equal(checkSilkscreenLegibility(1.5, 250, 0).readable, true);
  assert.equal(generate3dJumperArchPoints({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 10, 8).length, 9);
  const pool = new GpuResourcePool();
  let disposed = 0;
  pool.track({ dispose: () => { disposed++; } });
  assert.equal(pool.disposeAll(), 1);
  assert.equal(disposed, 1);
  const diff = diffPcb3dRevisions([{ ref: 'R1', x: 0, y: 0 }], [{ ref: 'R1', x: 5, y: 0 }, { ref: 'C1', x: 1, y: 1 }]);
  assert.deepEqual(diff.added, ['C1']);
  assert.deepEqual(diff.moved, ['R1']);
  assert.match(temperatureToThermalHex(80), /^#[0-9a-f]{6}$/);
});

test('batch4: collab, education & WebGL shader helpers', () => {
  const crdt = new LwwCircuitCrdt();
  const op = crdt.localUpsert('p1', 'R1', { x: 10 });
  assert.equal(crdt.apply(op), true);
  assert.equal(crdt.snapshot().R1?.x, 10);
  assert.equal(pruneStalePresence([{ peerId: 'a', name: 'A', color: '#fff', x: 0, y: 0, lastSeenMs: 1000 }], 20000).length, 0);
  assert.equal(summarizeClassProgress([{ studentId: 's1', name: 'S', assignmentId: 'a', score: 90, passedChecks: 2, totalChecks: 2, submittedAt: 0 }]).passRate, 100);
  const kw = stepKeyboardWiringCursor({ pinIndex: 0, sourcePin: null, totalPins: 2 }, 'Enter', ['p1', 'p2']);
  const kw2 = stepKeyboardWiringCursor(kw.state, 'ArrowRight', ['p1', 'p2']);
  const kw3 = stepKeyboardWiringCursor(kw2.state, 'Enter', ['p1', 'p2']);
  assert.deepEqual(kw3.completedWire, { from: 'p1', to: 'p2' });
  const plugins = new StudioPluginRegistry();
  plugins.register({ id: 'p', title: 'P', mount: () => {} });
  assert.equal(plugins.list().length, 1);
  assert.equal(auditPinoutRevision(['VCC', 'GND'], ['GND', 'VCC']).match, true);
  assert.ok(computePwmVsDacSnrDb(8, 12).deltaDb > 20);
  assert.ok(autocompleteGlslToken('vec').includes('vec3'));
});

test('batch5, batch6 & batch7: bridge, IDE, modes, perf & capabilities', () => {
  assert.equal(parseSerialChartLine('temp:25.5,hum:60').temp, 25.5);
  assert.equal(encodeArduinoUiEvent({ type: 'key', key: 'A' }), 'EVT:K:A\n');
  assert.ok(formatOscRelayPacket({ address: 'synth/freq', args: [440] }).includes('/synth/freq'));
  assert.equal(matchMqttTopic('home/+/temp', 'home/lab/temp'), true);
  const gui = new ImmediateGuiState();
  assert.equal(gui.slider('gain', 2, 0, 1), 1);
  assert.equal(scrubNumericToken('x = 10;', 4, 6, 5), 'x = 15;');
  assert.equal(extractInlineHexColors('color = "#ff00aa"')[0]?.hex, '#ff00aa');
  assert.equal(mergeHotReloadState({ a: 5 }, { a: 1, b: 2 }).a, 5);
  assert.equal(detectAssetPreviewKind('tone.wav'), 'audio');
  assert.ok(wrapSvgAsMinimalVectorPdf('Plot').includes('%PDF-1.4'));
  assert.equal(tokenizeCodeLine('void setup() {}', 'cpp')[0]?.kind, 'keyword');
  assert.ok(analyzeCppAstDiagnostics('int x = "oops";').length >= 1);
  assert.equal(buildStk500PageCommand(0, new Uint8Array([1, 2])).length, 7);
  const sup = new SandboxWorkerSupervisor(() => ({ terminate: () => {}, postMessage: () => {} }));
  sup.start();
  sup.restart();
  assert.equal(sup.restartCount, 1);

  assert.equal(parseGitHubRepoUrl('https://github.com/adafruit/Adafruit_NeoPixel')?.repo, 'Adafruit_NeoPixel');
  const mpy = new MicroPythonPinSim();
  mpy.evalRepl('p2 = Pin(2, Pin.OUT)');
  mpy.evalRepl('p2.value(1)');
  assert.equal(mpy.getPin(2), 1);
  const np = new CircuitPythonNeoPixelSim(4);
  np.fill([255, 0, 128]);
  assert.deepEqual(np.pixels[3], [255, 0, 128]);
  assert.ok(compileBlocksToArduinoCpp([{ kind: 'pinMode', pin: 13, mode: 'OUTPUT' }]).includes('pinMode(13, OUTPUT)'));
  let written = 0;
  const p5hw = createP5HardwareBridge(() => 5, (_, v) => { written = v; });
  p5hw.digitalWrite(13, true);
  assert.equal(written, 5);
  assert.equal(evaluateDataflowGraph([{ id: 'a', type: 'input' }, { id: 'b', type: 'scale', param: 2 }], [{ from: 'a', to: 'b' }], { a: 3 }).b, 6);
  const cache = new OfflineLibraryRegistryCache();
  cache.put({ name: 'Wire', version: '1.0.0', cachedAt: 0 });
  assert.equal(cache.get('Wire')?.version, '1.0.0');
  assert.equal(buildSelfContainedArchiveManifest('Demo', {}, []).format, 'schemarick-bundle/v1');
  assert.ok(benchmarkLibraryTick('noop', () => {}, 10).iterations === 10);
  assert.equal(validateCustomShimManifest({ name: 's', version: '1.0', entry: 'index.js' }).ok, true);
  assert.ok(generateSketchThumbnailSvg('Blink').includes('<svg'));
  assert.equal(filterShowcaseWall([{ id: '1', title: 'T', author: 'A', tags: ['esp32'], likes: 1 }], 'esp32').length, 1);

  assert.equal(selectCircuitRendererMode(600), 'canvas2d');
  const sol = solveSparseLinearSystem([[2, 1], [1, 3]], [5, 5]);
  assert.ok(Math.abs((sol[0] ?? NaN) - 2) < 1e-6 && Math.abs((sol[1] ?? NaN) - 1) < 1e-6);
  assert.equal(createSwOfflineStatus(true, false, 'v1').offlineReady, true);
  assert.equal(runHeadlessBatchSummary([{ circuitId: 'c1', ticks: 10, dtMs: 5 }]).estimatedSimMs, 50);
  assert.equal(buildHilCommandEnvelope('reset', {}).protocol, 'schemarick-hil/v1');
  assert.equal(formatSriIntegrity('abc').startsWith('sha384-'), true);
  assert.equal(getStudioCapabilities(600).recommendedRenderer, 'canvas2d');
  assert.equal(new ComputeWorkerPool(2).pendingCount, 0);
});
