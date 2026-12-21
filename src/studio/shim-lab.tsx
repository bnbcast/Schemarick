/* Virtual-peripherals lab: interactive demos for the built-in library shims.
   Each row runs a real shim instance and shows its output, so the shims are exercised by the app UI. */
import { useState } from 'react';
import type { ChangeEvent } from 'react';
import type { CircuitInstance, WebkitAudioWindow } from '../types/schemarick.d.ts';
import { Icon } from '../icons.tsx';
import {
  OneWireTempShim, MqttClientShim, GfxCanvasShim, TaskSchedulerShim, newPingDistanceToEchoUs,
  DotStarStripShim, gpsDistanceMeters, IrRemoteShim, PreferencesNvsShim, ads1115VoltsToRaw
} from './library-builtins.ts';
import { RunningAverage, DebounceButtonShim, PinnedLibraryStore, resolveLibraryDependencies, parseLibraryManifest, checkLicenseCompliance, flagDeprecatedApis, compareLibraryFootprint, getStarterForLanguage } from './library-shims.ts';
import { runHeadlessShimSuite, shimSuiteFingerprint } from './hw-shim-sim.ts';
import { SandboxPermissionSet, calcTypeScriptCoveragePct } from './ide-platform-extras.ts';
import { validateCircuitJson, buildEmbedIframeHtml, validateCustomSvg, convertLength, generateGenericIc, generatePinHeader, generateConnectorSpec, generateScrewTerminal, computeCourtyardRect, SUBCIRCUIT_SNIPPETS } from './part-generators.ts';
import { DirtySubgraphTracker, adaptiveTimestepSec } from './perf-utils.ts';
import { batteryLoadedVoltage, solarCellCurrentA, rcChargeVoltage, lcTankResonance, detectHBridgeShootThrough, quantizeAdcSample, sampleFunctionGenerator, solveBenchPowerSupply, SeededReplayRng } from './sim-instruments.ts';
import { SMD_FOOTPRINTS, POWER_FOOTPRINTS, IC_FOOTPRINTS, NET_CLASS_PRESETS, ESP32_WROOM_LAND_PATTERN, RPI_PICO_LAND_PATTERN, planPanelLayout, checkAnnularRing, checkDrillClearance, checkPadToPadClearance, checkEdgeClearance } from './pcb-tools.ts';
import { PCB_MATERIAL_PRESETS, getBoardMaterialSwatch, computeExplodedLayerOffsets, checkMaxComponentHeight, clipItemsByPlaneZ, measure3dDistanceMm, CameraViewpointStore } from './viewer3d-tools.ts';
import { checkAabbCollision, computeStandoffPositions, HDRI_LIGHTING_PRESETS, verifyDrillHoleAlignment, filterVisibleParts3d, getSoldermaskOpacity, getDropInProgress, getHighlightedNetMeshes, buildKeepoutVolumeBox, getNorthUpCameraPose } from './viewer3d-extras.ts';
import { theveninFromDivider, designFilterCutoff, opAmpGain, heatsinkThermalCPerW, microstripImpedanceOhm, estimateBatteryRuntimeHours, awgVoltageDrop, decodeSmdResistorCode, crystalLoadCapsPf, i2cPullupResistorRange } from './ee-calculators.ts';
import { SOLDER_DEFECT_GUIDE, ESD_SAFETY_CHECKLIST, rankLeaderboard, ACHIEVEMENT_BADGES, unlockedBadges, estimateEyeOpening01, reflectionCoefficientGamma, flybackSpikeComparison, simulateInputNoise, estimateMosfetGateRiseNs, classifyBjtRegion } from './electronics-extras.ts';
import { guardNullDeref, estimateHeapFragmentation, LineProfiler, STRICT_WARNING_PRESETS, extractCppStructs, VirtualEeprom, detectLibraryVersionConflicts } from './debugger-extras.ts';
import { extractTemplateNames, parseDefaultParams, countLambdaExpressions, SafePointerBox, splitCompilationUnits, InterruptControllerSim, SleepModeTracker, ProcessingColorCompat, validateStateMachineGraph, PWA_FILE_HANDLERS } from './compiler-cpp-extras.ts';
import { DebugStepController, CallStackTracker, formatGhostValueHint, ErrorPauseState, AUnitSuite, generatePinFuzzVectors, resolveOverloadKey, evalIfdefDirective, HardwareTimerState } from './compiler-runtime.ts';
import { opticalEncoderRpm, tmcMicrostepAngleDeg, VirtualMqttBroker, BleGattRegistry, formatCanFrame, OV2640_SAMPLE_SCENES, vibrationIntensity01, SpiFlashMemory, OscPacketMonitor, MidiNoteTracker } from './comms-buses.ts';
import { Hub75FrameBuffer, mapTouchToDisplay, chooseEpaperRefreshMode, OledPageBuffer, parseGlslCompileErrors, extractGlslUniforms, POST_FX_PRESETS, downsamplePointCloud, GpuFrameStats, WebGlRecoveryState } from './display-shader-helpers.ts';
import { scoreSketchStyle, EASING_FUNCTIONS, bitmapToProgmemC, rgbToRgb565, imageDataToRgb565Header, crc16Modbus, generateCrc16CSnippet, bitBreakdown, calcPwmStats, hexToColorConstants, pcmSamplesToCArray, analyzePidStepResponse, formatBezierSnippet, glyphToCArray } from './codegen-tools.ts';
import { STACKUP_LAYERS, createViaSpec, computeDiffPairOffsets, generateHatchedPourLines, isPointInKeepout, detectDanglingTraceStubs, mazeRouteGridAStar, sortNetsByPriority, LayerVisibilityState, filterRatsnestByNetClass } from './pcb-autoroute.ts';
import { createRectBoardOutline, buildRoundedRectOutline, buildCircularOutline, addBoardCutout, generateViaStitchingGrid, miterBend45, computeTeardropPolygon, generateSerpentineMeander, generateThermalReliefSpokes, autoPlaceRefdesLabel, countRatsnestAirwires } from './pcb-export-helpers.ts';
import { findNearestSnapPin, stretchRubberBandWire, routeOrthogonalOr45, wireBridgeHopArcPath, checkFloatingDigitalInputs, CONNECTOR_CUTOUT_SPECS, UNO_R3_SHIELD_HEADERS, flipFootprintToBottom, computePadClearanceRing, walkAroundObstaclePath } from './pcb-footprint-extras.ts';
import { generateBreakawayTabsSvg, generateStencilTextSvg, diffPcbRevisions, buildAssemblyGuideMarkdown, exportSchematicSymbolSvg, exportPcbFootprintSvg, buildBreadboardOverlaySvg, formatCliCheckSummary, buildPocketPinoutCardSvg, PidController } from './pcb-svg-library.ts';
import { AnnotatedTour, explainBuiltinFunction, runCodingChallengeTests, compareSolutionMetrics, HintLadder, suggestNonBlockingMillis, formatPointerDiagram, buildHandoutMarkdown, DAILY_PROMPTS, getDailyPrompt, filterShowcaseByTag } from './learning-extras.ts';
import { buildLocalFontStack, rgbToHexString, hexToRgbTuple, computeAnaglyphRgb, evalQuadraticBezierPatch, SKETCH_CONTROL_OVERLAY_KEYS, VIRTUAL_DPAD_LAYOUT, VirtualDataFolder, AnimationTimeline, buildBarcodeSvg, buildSketchPwaManifest } from './creative-extras.ts';
import { TEXTURE_CONFIG, PingPongBufferState, sdfCircle2d, sdfBox2d, fftToEqualizerBars, imuAccelToPitchRoll, ultrasonicToCameraZoom, MSAA_SAMPLE_PRESETS, sliceScalarVolume, estimateMotionVector, canMuxCanvasAudio } from './creative-shader-extras.ts';
import { applyWarningPolicy, assertEqual, assertNear, CycleCounter, LineCoverageTracker, RecursionGuard, safeArrayAt, safeIntDiv, WatchdogTimer } from './debugger-core.ts';
import { SketchConsole, formatConsoleTable, FrameProfiler, getHeapSnapshot } from './sketch-utils.ts';
import { computeImageHistogram, findFoldableRanges, rainbowBracketDepths, simulateColorBlind } from './ide-helpers.ts';
import { extractColumnSelection, P5_LIFECYCLE_HOOKS } from './ide-platform-extras.ts';
import { findColorCentroid, requestCanvasPointerLock, setCanvasCursor } from './serial-tools.ts';
import { b64urlDecodeBytes, b64urlEncodeBytes } from './share.ts';
import { worldToScreen } from './camera.ts';
import { catIcon } from './constants.ts';
import { idbGet, idbSet } from './idb-store.ts';
import { summarizeLogicChannels } from './studio-wiring.ts';
import { generateStripboardTracks, generatePerfboardPads, StripboardTrackCuts, getWireLayerOrder, buildRibbonCableOffsets, twistedPairPaths, ComponentLockRegistry, ComponentGroupRegistry, rotatePointArbitrary, LED_COLOR_HEX } from './breadboard-extras.ts';
import { flipBreadboardX, detectMisalignedIcLegs, getConnectedRailHoles, filterBreadboardRatsnest, daisyChainPowerRails, busEntryTapSvg, splitMultiUnitIc, dimensionCalloutSvg, buildPropertiesTableRows, renderDnpCrossOverlaySvg } from './breadboard-visual-extras.ts';
import { CommentThreadStore, gradeRubric, createProjectMetadata, hasRolePermission, UndoTree, ShortcutRemapper } from './collab-tools.ts';
import { buildShareLinkMeta, forkProjectSnapshot, evaluateBlinkTestbench, PROJECT_TEMPLATES_META, filterCommandPalette, tUi, formatLocalizedNumber } from './collab-extras.ts';
import { SnapshotTimeline, BranchingCircuitStore, CrashRecoveryBuffer, TutorialRecorder, verifyWiringChecklist, serializeUndoHistory } from './collab-sync-extras.ts';
import { createPhotoOverlayTransform, updateWireBendpoint, getSymbolStandardStyle, CrossProbeSelection, buildGroundPourRect, clipSilkscreenFromPads, createSilkscreenTextStyle, solveOpAmpDynamicLimits, SCOPE_SCALE_PRESETS, currentDotVelocityPxPerSec } from './visual-routing-extras.ts';
import { colorHsl, noiseSeed, noiseDetail, fbm1D, noise1D, noise2D, noise3D, generatePalette, Turtle2D, drawRadialSymmetry, Particle2D, applySpringForce, drawPrintGuides, drawOnionSkin, drawShutterFlash, findThresholdBlobs, polylinesToGcode, lerpColorHex, bezierPoint, curvePoint, drawBezier, randomGaussian, PVector, PShape, parseSvgPathToShape, PImage, createSketch2D } from './creative2d.ts';
import { perspectiveMatrix, orthoMatrix, lookAtMatrix, buildPlaneMesh, buildBoxMesh, buildSphereMesh, buildCylinderMesh, buildConeMesh, buildTorusMesh, intersectRaySphere, exportMeshObj, exportMeshStl, computeMeshBounds, parseObjMesh, parseAsciiStlMesh, buildTerrainMesh, computeVertexNormals, extractWireframeEdges, MeshBuilder3D, Quat, toneMap, exportToShadertoy } from './creative3d.ts';
import { OrbitCameraState, createLight, defaultThreePointLights, createMaterial, shininessToRoughness, createShaderUniforms, linearFogFactor, expandLSystem, buildVectorFieldArrows, buildInstanceMatrices } from './creative3d-extras.ts';
import { parseCsvTable, formatCsvTable, projectMercator, projectEquirectangular, splitTokens, joinStrings, trimStr, matchAllStr, loadJSON, parseXML, serializeXML, loadStrings, loadBytes, kvStore, loopPhase, VIDEO_EXPORT_PRESETS, SensorCsvLogger, renderMiniMarkdown, SAMPLE_DATASETS, spriteSheetFrame, normalizeSeries, testRegex, safeFetchText, preloadImages, wrapSvgDoc, formatFrameFilename } from './sketch-data.ts';
import { createOsc, createNoiseBuffer, applyAdsr, createFilter, createDelayFx, createDistortionCurve, createFftAnalyzer, createWaveformAnalyzer, BeatDetector, encodeWavPcm16, createMetronome, loadSoundFile, createStereoPanner } from './audio-synth.ts';
import { computeMagnitudeSpectrum, findScopeTriggerIndex, buildLissajousPairs, decodeOneWirePulseUs, simulateButtonBounce, injectSignalNoise, classifyDiodeDropTest, detectGroundLoopRisk, checkReversePolarityRisk, FaultInjector } from './audio-data-extras.ts';
import { NeoPixelStrip, Max7219Matrix, escPwmToThrottle, differentialDriveMix, RfidCardEmulator, VirtualSdFs, soilMoistureToAdc, gasPpmToVoltage, solenoidStrokePosition, RPI_40PIN_GPIO_MAP } from './robotics-sensors.ts';
import { LcdCgramBuffer, SEVEN_SEG_FONT, encodeSevenSegDigit, STEPPER_HALF_STEP_SEQ, dcMotorStep, encodeNecIrFrame, buildModbusRtuFrame, hx711WeightToAdc, pressureToAltitudeM, peltierSideTemps, ssrZeroCrossGate, optocouplerOutputMa, RtcClockState } from './sensor-models.ts';
import { decodeI2cFrame, decodeSpiFrame, decodeUartBytes, QuadratureEncoder, formatNmeaGpgga, SchmittTrigger, AnalogMux16, ShiftRegisterChain, evaluateLipoBms, USB_PD_PROFILES, negotiateUsbPd } from './protocol-decoders.ts';
import { checkThermalWattageExceeded, FuseModel, inductorFlybackVoltage, astable555Waveform, pwmRipplePeakToPeakV, simulateContactBounce, checkContinuityBeep, bridgeRectifierOutputV, buckInductorRippleA, checkOpAmpClipping } from './power-sim-tools.ts';
import { eulerToRotationMatrix3, estimateLevelShifterRiseNs, checkAtmega328MinimalCircuit, solve2x2NodalSystem, formatMultimeterReading, classifyScopeTriggerState, checkWiringBugPuzzle, GLOSSARY_TERMS, DATASHEET_SECTION_GUIDE, checkCommonGroundConnected } from './electronics-sim-extras.ts';
import { diffCircuits, formatRevisionChangelog, solveWheatstoneBridge, solenoidInductanceUh, SpacedRepetitionDeck, checkNyquistAliasing, buildTruthTable, ComplementaryImuFilter, stepperMicrostepCurrents, solveZenerRegulator } from './control-logic-tools.ts';
import { ohmsLawHydraulicAnalogy, verifyKirchhoffVoltageLoop, rcTransientWithTangent, acImpedancePhasor, resistorBandsFromOhms, recommendDecouplingCaps, simplifyKarnaugh2Var, compileFsmToArduino, softwareDebounceCheck, buildLearnCertificateSvg } from './education-tools.ts';
import { curvedWireBezierPath, snapToBreadboardGrid, curvedWireSagPath, stripedWireSvg, WIRE_THICKNESS_BY_CLASS, wireThicknessForClass, generateBreadboardLayout, detectTrenchStraddle, measureDistanceMmAndMils, alignPoints, distributePoints, RESISTOR_WATTAGE_SCALE } from './wire-tools.ts';
import { refPrefixForSlug, autoAnnotateInstances, searchComponents, replaceComponentParamValue, ErcWaiverList, annotateWithScheme, renderTitleBlockSvg, VariantManager, classifyPinDirection, checkOutputConflicts, checkVoltageDomainMismatch, checkUndrivenPowerInputs, checkUnconnectedPins } from './schematic-tools.ts';
import { GLOBAL_VCC_SYMBOL, POWER_RAIL_SYMBOLS, GROUND_SYMBOLS, formatOffPageRef, DE_MORGAN_GATE_EQUIV, renderNoteBoxSvg, createTestPoint, createMountingHole, ManualJunctionRegistry, checkBusWidthMatch } from './schematic-extras.ts';
import { mirrorPoint, disconnectAllWires, swapComponentVariant, swapIcGatePins, ButtonControlState, RotarySwitchState, DipSwitchBank, PotentiometerKnob, JoystickAxisState, TraceLockRegistry } from './pcb-ui-helpers.ts';
import { StickyNoteStore, formatWireLabelTag, KeypadMatrix4x4, SpiceSubcircuitStore, extractPinsFromText, LIBRARY_EXAMPLE_INDEX, getLibraryMigrationHint, scaffoldLibraryFiles, generateLibraryMarkdownDocs, searchLibraryDocs } from './io-extras.ts';
import { NetLabelRegistry, createHierarchicalPort, expandBusNotation, NoConnectRegistry, PowerFlagRegistry, pairDifferentialNets, createNetTie, snapSchematicGrid, exportKicadNetlistSExpr, buildSilkscreenTagSvg } from './eda-format-tools.ts';
import { buildOdbManifest, inspectGerberLayer, parseEaglePartList, parseFritzingInstances, parseEasyEdaSummary, getExportBackgroundFill, diffGerberLayers, bundleCircuitAndSketchHtml, isSupportedShareFile, HOSTING_DOMAIN_CHECKLIST } from './eda-interchange.ts';
import { parseParamAnnotations } from './hardware-bridge.ts';
import { MyPartsLibrary, FavoritePartsShelf, RecentPartsHistory, forkCatalogPart, PART_LIFECYCLE_BADGES, parseInventoryCsv, InventoryQuantityTracker, filterPartsOwned, comparePartsTable, checkPinoutCompatibility } from './part-library-tools.ts';
import { createConnectorPin, InternalBusMap, createDatasheetMeta, SWITCH_RELAY_FOOTPRINTS, parseFzpMetadata, PartVersionLog, qfnPadWizard, create3dModelLink, compareFootprintSizes, buildBrokenDatasheetIssueUrl } from './part-editor-extras.ts';
import { createPartVendorMeta, IC8_PACKAGE_VARIANTS, PartBinTree, ipc7351SmdPadWizard, checkOperatingRatings, estimateJunctionTempC, findDropInAlternatives, filterCatalogParametric, sortCatalogBy, matchesQuickAddQuery } from './part-ratings.ts';

export function ShimLab() {
  const [out, setOut] = useState<Record<string, string>>({});
  const [adsV, setAdsV] = useState('1.25');
  const [pingCm, setPingCm] = useState('100');
  const mkCtx = (w = 120, h = 80): CanvasRenderingContext2D => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    if (!c) throw new Error('2D context unavailable');
    return c;
  };
  const mkAudio = (): AudioContext => {
    const AC = window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;
    if (!AC) throw new Error('Web Audio unavailable');
    return new AC();
  };
  const [busy, setBusy] = useState('');
  const run = async (id: string, fn: () => string | Promise<string>) => {
    setBusy(id);
    try { const val = await fn(); setOut((o) => ({ ...o, [id]: val })); }
    catch (e) { setOut((o) => ({ ...o, [id]: 'error: ' + (e instanceof Error ? e.message : String(e)) })); }
    finally { setBusy(''); }
  };

  const demos: Array<{ id: string; label: string; hint: string; run: () => string | Promise<string> }> = [
    {
      id: 'onewire', label: 'DS18B20 temperature', hint: 'OneWireTempShim',
      run: () => { const s = new OneWireTempShim(); s.tempC = 22.5; return s.getTempC() + ' °C = ' + s.getTempF() + ' °F'; }
    },
    {
      id: 'mqtt', label: 'MQTT publish', hint: 'MqttClientShim',
      run: () => { const c = new MqttClientShim(); c.publish('home/temp', '22.5'); c.publish('home/hum', '45'); return c.outbox.map((m) => m.topic + '=' + m.payload).join(' · '); }
    },
    {
      id: 'gfx', label: 'GFX draw ops', hint: 'GfxCanvasShim',
      run: () => { const g = new GfxCanvasShim(); g.drawPixel(1, 2, 0xFFFF); g.drawLine(0, 0, 10, 10, 0xF800); g.drawRect(2, 2, 8, 8, 0x07E0); return g.ops.length + ' ops · ' + g.ops.map((o) => o.op).join(', '); }
    },
    {
      id: 'tasks', label: 'Cooperative tasks', hint: 'TaskSchedulerShim',
      run: () => { const s = new TaskSchedulerShim(); let n = 0; s.add(100, () => n++); s.add(250, () => (n += 10)); const ran = s.execute(300); return ran + ' ran @300ms → counter ' + n; }
    },
    {
      id: 'ping', label: 'HC-SR04 echo · ' + pingCm + ' cm', hint: 'newPingDistanceToEchoUs',
      run: () => newPingDistanceToEchoUs(parseFloat(pingCm) || 0) + ' µs round-trip'
    },
    {
      id: 'dotstar', label: 'DotStar pixel', hint: 'DotStarStripShim',
      run: () => { const d = new DotStarStripShim(8); d.setPixel(3, 255, 0, 128, 20); const p = d.getPixel(3); return 'px3 R' + p[0] + ' G' + p[1] + ' B' + p[2] + ' @' + p[3] + '/31'; }
    },
    {
      id: 'gps', label: 'GPS distance', hint: 'gpsDistanceMeters',
      run: () => gpsDistanceMeters(48.8584, 2.2945, 51.5007, -0.1246) + ' m (Eiffel → Big Ben)'
    },
    {
      id: 'ir', label: 'IR NEC frame', hint: 'IrRemoteShim',
      run: () => { const r = new IrRemoteShim(); r.sendNec(0x20DF10EF); return 'decoded 0x' + ((r.decode() ?? 0) >>> 0).toString(16).toUpperCase(); }
    },
    {
      id: 'nvs', label: 'NVS preferences', hint: 'PreferencesNvsShim',
      run: () => { const p = new PreferencesNvsShim(); p.put('wifi', 'ssid', 'Schemarick'); p.put('wifi', 'ch', 6); return 'ssid=' + p.get('wifi', 'ssid') + ' · ch=' + p.get('wifi', 'ch'); }
    },
    {
      id: 'ads', label: 'ADS1115 code · ' + adsV + ' V', hint: 'ads1115VoltsToRaw',
      run: () => 'raw ' + ads1115VoltsToRaw(parseFloat(adsV) || 0) + ' @ ±4.096 V'
    },
    {
      id: 'avg', label: 'Running average', hint: 'RunningAverage',
      run: () => { const a = new RunningAverage(4); [2, 4, 6, 8, 10].forEach((x) => a.add(x)); return 'window avg = ' + a.average().toFixed(2); }
    },
    {
      id: 'debounce', label: 'Button debounce', hint: 'DebounceButtonShim',
      run: () => { const d = new DebounceButtonShim(20); let roses = 0; ([[true, 0], [false, 5], [true, 12], [true, 25], [true, 40]] as Array<[boolean, number]>).forEach(([p, t]) => { d.update(p, t); if (d.rose()) roses++; }); return 'stable=' + (d.read() ? 'down' : 'up') + ' · rose edges=' + roses; }
    },
    {
      id: 'neopixel', label: 'NeoPixel strip', hint: 'NeoPixelStrip',
      run: () => { const s = new NeoPixelStrip(8); s.setPixel(0, 255, 0, 0); s.setPixel(1, 0, 255, 0); const p = s.getPixel(1); return 'px1 = rgb(' + p.join(',') + ') of 8'; }
    },
    {
      id: 'max7219', label: 'MAX7219 matrix', hint: 'Max7219Matrix',
      run: () => { const m = new Max7219Matrix(2); m.setRow(0, 3, 0b10110010); return 'row3 = 0x' + m.getRow(0, 3).toString(16).toUpperCase(); }
    },
    {
      id: 'esc', label: 'ESC PWM throttle', hint: 'escPwmToThrottle',
      run: () => { const r = escPwmToThrottle(1600); return Math.round(r.throttle01 * 100) + '% → ' + Math.round(r.rpm) + ' rpm'; }
    },
    {
      id: 'drivetrain', label: 'Differential drive', hint: 'differentialDriveMix',
      run: () => { const m = differentialDriveMix(0.6, 0.3); return 'left ' + m.left.toFixed(2) + ' · right ' + m.right.toFixed(2); }
    },
    {
      id: 'rfid', label: 'RFID tap', hint: 'RfidCardEmulator',
      run: () => { const r = new RfidCardEmulator(); r.tap('04A2B3C4'); const uid = r.readUid(); r.remove(); return 'uid ' + uid + ' → after remove ' + r.readUid(); }
    },
    {
      id: 'sd', label: 'Virtual SD card', hint: 'VirtualSdFs',
      run: () => { const fs = new VirtualSdFs(); fs.write('/data.csv', 't,v\n0,5'); const n = fs.read('/data.csv')?.length || 0; return fs.list().length + ' file · ' + n + ' bytes'; }
    },
    {
      id: 'soil', label: 'Soil moisture', hint: 'soilMoistureToAdc',
      run: () => '40% → ADC ' + soilMoistureToAdc(40) + ' (10-bit)'
    },
    {
      id: 'gas', label: 'Gas sensor', hint: 'gasPpmToVoltage',
      run: () => '300 ppm → ' + gasPpmToVoltage(300).toFixed(2) + ' V'
    },
    {
      id: 'solenoid', label: 'Solenoid stroke', hint: 'solenoidStrokePosition',
      run: () => '50% coil, energized → ' + solenoidStrokePosition(0.5, true).toFixed(2)
    },
    {
      id: 'rpi', label: 'RPi GPIO map', hint: 'RPI_40PIN_GPIO_MAP',
      run: () => 'pin 3 = ' + (RPI_40PIN_GPIO_MAP[3] ?? 'n/a') + ' · pin 40 = ' + (RPI_40PIN_GPIO_MAP[40] ?? 'n/a')
    },
    {
      id: 'lcd', label: 'LCD custom char', hint: 'LcdCgramBuffer',
      run: () => { const b = new LcdCgramBuffer(); b.createChar(0, [14, 17, 17, 17, 14, 0, 0, 0]); return 'char0 rows: ' + b.getChar(0).join(','); }
    },
    {
      id: 'sevenseg', label: 'Seven-segment font', hint: 'SEVEN_SEG_FONT · encodeSevenSegDigit',
      run: () => 'font keys: ' + Object.keys(SEVEN_SEG_FONT).length + ' · "4"+dp = 0x' + encodeSevenSegDigit('4', true).toString(16).toUpperCase()
    },
    {
      id: 'stepper', label: 'Stepper sequence', hint: 'STEPPER_HALF_STEP_SEQ',
      run: () => STEPPER_HALF_STEP_SEQ.length + ' half-steps · first [' + (STEPPER_HALF_STEP_SEQ[0]?.join(',') ?? '') + ']'
    },
    {
      id: 'dcmotor', label: 'DC motor step', hint: 'dcMotorStep',
      run: () => { const r = dcMotorStep(0, 6, 0.1); return 'rpm ' + r.rpm + ' · back-EMF ' + r.backEmfV + ' V'; }
    },
    {
      id: 'nec', label: 'NEC IR frame', hint: 'encodeNecIrFrame',
      run: () => '0x' + encodeNecIrFrame(0x04, 0x10).toString(16).toUpperCase()
    },
    {
      id: 'modbus', label: 'Modbus RTU frame', hint: 'buildModbusRtuFrame',
      run: () => 'frame: ' + Array.from(buildModbusRtuFrame(1, 3, [0, 10])).map((x) => x.toString(16).padStart(2, '0')).join(' ')
    },
    {
      id: 'hx711', label: 'HX711 scale', hint: 'hx711WeightToAdc',
      run: () => '250 g → ' + hx711WeightToAdc(250) + ' counts'
    },
    {
      id: 'bmp', label: 'Pressure altitude', hint: 'pressureToAltitudeM',
      run: () => '900 hPa → ' + pressureToAltitudeM(900).toFixed(0) + ' m'
    },
    {
      id: 'peltier', label: 'Peltier sides', hint: 'peltierSideTemps',
      run: () => { const p = peltierSideTemps(25, 0.5); return 'hot ' + p.hotC + ' °C · cold ' + p.coldC + ' °C'; }
    },
    {
      id: 'ssr', label: 'SSR zero-cross', hint: 'ssrZeroCrossGate',
      run: () => 'ac 0V: request on → ' + ssrZeroCrossGate(true, false, 0) + ' · ac 120V: ' + ssrZeroCrossGate(true, false, 120)
    },
    {
      id: 'opto', label: 'Optocoupler out', hint: 'optocouplerOutputMa',
      run: () => '10 mA LED @80% CTR → ' + optocouplerOutputMa(10, 80) + ' mA'
    },
    {
      id: 'rtc', label: 'RTC clock', hint: 'RtcClockState',
      run: () => { const r = new RtcClockState(); r.setEpochMs(1700000000000); return 'now ≈ ' + r.now().toISOString().slice(0, 19).replace('T', ' '); }
    },
    {
      id: 'i2c', label: 'I2C decoder', hint: 'decodeI2cFrame',
      run: () => {
        const sda: boolean[] = [], scl: boolean[] = [];
        const push = (s: boolean, c: boolean, k = 2) => { for (let i = 0; i < k; i++) { sda.push(s); scl.push(c); } };
        push(true, true); push(false, true);
        [1, 0, 1, 0, 0, 0, 0, 0, 0].forEach((b) => { push(b === 1, false); push(b === 1, true); });
        push(false, false); push(false, true); push(true, true);
        const ev = decodeI2cFrame(sda, scl);
        return ev.map((e) => e.type === 'ADDR' ? 'ADDR 0x' + (e.address ?? 0).toString(16).toUpperCase() + e.rw + (e.ack ? ' ACK' : ' NAK') : e.type === 'DATA' ? 'DATA 0x' + (e.byte ?? 0).toString(16) : e.type).join(' · ');
      }
    },
    {
      id: 'spi', label: 'SPI decoder', hint: 'decodeSpiFrame',
      run: () => {
        const mosi: boolean[] = [], miso: boolean[] = [], sck: boolean[] = [], cs: boolean[] = [];
        const push = (m: boolean, mi: boolean, s: boolean, c: boolean, k = 1) => { for (let i = 0; i < k; i++) { mosi.push(m); miso.push(mi); sck.push(s); cs.push(c); } };
        push(false, false, false, true, 2);
        for (let b = 7; b >= 0; b--) { const mb = ((0xA5 >> b) & 1) === 1, rb = ((0x3C >> b) & 1) === 1; push(mb, rb, false, false); push(mb, rb, true, false); }
        push(false, false, false, true, 2);
        const r = decodeSpiFrame(mosi, miso, sck, cs)[0];
        return 'MOSI 0x' + (r ? r.mosi.toString(16).toUpperCase() : '--') + ' · MISO 0x' + (r ? r.miso.toString(16).toUpperCase() : '--');
      }
    },
    {
      id: 'uart', label: 'UART decoder', hint: 'decodeUartBytes',
      run: () => {
        const rx: boolean[] = [];
        const push = (v: boolean, k: number) => { for (let i = 0; i < k; i++) rx.push(v); };
        push(true, 12); push(false, 10);
        for (let b = 0; b < 8; b++) push(((0x41 >> b) & 1) === 1, 10);
        push(true, 12);
        const r = decodeUartBytes(rx, 96000, 9600)[0];
        return r ? '"' + String.fromCharCode(r.byte) + '" (0x' + r.byte.toString(16).toUpperCase() + ') framing ' + (r.framingOk ? 'OK' : 'ERR') : 'no frame';
      }
    },
    {
      id: 'encoder', label: 'Quadrature encoder', hint: 'QuadratureEncoder',
      run: () => { const q = new QuadratureEncoder(); q.step(1); q.step(1); q.step(-1); const s = q.read(); return 'pos ' + s.position + ' · A' + Number(s.a) + ' B' + Number(s.b); }
    },
    {
      id: 'nmea', label: 'NMEA GPGGA', hint: 'formatNmeaGpgga',
      run: () => formatNmeaGpgga(48.8584, 2.2945).slice(0, 44) + '…'
    },
    {
      id: 'schmitt', label: 'Schmitt trigger', hint: 'SchmittTrigger',
      run: () => { const t = new SchmittTrigger(1.0, 2.0); const seq = [0.5, 1.5, 2.2, 1.4, 0.8].map((v) => (t.update(v) ? 1 : 0)); return '0.5/1.5/2.2/1.4/0.8 V → ' + seq.join(' '); }
    },
    {
      id: 'mux', label: 'Analog mux 16', hint: 'AnalogMux16',
      run: () => { const m = new AnalogMux16(); m.select(3); return 'select 3 @ [10,20,30,40] → ' + m.route([10, 20, 30, 40]); }
    },
    {
      id: 'shiftreg', label: 'Shift register', hint: 'ShiftRegisterChain',
      run: () => { const sr = new ShiftRegisterChain(1); for (let i = 0; i < 8; i++) sr.shiftIn(((0xB4 >> i) & 1) === 1); sr.latch(); return 'latched 0x' + (sr.readBytes()[0] ?? 0).toString(16).toUpperCase(); }
    },
    {
      id: 'lipo', label: 'LiPo BMS', hint: 'evaluateLipoBms',
      run: () => { const a = evaluateLipoBms(3.7, 1.2); const b = evaluateLipoBms(4.3, 0.5); return '3.7V/1.2A → ' + a.fault + ' · 4.3V → ' + b.fault; }
    },
    {
      id: 'usbpd', label: 'USB-PD negotiate', hint: 'USB_PD_PROFILES · negotiateUsbPd',
      run: () => { const n = negotiateUsbPd(15, 20); return 'profiles ' + USB_PD_PROFILES.join('/') + ' V · request 15V → ' + n.grantedV + 'V @' + n.maxCurrentA + 'A'; }
    },
    {
      id: 'thermal', label: 'Thermal wattage', hint: 'checkThermalWattageExceeded',
      run: () => { const t = checkThermalWattageExceeded(0.5, 0.25); return t.status + ' · ' + t.utilizationPct + '% of rating'; }
    },
    {
      id: 'fuse', label: 'Fuse / PTC', hint: 'FuseModel',
      run: () => { const f = new FuseModel(2, true); const tripped = f.step(2.5); f.step(0.2); return '2.5A → tripped ' + tripped + ' · after cool-down ' + f.tripped; }
    },
    {
      id: 'flyback', label: 'Inductive flyback', hint: 'inductorFlybackVoltage',
      run: () => inductorFlybackVoltage(0.01, 1, 1e-6, 40) + ' V clamped (10 mH @1A in 1µs)'
    },
    {
      id: 'a555', label: '555 astable', hint: 'astable555Waveform',
      run: () => { const w = astable555Waveform(1000, 47000, 10e-6, 0.01); return w.freqHz + ' Hz · ' + w.dutyPct + '% duty · ' + (w.high ? 'HIGH' : 'LOW'); }
    },
    {
      id: 'ripple', label: 'PWM RC ripple', hint: 'pwmRipplePeakToPeakV',
      run: () => pwmRipplePeakToPeakV(5, 0.5, 490, 1000, 1e-6).toFixed(3) + ' Vpp (5V 50% 490Hz · 1k + 1µF)'
    },
    {
      id: 'bounce', label: 'Contact bounce', hint: 'simulateContactBounce',
      run: () => { const s = simulateContactBounce(true, 4); return s.length + ' levels: ' + s.map((x) => (x ? '1' : '0')).join(''); }
    },
    {
      id: 'continuity', label: 'Continuity beep', hint: 'checkContinuityBeep',
      run: () => '0.5Ω → ' + (checkContinuityBeep(0.5) ? 'BEEP' : 'open') + ' · 47Ω → ' + (checkContinuityBeep(47) ? 'BEEP' : 'open')
    },
    {
      id: 'rectifier', label: 'Bridge rectifier', hint: 'bridgeRectifierOutputV',
      run: () => { const r = bridgeRectifierOutputV(12, 0.7, 0.5, 1000e-6); return '12Vac → ' + r.dcPeakV + ' V peak · ' + r.rippleVpp.toFixed(2) + ' Vpp ripple'; }
    },
    {
      id: 'buck', label: 'Buck ripple', hint: 'buckInductorRippleA',
      run: () => { const b = buckInductorRippleA(12, 5, 100e-6, 500000, 1); return 'duty ' + (b.duty01 * 100).toFixed(0) + '% · ΔI ' + b.rippleA + ' A · peak ' + b.peakA + ' A'; }
    },
    {
      id: 'opamp', label: 'Op-amp clipping', hint: 'checkOpAmpClipping',
      run: () => { const c = checkOpAmpClipping(5, 3.3); return c.clipped ? 'clipped to ' + c.actualVout.toFixed(2) + ' V (' + c.rail + ')' : 'ideal ' + c.actualVout + ' V'; }
    },
    {
      id: 'rotm', label: 'Euler → rotation matrix', hint: 'eulerToRotationMatrix3',
      run: () => { const m = eulerToRotationMatrix3(30, 15); return 'R = [' + m.slice(0, 3).map((v) => v.toFixed(2)).join(', ') + ', …] (' + m.length + ' entries)'; }
    },
    {
      id: 'levelshift', label: 'Level-shifter rise time', hint: 'estimateLevelShifterRiseNs',
      run: () => '4k7 + 100 pF → ' + estimateLevelShifterRiseNs(4700, 100).toFixed(1) + ' ns'
    },
    {
      id: 'atmega', label: 'ATmega328 minimal circuit', hint: 'checkAtmega328MinimalCircuit',
      run: () => { const c = checkAtmega328MinimalCircuit({ hasCrystal: true, hasResetPullup: false, hasDecouplingCap: true }); return c.ok ? 'minimal circuit OK' : 'missing: ' + c.missing.join(' · '); }
    },
    {
      id: 'nodal2x2', label: '2×2 nodal solver', hint: 'solve2x2NodalSystem',
      run: () => { const r = solve2x2NodalSystem(2, -1, 5, -1, 2, 1); return r ? 'v1 ' + r.v1 + ' V · v2 ' + r.v2 + ' V' : 'singular matrix'; }
    },
    {
      id: 'dmm', label: 'Multimeter format', hint: 'formatMultimeterReading',
      run: () => [formatMultimeterReading(4.98, 'voltage'), formatMultimeterReading(0.0123, 'current'), formatMultimeterReading(4700, 'resistance')].join(' · ')
    },
    {
      id: 'trigger', label: 'Scope trigger state', hint: 'classifyScopeTriggerState',
      run: () => 'normal/no-edge → ' + classifyScopeTriggerState('normal', false) + ' · auto → ' + classifyScopeTriggerState('auto', false) + ' · single/edge → ' + classifyScopeTriggerState('single', true)
    },
    {
      id: 'bugpuzzle', label: 'Wiring bug puzzle', hint: 'checkWiringBugPuzzle',
      run: () => { const r = checkWiringBugPuzzle(['A-B', 'B-C', 'C-D'], ['A-B', 'B-X', 'C-D']); return r.solved ? 'solved' : 'missing ' + (r.missing.join(',') || '–') + ' · extra ' + (r.extra.join(',') || '–'); }
    },
    {
      id: 'glossary', label: 'Glossary terms', hint: 'GLOSSARY_TERMS',
      run: () => Object.keys(GLOSSARY_TERMS).length + ' terms · pullup: ' + (GLOSSARY_TERMS.pullup ?? '').slice(0, 48) + '…'
    },
    {
      id: 'dsguide', label: 'Datasheet sections', hint: 'DATASHEET_SECTION_GUIDE',
      run: () => DATASHEET_SECTION_GUIDE.length + ' sections · first: ' + (DATASHEET_SECTION_GUIDE[0]?.section ?? '')
    },
    {
      id: 'commgnd', label: 'Common ground check', hint: 'checkCommonGroundConnected',
      run: () => 'shared GND: ' + checkCommonGroundConnected(['GND1', 'GND2'], ['GND2']) + ' · isolated: ' + checkCommonGroundConnected(['GND1'], ['GND2'])
    },
    {
      id: 'cdiff', label: 'Circuit diff', hint: 'diffCircuits · formatRevisionChangelog',
      run: () => {
        const b = { version: 'v1', parts: [{ id: 'a', slug: 'led', k: 'D1', x: 0, y: 0 }, { id: 'b', slug: 'res', k: 'R1', x: 5, y: 5 }] };
        const a = { version: 'v2', parts: [{ id: 'a', slug: 'led', k: 'D1', x: 2, y: 0 }, { id: 'c', slug: 'cap', k: 'C1', x: 9, y: 9 }] };
        const d = diffCircuits(b, a);
        return '+ ' + (d.addedParts.join(',') || '–') + ' · − ' + (d.removedParts.join(',') || '–') + ' · moved ' + (d.movedParts.join(',') || '–') + ' · ' + formatRevisionChangelog(b, a).split('\n')[0];
      }
    },
    {
      id: 'wheatstone', label: 'Wheatstone bridge', hint: 'solveWheatstoneBridge',
      run: () => { const w = solveWheatstoneBridge(5, 1000, 1000, 1000, 1000); return (w.balanced ? 'balanced' : w.vBridge + ' V') + ' · Rx for balance ' + w.rxForBalanceOhm + ' Ω'; }
    },
    {
      id: 'solenoid', label: 'Solenoid inductance', hint: 'solenoidInductanceUh',
      run: () => '100 turns · r5mm · L20mm → ' + solenoidInductanceUh(100, 5, 20) + ' µH'
    },
    {
      id: 'srs', label: 'Spaced repetition', hint: 'SpacedRepetitionDeck',
      run: () => { const d = new SpacedRepetitionDeck(); d.register('R-4band'); d.review('R-4band', 5); const c = d.review('R-4band', 4); return 'interval ' + c.intervalDays + ' d · ease ' + c.ease + ' · reps ' + c.reps; }
    },
    {
      id: 'nyquist', label: 'Nyquist aliasing', hint: 'checkNyquistAliasing',
      run: () => { const n = checkNyquistAliasing(1200, 1000); return (n.aliased ? 'aliased' : 'clean') + ' · Nyquist ' + n.nyquistHz + ' Hz · alias ' + n.aliasHz + ' Hz'; }
    },
    {
      id: 'truthtable', label: 'Truth table XOR', hint: 'buildTruthTable',
      run: () => buildTruthTable(2, (b) => (((b[0] ?? 0) ^ (b[1] ?? 0)) as 0 | 1)).map((r) => r.inputs.join('') + '→' + r.output).join(' ')
    },
    {
      id: 'imu', label: 'Complementary IMU', hint: 'ComplementaryImuFilter',
      run: () => { const f = new ComplementaryImuFilter(); f.update(10, 0, 0.1); const a = f.update(12, 5, 0.1); return 'fused angle ' + a.toFixed(2) + '°'; }
    },
    {
      id: 'microstep', label: 'Stepper microstep', hint: 'stepperMicrostepCurrents',
      run: () => { const m = stepperMicrostepCurrents(4); return 'step 4: A ' + m.coilA + ' · B ' + m.coilB; }
    },
    {
      id: 'zener', label: 'Zener regulator', hint: 'solveZenerRegulator',
      run: () => { const z = solveZenerRegulator(12, 470, 5.1, 1000); return z.regulating ? z.vOutV + ' V · Iz ' + z.iZenerMa + ' mA · IL ' + z.iLoadMa + ' mA' : 'not regulating (' + z.vOutV + ' V)'; }
    },
    {
      id: 'hydraulic', label: 'Ohm hydraulic analogy', hint: 'ohmsLawHydraulicAnalogy',
      run: () => { const h = ohmsLawHydraulicAnalogy(9, 100); return 'I ' + h.currentA + ' A ≈ ' + h.pressurePsi + ' psi · ' + h.flowLpm + ' L/min'; }
    },
    {
      id: 'kvl', label: 'Kirchhoff voltage loop', hint: 'verifyKirchhoffVoltageLoop',
      run: () => { const k = verifyKirchhoffVoltageLoop([9, -4.5, -4.49, -0.01]); return (k.balanced ? 'balanced' : 'off') + ' · Σ ' + k.sumV + ' V'; }
    },
    {
      id: 'rctan', label: 'RC tangent', hint: 'rcTransientWithTangent',
      run: () => { const r = rcTransientWithTangent(5, 1000, 1e-6, 0.0005); return r.voltageV.toFixed(2) + ' V @ τ/2 · slope ' + r.slopeVPerSec.toFixed(0) + ' V/s'; }
    },
    {
      id: 'phasis', label: 'RLC phasor', hint: 'acImpedancePhasor',
      run: () => { const z = acImpedancePhasor(100, 0.01, 1e-7, 1000); return '|Z| ' + z.zMagOhm + ' Ω · ∠' + z.phaseDeg + '° · X ' + z.reactanceOhm + ' Ω'; }
    },
    {
      id: 'bandsfrom', label: 'Ohms → bands', hint: 'resistorBandsFromOhms',
      run: () => '4k7: ' + resistorBandsFromOhms(4700).join('-')
    },
    {
      id: 'decoup', label: 'Decoupling caps', hint: 'recommendDecouplingCaps',
      run: () => recommendDecouplingCaps(4, true).join(' · ')
    },
    {
      id: 'kmap', label: 'Karnaugh simplify', hint: 'simplifyKarnaugh2Var',
      run: () => 'm=1011 → ' + simplifyKarnaugh2Var(1, 0, 1, 1)
    },
    {
      id: 'fsm', label: 'FSM → Arduino', hint: 'compileFsmToArduino',
      run: () => { const c = compileFsmToArduino(['IDLE', 'RUN'], [{ from: 'IDLE', event: 'start', to: 'RUN' }, { from: 'RUN', event: 'stop', to: 'IDLE' }]); return c.split('\n')[0] + ' · ' + c.split('\n').length + ' lines generated'; }
    },
    {
      id: 'swdebounce', label: 'Software debounce', hint: 'softwareDebounceCheck',
      run: () => { const a = softwareDebounceCheck(true, false, 0, 30); const b = softwareDebounceCheck(true, a.stableState, 30, 40); return 't=30 → ' + a.stableState + ' (' + a.changed + ') · t=40 → ' + b.stableState + ' (' + b.changed + ')'; }
    },
    {
      id: 'cert', label: 'Learn certificate', hint: 'buildLearnCertificateSvg',
      run: () => { const svg = buildLearnCertificateSvg('Ada Maker', 'Electronics Basics'); return svg.slice(0, 46) + '… (' + svg.length + ' chars)'; }
    },
    {
      id: 'wirebez', label: 'Curved jumper path', hint: 'curvedWireBezierPath · curvedWireSagPath',
      run: () => curvedWireBezierPath({ x: 0, y: 0 }, { x: 60, y: 20 }) + '  |  sag: ' + curvedWireSagPath({ x: 0, y: 0 }, { x: 60, y: 20 }).slice(0, 34) + '…'
    },
    {
      id: 'wiresnap', label: 'Breadboard snap', hint: 'snapToBreadboardGrid',
      run: () => { const p = snapToBreadboardGrid({ x: 23, y: 47 }); return '(' + p.x + ', ' + p.y + ') on 10px pitch'; }
    },
    {
      id: 'stripewire', label: 'Striped wire SVG', hint: 'stripedWireSvg',
      run: () => { const s = stripedWireSvg('M 0 0 L 40 0', '#dc2626', '#f8fafc'); return s.length + ' chars · ' + s.slice(0, 42) + '…'; }
    },
    {
      id: 'wireclass', label: 'Wire class widths', hint: 'WIRE_THICKNESS_BY_CLASS · wireThicknessForClass',
      run: () => (['signal', 'power', 'ground', 'bus', 'hv'] as const).map((c) => c + ' ' + wireThicknessForClass(c)).join(' · ')
    },
    {
      id: 'bblayout', label: 'Breadboard layout', hint: 'generateBreadboardLayout',
      run: () => { const g = generateBreadboardLayout(30, 5); return g.rows + '×' + (g.colsPerSide * 2) + ' holes · ' + g.totalWidthMm + '×' + g.totalHeightMm + ' mm'; }
    },
    {
      id: 'trench', label: 'Trench straddle', hint: 'detectTrenchStraddle',
      run: () => { const r = detectTrenchStraddle(['left', 'left', 'right', 'right'], 100, []); return (r.straddles ? 'straddles' : 'misses') + ' · L' + r.leftCount + ' R' + r.rightCount; }
    },
    {
      id: 'ruler', label: 'Ruler distance', hint: 'measureDistanceMmAndMils',
      run: () => { const d = measureDistanceMmAndMils({ x: 0, y: 0 }, { x: 100, y: 0 }); return d.px + ' px = ' + d.mm + ' mm = ' + d.mils + ' mil'; }
    },
    {
      id: 'align', label: 'Align & distribute', hint: 'alignPoints · distributePoints',
      run: () => { const a = alignPoints([{ x: 0, y: 5 }, { x: 30, y: 12 }, { x: 60, y: 2 }], 'top'); const d = distributePoints([{ x: 0, y: 0 }, { x: 13, y: 0 }, { x: 60, y: 0 }], 'x'); return 'aligned y: ' + a.map((p) => p.y).join(',') + ' · distributed x: ' + d.map((p) => p.x).join(','); }
    },
    {
      id: 'wattage', label: 'Resistor body scale', hint: 'RESISTOR_WATTAGE_SCALE',
      run: () => (Object.keys(RESISTOR_WATTAGE_SCALE) as Array<keyof typeof RESISTOR_WATTAGE_SCALE>).map((k) => k + ' ' + RESISTOR_WATTAGE_SCALE[k].bodyLengthMm + 'mm').join(' · ')
    },
    {
      id: 'refprefix', label: 'Reference prefix', hint: 'refPrefixForSlug',
      run: () => ['resistor', 'led', 'capacitor', 'mosfet', 'arduino-uno'].map((s) => s + '→' + refPrefixForSlug(s)).join(' · ')
    },
    {
      id: 'annotate', label: 'Auto annotate', hint: 'autoAnnotateInstances · annotateWithScheme',
      run: () => {
        const insts: CircuitInstance[] = [{ id: 'a', slug: 'resistor', k: 'R?', x: 0, y: 10, params: {} }, { id: 'b', slug: 'resistor', k: 'R?', x: 0, y: 0, params: {} }, { id: 'c', slug: 'led', k: 'LED?', x: 5, y: 5, params: {} }];
        return 'auto: ' + autoAnnotateInstances(insts).map((i) => i.k).join(',') + ' · start@10: ' + annotateWithScheme(insts, { startIndex: 10 }).map((i) => i.k).join(',');
      }
    },
    {
      id: 'compsearch', label: 'Component search', hint: 'searchComponents · replaceComponentParamValue',
      run: () => {
        const insts: CircuitInstance[] = [{ id: 'a', slug: 'resistor', k: 'R1', x: 0, y: 0, params: { value: '220' } }, { id: 'b', slug: 'led', k: 'D1', x: 1, y: 1, params: { value: 'red' } }];
        const rep = replaceComponentParamValue(insts, 'value', '220', '470');
        return 'hits "220": ' + searchComponents(insts, '220').map((i) => i.k).join(',') + ' · replaced ' + rep.count;
      }
    },
    {
      id: 'waivers', label: 'ERC waivers', hint: 'ErcWaiverList',
      run: () => { const w = new ErcWaiverList(); w.add('unconnected pin', 'mechanical only'); return 'waived unconnected: ' + w.isWaived('Unconnected pin U1.4') + ' · other: ' + w.isWaived('Output conflict on VCC'); }
    },
    {
      id: 'titleblock', label: 'Title block SVG', hint: 'renderTitleBlockSvg',
      run: () => { const s = renderTitleBlockSvg({ title: 'Blink LED', revision: '1.2', sheet: '2 / 3' }, 0, 0); return s.length + ' chars · ' + (s.includes('Blink LED') ? 'title embedded' : '?'); }
    },
    {
      id: 'variants', label: 'Design variants', hint: 'VariantManager',
      run: () => { const v = new VariantManager(); v.setDnp('lite', 'led1', true); v.setDnp('lite', 'led2', false); return v.listVariants().join(',') + ' · populated: ' + v.populatedIds('lite', ['led1', 'led2', 'mcu']).join(','); }
    },
    {
      id: 'pinclass', label: 'Pin direction', hint: 'classifyPinDirection',
      run: () => ['VCC', 'TX', 'RX', 'SDA', 'A0', 'OUT', 'NC'].map((p) => p + ':' + classifyPinDirection(p)).join(' · ')
    },
    {
      id: 'ercchecks', label: 'ERC checks', hint: 'checkOutputConflicts · checkVoltageDomainMismatch · checkUndrivenPowerInputs · checkUnconnectedPins',
      run: () => {
        const pins = [
          { instanceId: 'U1', pin: 'OUT', net: 'N1', direction: 'out' as const, voltageV: 5 },
          { instanceId: 'U2', pin: 'OUT', net: 'N1', direction: 'out' as const, voltageV: 5 },
          { instanceId: 'S1', pin: 'IN', net: 'N1', direction: 'in' as const, voltageV: 3.3 },
          { instanceId: 'P1', pin: 'VCC', net: 'VCC', direction: 'pwr_in' as const },
          { instanceId: 'X1', pin: 'IO', net: '', direction: 'bi' as const }
        ];
        return checkOutputConflicts(pins).length + ' out-conflict · ' + checkVoltageDomainMismatch(pins).length + ' voltage · ' + checkUndrivenPowerInputs(pins).length + ' undriven-pwr · ' + checkUnconnectedPins(pins).length + ' unconnected';
      }
    },
    {
      id: 'powersym', label: 'Power symbols', hint: 'GLOBAL_VCC_SYMBOL · POWER_RAIL_SYMBOLS · GROUND_SYMBOLS',
      run: () => GLOBAL_VCC_SYMBOL.label + ' ' + GLOBAL_VCC_SYMBOL.voltageV + 'V · rails ' + POWER_RAIL_SYMBOLS.map((s) => s.label).join(',') + ' · grounds ' + GROUND_SYMBOLS.map((s) => s.label).join(',')
    },
    {
      id: 'offpage', label: 'Off-page ref', hint: 'formatOffPageRef',
      run: () => formatOffPageRef('SDA', 'Sensor Sheet', 3)
    },
    {
      id: 'demorgan', label: 'De Morgan gates', hint: 'DE_MORGAN_GATE_EQUIV',
      run: () => Object.entries(DE_MORGAN_GATE_EQUIV).map(([k, v]) => k + '=' + v).join(' · ')
    },
    {
      id: 'notebox', label: 'Note box SVG', hint: 'renderNoteBoxSvg',
      run: () => renderNoteBoxSvg('Pull-up 10k required', 20, 30)
    },
    {
      id: 'testpoint', label: 'Test point', hint: 'createTestPoint',
      run: () => { const tp = createTestPoint('TP1', ' SDA '); return tp.id + ' on ' + tp.net + ' · label ' + tp.label; }
    },
    {
      id: 'mounting', label: 'Mounting hole', hint: 'createMountingHole',
      run: () => { const h = createMountingHole('M3', 10, 20); return h.size + ': drill ' + h.drillMm + ' mm · pad ' + h.padMm + ' mm @(' + h.xMm + ',' + h.yMm + ')'; }
    },
    {
      id: 'junctions', label: 'Manual junctions', hint: 'ManualJunctionRegistry',
      run: () => { const j = new ManualJunctionRegistry(); j.add(10, 20); j.add(30, 40); j.remove(10, 20); return 'has(30,40): ' + j.has(30, 40) + ' · dots: ' + JSON.stringify(j.list()); }
    },
    {
      id: 'buswidth', label: 'Bus width match', hint: 'checkBusWidthMatch',
      run: () => { const a = checkBusWidthMatch('D[0..7]', 'D[0..7]'); const b = checkBusWidthMatch('D[0..7]', 'D[0..3]'); return '8 vs 8: ' + a.ok + ' · 8 vs 4: ' + b.ok + ' (' + b.widthA + '/' + b.widthB + ')'; }
    },
    {
      id: 'mirror', label: 'Mirror point', hint: 'mirrorPoint',
      run: () => { const p = mirrorPoint({ x: 3, y: 5 }, 'h', 10); return '(3,5) mirrored around x=10 → (' + p.x + ', ' + p.y + ')'; }
    },
    {
      id: 'disconnect', label: 'Disconnect wires', hint: 'disconnectAllWires',
      run: () => { const r = disconnectAllWires([{ from: 'U1.A', to: 'R1.1' }, { from: 'U1.B', to: 'R2.1' }, { from: 'R2.1', to: 'D1.A' }], 'U1'); return r.remaining.length + ' left · ' + r.removedCount + ' removed'; }
    },
    {
      id: 'swapvariant', label: 'Swap variant', hint: 'swapComponentVariant',
      run: () => swapComponentVariant([{ id: 'a', slug: 'res-220', params: { value: 220 } }, { id: 'b', slug: 'led-red' }], 'a', 'res-470', { value: 470 }).map((i) => i.id + ':' + i.slug).join(' · ')
    },
    {
      id: 'swapgate', label: 'Swap IC gates', hint: 'swapIcGatePins',
      run: () => { const m = swapIcGatePins({ '1': 'A', '2': 'B', '3': 'C', '7': 'D' }, ['1', '2'], ['3', '7']); return Object.entries(m).map(([k, v]) => k + '=' + v).join(' '); }
    },
    {
      id: 'btnstate', label: 'Button state', hint: 'ButtonControlState',
      run: () => { const m = new ButtonControlState('momentary'); const l = new ButtonControlState('latching'); m.press(); m.release(); const l1 = l.press(); const l2 = l.press(); return 'momentary after release ' + m.closed + ' · latching toggles ' + l1 + '/' + l2; }
    },
    {
      id: 'rotary', label: 'Rotary switch', hint: 'RotarySwitchState',
      run: () => { const r = new RotarySwitchState(4); r.select(2); const a = r.position; r.select(9); return 'select 2 → ' + a + ' · clamp 9 → ' + r.position; }
    },
    {
      id: 'dip', label: 'DIP bank', hint: 'DipSwitchBank',
      run: () => { const d = new DipSwitchBank(4); d.toggle(0); d.toggle(2); return 'mask 0b' + d.readMask().toString(2).padStart(4, '0'); }
    },
    {
      id: 'pot', label: 'Potentiometer', hint: 'PotentiometerKnob',
      run: () => { const p = new PotentiometerKnob(10000); p.setNorm(0.25); return '25% → ' + p.getAngleDeg() + '° · wiper ' + p.getWiperOhms() + ' Ω'; }
    },
    {
      id: 'joy', label: 'Joystick', hint: 'JoystickAxisState',
      run: () => { const j = new JoystickAxisState(); j.set(1.4, -0.5); const a = j.x + ',' + j.y; j.center(); return 'clamped ' + a + ' · centered ' + j.x + ',' + j.y; }
    },
    {
      id: 'tracelock', label: 'Trace locks', hint: 'TraceLockRegistry',
      run: () => { const t = new TraceLockRegistry(); t.lock('t1'); t.lock('t2'); t.unlock('t1'); return 'locked: ' + t.list().join(',') + ' · t2 locked ' + t.isLocked('t2'); }
    },
    {
      id: 'stickies', label: 'Sticky notes', hint: 'StickyNoteStore',
      run: () => { const s = new StickyNoteStore(); s.add(10, 20, 'Check polarity'); const b = s.add(40, 50, 'TODO: add cap', '#bfdbfe'); s.remove('note_1'); return s.list().length + ' note · ' + b.id + ' “' + b.text + '”'; }
    },
    {
      id: 'wirelabel', label: 'Wire label tag', hint: 'formatWireLabelTag',
      run: () => formatWireLabelTag(' gnd ', 24)
    },
    {
      id: 'keypad', label: 'Keypad 4×4', hint: 'KeypadMatrix4x4',
      run: () => { const k = new KeypadMatrix4x4(); const key = k.press(2, 3); k.release(); return 'press(2,3) = ' + key + ' · after release ' + k.pressed; }
    },
    {
      id: 'spicestore', label: 'SPICE subcircuits', hint: 'SpiceSubcircuitStore',
      run: () => { const s = new SpiceSubcircuitStore(); s.set('ne555', '.subckt NE555 1 2 3 4 8\n.ends'); return 'ne555 → ' + (s.get('ne555') || '').split('\n')[0] + ' · missing ' + s.get('nope'); }
    },
    {
      id: 'pinsfromtext', label: 'Pins from datasheet text', hint: 'extractPinsFromText',
      run: () => extractPinsFromText('1 VCC\n2 GND\n7 OUT\n  not a pin row').map((p) => p.num + ':' + p.name).join(' · ')
    },
    {
      id: 'libindex', label: 'Library example index', hint: 'LIBRARY_EXAMPLE_INDEX',
      run: () => Object.keys(LIBRARY_EXAMPLE_INDEX).length + ' libs · Servo: ' + (LIBRARY_EXAMPLE_INDEX.Servo ?? []).join(', ')
    },
    {
      id: 'migration', label: 'Migration hint', hint: 'getLibraryMigrationHint',
      run: () => getLibraryMigrationHint('ArduinoJson@5') || 'no hint'
    },
    {
      id: 'scaffold', label: 'Scaffold library', hint: 'scaffoldLibraryFiles',
      run: () => Object.keys(scaffoldLibraryFiles('MySensor')).join(' · ')
    },
    {
      id: 'libdocs', label: 'Library README', hint: 'generateLibraryMarkdownDocs',
      run: () => generateLibraryMarkdownDocs({ name: 'MySensor', version: '1.0.0', description: 'Reads a sensor.', methods: ['begin()', 'read()'] }).split('\n')[0] ?? ''
    },
    {
      id: 'libsearch', label: 'Search library docs', hint: 'searchLibraryDocs',
      run: () => searchLibraryDocs([{ name: 'Servo', summary: 'PWM motor control' }, { name: 'Wire', summary: 'I2C bus' }], 'pwm').map((d) => d.name).join(',')
    },
    {
      id: 'netlabels', label: 'Net labels', hint: 'NetLabelRegistry',
      run: () => { const r = new NetLabelRegistry(); r.attach('VCC', 'U1.8'); r.attach('VCC', 'R1.1'); r.attach('GND', 'U1.4'); return 'VCC → ' + r.pinsFor('VCC').join(',') + ' · nets ' + Object.keys(r.allNets()).join(','); }
    },
    {
      id: 'hierport', label: 'Hierarchical port', hint: 'createHierarchicalPort',
      run: () => { const p = createHierarchicalPort(' SDA ', 'bidirectional', 'sensor-sheet'); return p.name + ' · ' + p.direction + ' · ' + p.sheet; }
    },
    {
      id: 'busexpand', label: 'Expand bus', hint: 'expandBusNotation',
      run: () => expandBusNotation('D[0..3]').join(', ')
    },
    {
      id: 'ncflags', label: 'No-connect flags', hint: 'NoConnectRegistry',
      run: () => { const r = new NoConnectRegistry(); r.mark('U1', 'NC'); const a = r.isFlagged('U1', 'NC'); r.unmark('U1', 'NC'); return 'flagged ' + a + ' · after unmark ' + r.isFlagged('U1', 'NC'); }
    },
    {
      id: 'pwrflags', label: 'PWR_FLAG nets', hint: 'PowerFlagRegistry',
      run: () => { const r = new PowerFlagRegistry(); r.add('VCC'); r.add('GND'); return r.list().join(',') + ' · VCC flagged ' + r.has('VCC'); }
    },
    {
      id: 'diffpairs', label: 'Differential pairs', hint: 'pairDifferentialNets',
      run: () => pairDifferentialNets(['USB_P', 'USB_N', 'RX_P', 'TX_N']).map((p) => p.pos + '/' + p.neg).join(' · ') || 'no pairs'
    },
    {
      id: 'nettie', label: 'Net tie', hint: 'createNetTie',
      run: () => { const n = createNetTie('NT1', 'AGND', 'DGND', 'solder-jumper'); return n.id + ': ' + n.netA + ' ↔ ' + n.netB + ' (' + n.kind + ', ' + n.widthMm + ' mm)'; }
    },
    {
      id: 'gridsnap', label: 'Schematic grid snap', hint: 'snapSchematicGrid',
      run: () => { const p = snapSchematicGrid(37, 88); return '(37, 88) → (' + p.x + ', ' + p.y + ') @100 mil'; }
    },
    {
      id: 'kicadnet', label: 'KiCad netlist', hint: 'exportKicadNetlistSExpr',
      run: () => { const s = exportKicadNetlistSExpr('demo', [{ ref: 'R1', value: '220' }], { VCC: [{ ref: 'R1', pin: '1' }] }); return s.split('\n')[0] + ' · ' + s.split('\n').length + ' lines'; }
    },
    {
      id: 'silkTag', label: 'Silkscreen tag', hint: 'buildSilkscreenTagSvg',
      run: () => { const s = buildSilkscreenTagSvg('SR-42'); return s.length + ' chars · ' + (s.match(/<rect/g) || []).length + ' cells'; }
    },
    {
      id: 'odb', label: 'ODB++ manifest', hint: 'buildOdbManifest',
      run: () => buildOdbManifest('blink', ['top', 'bottom']).split('\n').join(' | ')
    },
    {
      id: 'gerberinspect', label: 'Gerber inspector', hint: 'inspectGerberLayer',
      run: () => { const g = '%ADD10C,0.2*%\nD10*\nX0Y0D02*\nX100Y100D01*\nX50Y50D03*'; const r = inspectGerberLayer(g); return r.lines + ' lines · ' + r.apertures + ' ap · ' + r.draws + ' draw · ' + r.flashes + ' flash'; }
    },
    {
      id: 'eagleparse', label: 'Eagle part list', hint: 'parseEaglePartList',
      run: () => parseEaglePartList('<part name="R1" library="rcl" deviceset="R-EU_0603"/>').map((p) => p.name + ':' + p.deviceset).join(' · ') || 'no parts'
    },
    {
      id: 'fritzingparse', label: 'Fritzing instances', hint: 'parseFritzingInstances',
      run: () => parseFritzingInstances('<instance moduleIdRef="ResistorModuleID" modelIndex="500"/>').map((p) => p.moduleIdRef + '#' + p.modelIndex).join(' · ') || 'no instances'
    },
    {
      id: 'easyeda', label: 'EasyEDA summary', hint: 'parseEasyEdaSummary',
      run: () => { const s = parseEasyEdaSummary('{"head":{"docTitle":"LED"},"shape":[{},{}]}'); return s ? s.title + ' · ' + s.shapeCount + ' shapes' : 'invalid'; }
    },
    {
      id: 'exportbg', label: 'Export background', hint: 'getExportBackgroundFill',
      run: () => 'transparent → ' + getExportBackgroundFill(true) + ' · solid → ' + getExportBackgroundFill(false)
    },
    {
      id: 'gerberdiff', label: 'Gerber diff', hint: 'diffGerberLayers',
      run: () => { const a = 'D01*\n'; const b = '%ADD10C,0.2*%\nD01*\nD03*'; const d = diffGerberLayers(a, b); return 'lines +' + d.lineDelta + ' · apertures +' + d.apertureDelta + ' · draws +' + d.drawDelta + ' · flashes +' + d.flashDelta; }
    },
    {
      id: 'bundlehtml', label: 'Standalone bundle', hint: 'bundleCircuitAndSketchHtml',
      run: () => { const h = bundleCircuitAndSketchHtml('Blink', '{"a":1}', 'void setup(){}'); return h.length + ' chars · ' + (h.includes('<title>Blink</title>') ? 'titled' : '?'); }
    },
    {
      id: 'sharefile', label: 'Share file types', hint: 'isSupportedShareFile',
      run: () => 'kicad_sch ' + isSupportedShareFile('board.kicad_sch') + ' · png ' + isSupportedShareFile('photo.png')
    },
    {
      id: 'hostchecklist', label: 'Hosting checklist', hint: 'HOSTING_DOMAIN_CHECKLIST',
      run: () => HOSTING_DOMAIN_CHECKLIST.length + ' items · first: ' + (HOSTING_DOMAIN_CHECKLIST[0] ?? '').slice(0, 44) + '…'
    },
    {
      id: 'myparts', label: 'My parts library', hint: 'MyPartsLibrary',
      run: () => { const lib = new MyPartsLibrary(); lib.save({ id: 'p1', name: 'My Pot', category: 'Passive', pins: ['1', '2', '3'] }); const got = lib.get('p1'); lib.remove('p1'); return got?.name + ' · after remove ' + lib.list().length + ' parts'; }
    },
    {
      id: 'favshelf', label: 'Favorite parts', hint: 'FavoritePartsShelf',
      run: () => { const f = new FavoritePartsShelf(); const on = f.toggle('arduino-uno'); f.toggle('ne555'); const off = f.toggle('arduino-uno'); return 'toggle on ' + on + ' · toggle off ' + off + ' · shelf ' + f.list().join(','); }
    },
    {
      id: 'recentparts', label: 'Recent parts', hint: 'RecentPartsHistory',
      run: () => { const r = new RecentPartsHistory(4); ['led', 'resistor', 'servo'].forEach((s) => r.record(s)); r.record('led'); return r.list().join(' → '); }
    },
    {
      id: 'forkpart', label: 'Fork catalog part', hint: 'forkCatalogPart',
      run: () => { const p = forkCatalogPart({ id: 'src', name: 'Generic LED', category: 'Actuators & Displays', pins: ['A', 'K'] }, 'led-red-5mm', 'Red LED 5mm'); return p.id + ' “' + p.name + '” · forked from ' + p.forkedFrom; }
    },
    {
      id: 'lifecycle', label: 'Lifecycle badges', hint: 'PART_LIFECYCLE_BADGES',
      run: () => Object.entries(PART_LIFECYCLE_BADGES).map(([k, v]) => k + '=' + v.label + ' ' + v.color).join(' · ')
    },
    {
      id: 'inventorycsv', label: 'Inventory CSV', hint: 'parseInventoryCsv',
      run: () => parseInventoryCsv('slug,qty\nresistor,10\nled,5\nbroken').map((r) => r.slug + '×' + r.qty).join(' · ')
    },
    {
      id: 'invtracker', label: 'Inventory tracker', hint: 'InventoryQuantityTracker · filterPartsOwned',
      run: () => { const t = new InventoryQuantityTracker(); t.set('resistor', 10); t.set('led', 0); const owned = filterPartsOwned([{ slug: 'resistor' }, { slug: 'led' }, { slug: 'servo' }], t); return 'resistor ' + t.get('resistor') + ' · led owned ' + t.isOwned('led') + ' · owned parts ' + owned.map((p) => p.slug).join(','); }
    },
    {
      id: 'comparetable', label: 'Compare parts table', hint: 'comparePartsTable',
      run: () => comparePartsTable([{ name: 'A', pins: 2 }, { name: 'B', pins: 3 }], ['name', 'pins']).map((r) => r.field + ':' + r.values.join('/')).join(' · ')
    },
    {
      id: 'pincompat', label: 'Pinout compatibility', hint: 'checkPinoutCompatibility',
      run: () => { const r = checkPinoutCompatibility(['D1', 'D2', 'A0'], ['D2', 'A0', 'GND']); return 'match ' + (r.matchRatio * 100).toFixed(0) + '% · shared ' + r.matched.join(',') + ' · onlyA ' + r.onlyA.join(','); }
    },
    {
      id: 'connpin', label: 'Connector pin', hint: 'createConnectorPin',
      run: () => { const p = createConnectorPin('J1-1', 'female', 'SMD'); return p.id + ' · ' + p.gender + ' · ' + p.mount; }
    },
    {
      id: 'internalbus', label: 'Internal bus', hint: 'InternalBusMap',
      run: () => { const b = new InternalBusMap(); b.connect('I2C', ['SDA', 'SCL']); b.connect('I2C', ['SCL', 'SDA2']); return 'I2C → ' + b.pinsInBus('I2C').join(','); }
    },
    {
      id: 'dsmeta', label: 'Datasheet meta', hint: 'createDatasheetMeta',
      run: () => { const d = createDatasheetMeta({ url: ' https://x ', localFile: ' local.pdf ' }); return d.url + ' · ' + d.localFile + ' · ' + d.revision; }
    },
    {
      id: 'switchfp', label: 'Switch/relay footprints', hint: 'SWITCH_RELAY_FOOTPRINTS',
      run: () => Object.entries(SWITCH_RELAY_FOOTPRINTS).map(([k, v]) => k + ' ' + v.bodyW + '×' + v.bodyH + 'mm').join(' · ')
    },
    {
      id: 'fzpmeta', label: 'FZP metadata', hint: 'parseFzpMetadata',
      run: () => { const m = parseFzpMetadata('<module moduleId="123"><title>My Part</title><description>Does things</description></module>'); return m.moduleId + ' · ' + m.title + ' · ' + m.description; }
    },
    {
      id: 'partverlog', label: 'Part version log', hint: 'PartVersionLog',
      run: () => { const l = new PartVersionLog(); l.record('1.0', 'initial'); l.record('1.1', 'fixed pads'); const last = l.latest(); return l.list().length + ' versions · latest ' + (last ? last.version + ' “' + last.note + '”' : '–'); }
    },
    {
      id: 'qfnwizard', label: 'QFN pad wizard', hint: 'qfnPadWizard',
      run: () => { const pads = qfnPadWizard(5, 8); const p0 = pads[0]; return pads.length + ' pads · pad0 (' + (p0?.xMm ?? 0) + ', ' + (p0?.yMm ?? 0) + ')'; }
    },
    {
      id: 'model3d', label: '3D model link', hint: 'create3dModelLink',
      run: () => { const m = create3dModelLink('/models/led.gltf'); return m.format + ' · ' + m.path + ' · offset ' + m.offsetMm.join(','); }
    },
    {
      id: 'fpsize', label: 'Footprint size compare', hint: 'compareFootprintSizes',
      run: () => { const r = compareFootprintSizes({ wMm: 6, hMm: 6 }, { wMm: 3, hMm: 2 }); return r.areaA + ' vs ' + r.areaB + ' mm² · ratio ' + r.ratio; }
    },
    {
      id: 'brokends', label: 'Broken datasheet issue', hint: 'buildBrokenDatasheetIssueUrl',
      run: () => { const u = buildBrokenDatasheetIssueUrl('bnbcast/Schemarick', 'ne555', 'https://bad'); return u.length + ' chars · ' + (u.includes('ne555') ? 'slug in title' : '?'); }
    },
    {
      id: 'vendormeta', label: 'Vendor metadata', hint: 'createPartVendorMeta',
      run: () => { const v = createPartVendorMeta({ mpn: ' ABC-1 ', manufacturer: ' Acme ', tags: [' LED ', 'led', ''] }); return v.manufacturer + ' · ' + v.mpn + ' · tags ' + v.tags.join(','); }
    },
    {
      id: 'ic8variants', label: 'IC8 package variants', hint: 'IC8_PACKAGE_VARIANTS',
      run: () => IC8_PACKAGE_VARIANTS.join(' · ')
    },
    {
      id: 'bintree', label: 'Part bins', hint: 'PartBinTree',
      run: () => { const b = new PartBinTree(); b.addToBin('Sensors', 'bme280'); b.addToBin('Sensors', 'mpu6050'); b.move('bme280', 'Sensors', 'Boards'); return 'Sensors: ' + b.listBin('Sensors').join(',') + ' · Boards: ' + b.listBin('Boards').join(','); }
    },
    {
      id: 'ipcwizard', label: 'IPC-7351 pad wizard', hint: 'ipc7351SmdPadWizard',
      run: () => { const p = ipc7351SmdPadWizard(1.6, 0.8); return 'pad ' + p.padW + '×' + p.padH + ' mm · pitch ' + p.pitchMm + ' mm'; }
    },
    {
      id: 'ratings', label: 'Operating ratings', hint: 'checkOperatingRatings · estimateJunctionTempC',
      run: () => { const r = checkOperatingRatings({ maxV: 5.5, maxI: 0.04, maxW: 0.25, minTempC: -40, maxTempC: 85 }, { v: 5, i: 0.05, w: 0.1, tempC: 25 }); return (r.ok ? 'ok' : r.violations.length + ' violation(s): ' + r.violations[0]) + ' · Tj ' + estimateJunctionTempC(25, 0.5, 120) + ' °C'; }
    },
    {
      id: 'dropin', label: 'Drop-in alternatives', hint: 'findDropInAlternatives',
      run: () => findDropInAlternatives({ slug: 'ne555', cat: 'Microcontrollers', pinCount: 8 }, [{ slug: 'lm358', cat: 'Microcontrollers', pinCount: 8 }, { slug: 'ne555', cat: 'Microcontrollers', pinCount: 8 }, { slug: '7805', cat: 'Power & Modules', pinCount: 3 }]).map((p) => p.slug).join(',') || 'none'
    },
    {
      id: 'paramfilter', label: 'Parametric filter', hint: 'filterCatalogParametric',
      run: () => filterCatalogParametric([{ name: 'Resistor 220', value: 220 }, { name: 'Resistor 10k', value: 10000 }, { name: 'LED', value: 2 }], { pattern: 'resistor', minVal: 200, maxVal: 2000 }).map((p) => p.name).join(',')
    },
    {
      id: 'sortcatalog', label: 'Sort catalog', hint: 'sortCatalogBy',
      run: () => sortCatalogBy([{ name: 'a', popularity: 5 }, { name: 'b', popularity: 9 }], 'popularity').map((p) => p.name).join('>')
    },
    {
      id: 'quickadd', label: 'Quick-add match', hint: 'matchesQuickAddQuery',
      run: () => 'query "timer ne": ' + matchesQuickAddQuery({ slug: 'ne555-timer', name: 'NE555 Timer IC' }, 'timer ne') + ' · "servo": ' + matchesQuickAddQuery({ slug: 'sg90-servo', name: 'SG90 Servo' }, 'servo')
    },
    {
      id: 'pinnedlibs', label: 'Pinned library versions', hint: 'PinnedLibraryStore',
      run: () => { const p = new PinnedLibraryStore(); p.install('Servo', '1.2.1'); p.install('Wire', '1.0.0'); p.uninstall('Wire'); return p.list().map((x) => x.name + '@' + x.version).join(',') + ' · Servo ' + p.versionOf('Servo'); }
    },
    {
      id: 'libdeps', label: 'Library dependency order', hint: 'parseLibraryManifest · resolveLibraryDependencies',
      run: () => { const deps = parseLibraryManifest('lib_deps =\n  adafruit/Adafruit_GFX@1.11.9\n  bblanchon/ArduinoJson@7.0.4'); const order = resolveLibraryDependencies(deps.map((d) => d.name), { 'bblanchon/ArduinoJson': ['bblanchon/ArduinoStreamUtils'] }); return deps.length + ' direct · install: ' + order.join(' → '); }
    },
    {
      id: 'liccheck', label: 'License compliance', hint: 'checkLicenseCompliance',
      run: () => { const r = checkLicenseCompliance([{ name: 'Servo', license: 'MIT' }, { name: 'MysteryLib', license: 'GPL-3.0' }]); return r.ok ? 'ok' : 'flagged: ' + r.flagged.map((f) => f.name + ' (' + f.license + ')').join(', '); }
    },
    {
      id: 'deprecatedapi', label: 'Deprecated APIs', hint: 'flagDeprecatedApis',
      run: () => { const r = flagDeprecatedApis('sprintf(buf, "%d", x); Serial.flush();'); return r.map((x) => x.token + ' → ' + x.replacement).join(' · '); }
    },
    {
      id: 'libfootprint', label: 'Library footprint', hint: 'compareLibraryFootprint',
      run: () => { const r = compareLibraryFootprint({ name: 'Adafruit_GFX', flashBytes: 9000, sramBytes: 120 }, { name: 'U8g2', flashBytes: 12000, sramBytes: 200 }); return 'flash Δ ' + r.flashDelta + ' B · sram Δ ' + r.sramDelta + ' B · lighter ' + r.lighter; }
    },
    {
      id: 'starterlang', label: 'Starter by language', hint: 'getStarterForLanguage',
      run: () => (['cpp', 'micropython', 'js'] as const).map((l) => l + ': ' + getStarterForLanguage(l).split('\n')[0]).join(' · ')
    },
    {
      id: 'sandboxperms', label: 'Sandbox permissions', hint: 'SandboxPermissionSet',
      run: () => { const p = new SandboxPermissionSet(); p.grant('serial'); p.grant('webcam'); p.revoke('webcam'); return 'serial ' + p.has('serial') + ' · webcam ' + p.has('webcam'); }
    },
    {
      id: 'tscoverage', label: 'TS coverage', hint: 'calcTypeScriptCoveragePct',
      run: () => calcTypeScriptCoveragePct(['App.tsx', 'studio/helpers.ts', 'core/logic.js', 'main.tsx']) + '% of scripts are TypeScript'
    },
    {
      id: 'genjson', label: 'Validate circuit JSON', hint: 'validateCircuitJson',
      run: () => { const ok = validateCircuitJson({ parts: [{ id: 'p1', slug: 'led', x: 0, y: 0 }], wires: [] }); const bad = validateCircuitJson({ parts: [{ id: '', slug: 'led', x: 0 }] }); return (ok.valid ? 'valid' : 'invalid') + ' · bad input: ' + bad.errors.length + ' error(s)'; }
    },
    {
      id: 'embediframe', label: 'Embed iframe', hint: 'buildEmbedIframeHtml',
      run: () => buildEmbedIframeHtml('https://schemarick.app/#/studio', { height: 360, title: 'Blink demo' }).slice(0, 72) + '…'
    },
    {
      id: 'svgspec', label: 'Validate custom SVG', hint: 'validateCustomSvg',
      run: () => { const r = validateCustomSvg('<svg viewBox="0 0 10 10" width="10mm"><g id="schematic"/></svg>'); return (r.valid ? 'valid' : 'invalid') + ' · units ' + r.units + ' · layers ' + r.layers.join(',') + ' · ' + r.warnings.length + ' warning(s)'; }
    },
    {
      id: 'lenconv', label: 'Length conversion', hint: 'convertLength',
      run: () => '100 mil → ' + convertLength(100, 'mil', 'mm') + ' mm · 2.54 mm → ' + convertLength(2.54, 'mm', 'px') + ' px'
    },
    {
      id: 'genericic', label: 'Generic IC', hint: 'generateGenericIc',
      run: () => { const ic = generateGenericIc(8, 'DIP'); return ic.name + ' · ' + ic.pins.length + ' pins · ' + ic.widthMm + '×' + ic.heightMm + ' mm'; }
    },
    {
      id: 'pinheader', label: 'Pin header', hint: 'generatePinHeader',
      run: () => { const h = generatePinHeader(8, 2, { rightAngle: true }); return h.name + ' · ' + h.pins.length + ' pins · ' + h.widthMm + ' mm wide'; }
    },
    {
      id: 'connspec', label: 'Connector spec', hint: 'generateConnectorSpec',
      run: () => { const c = generateConnectorSpec('JST-PH', 4); return c.name + ' · pitch ' + c.pitchMm + ' mm · ' + c.widthMm + '×' + c.heightMm + ' mm'; }
    },
    {
      id: 'screwterm', label: 'Screw terminal', hint: 'generateScrewTerminal',
      run: () => { const t = generateScrewTerminal(3); return t.name + ' · ' + t.package + ' · ' + t.pins.map((p) => p.label).join(','); }
    },
    {
      id: 'courtyard', label: 'Courtyard rect', hint: 'computeCourtyardRect',
      run: () => { const r = computeCourtyardRect(10, 20, 6, 4, 0.25); return 'x ' + r.x + ' y ' + r.y + ' · ' + r.w + '×' + r.h + ' mm'; }
    },
    {
      id: 'subcircuit', label: 'Sub-circuit snippets', hint: 'SUBCIRCUIT_SNIPPETS',
      run: () => SUBCIRCUIT_SNIPPETS.length + ' snippets · ' + SUBCIRCUIT_SNIPPETS.slice(0, 3).map((s) => s.name).join(' · ')
    },
    {
      id: 'dirtygraph', label: 'Dirty subgraph', hint: 'DirtySubgraphTracker',
      run: () => { const d = new DirtySubgraphTracker(); d.markDirty('netA'); d.markMany(['netB', 'netC']); const drained = d.drain(); return drained.length + ' dirty → ' + drained.join(',') + ' · after drain ' + d.hasDirty(); }
    },
    {
      id: 'adaptivedt', label: 'Adaptive timestep', hint: 'adaptiveTimestepSec',
      run: () => [1, 60, 1000].map((f) => f + ' Hz → ' + (adaptiveTimestepSec(f) * 1000).toFixed(3) + ' ms').join(' · ')
    },
    {
      id: 'battloaded', label: 'Loaded battery', hint: 'batteryLoadedVoltage',
      run: () => 'SOC 80% @ 500 mA → ' + batteryLoadedVoltage(0.8, 0.5) + ' V'
    },
    {
      id: 'solar', label: 'Solar cell I–V', hint: 'solarCellCurrentA',
      run: () => '1000 W/m² at 3V → ' + solarCellCurrentA(3, 1000) + ' A · at 5.9V → ' + solarCellCurrentA(5.9, 1000) + ' A'
    },
    {
      id: 'rccharge', label: 'RC charge voltage', hint: 'rcChargeVoltage',
      run: () => '0→5V, 1k+1µF, t=τ → ' + rcChargeVoltage(0, 5, 1000, 1e-6, 1e-3) + ' V'
    },
    {
      id: 'lctank', label: 'LC tank resonance', hint: 'lcTankResonance',
      run: () => { const r = lcTankResonance(1e-3, 1e-6, 1); return r.f0Hz.toFixed(0) + ' Hz · Q ' + r.qFactor; }
    },
    {
      id: 'hbridge', label: 'H-bridge shoot-through', hint: 'detectHBridgeShootThrough',
      run: () => { const a = detectHBridgeShootThrough({ leftHigh: true, leftLow: true, rightHigh: true, rightLow: false }); return a.fault ? 'FAULT on ' + a.legs.join(',') : 'ok'; }
    },
    {
      id: 'adcquant', label: 'ADC quantization', hint: 'quantizeAdcSample',
      run: () => { const r = quantizeAdcSample(2.503, 5, 10); return '2.503V → code ' + r.code + ' · ' + r.quantizedV + ' V · err ' + (r.errorV * 1000).toFixed(2) + ' mV'; }
    },
    {
      id: 'fungen', label: 'Function generator', hint: 'sampleFunctionGenerator',
      run: () => (['sine', 'square', 'tri', 'saw'] as const).map((w) => w + ' ' + sampleFunctionGenerator(w, 0.00125, 100).toFixed(2)).join(' · ')
    },
    {
      id: 'benchpsu', label: 'Bench PSU CV/CC', hint: 'solveBenchPowerSupply',
      run: () => { const cv = solveBenchPowerSupply(5, 1, 100); const cc = solveBenchPowerSupply(5, 1, 2); return '100Ω: ' + cv.mode + ' ' + cv.outVoltageV + 'V/' + cv.outCurrentA + 'A · 2Ω: ' + cc.mode + ' ' + cc.outVoltageV + 'V/' + cc.outCurrentA + 'A'; }
    },
    {
      id: 'seededrng', label: 'Seeded replay RNG', hint: 'SeededReplayRng',
      run: () => { const r = new SeededReplayRng(42); const first = [r.next(), r.next()].map((x) => x.toFixed(3)).join(', '); r.reset(); const replay = [r.next(), r.next()].map((x) => x.toFixed(3)).join(', '); return first + ' · replay ' + replay + ' · ' + (first === replay ? 'deterministic' : 'MISMATCH'); }
    },
    {
      id: 'smdfp', label: 'SMD footprints', hint: 'SMD_FOOTPRINTS',
      run: () => Object.entries(SMD_FOOTPRINTS).map(([k, f]) => k + ' ' + f.padW + '×' + f.padH).join(' · ')
    },
    {
      id: 'powerfp', label: 'Power footprints', hint: 'POWER_FOOTPRINTS',
      run: () => Object.values(POWER_FOOTPRINTS).map((f) => f.name + ' ' + f.pins + 'p/' + f.mount).join(' · ')
    },
    {
      id: 'icfp', label: 'IC footprints', hint: 'IC_FOOTPRINTS',
      run: () => Object.values(IC_FOOTPRINTS).map((f) => f.name + ' ' + f.pins + 'p@' + f.pitchMm).join(' · ')
    },
    {
      id: 'netclass', label: 'Net-class presets', hint: 'NET_CLASS_PRESETS',
      run: () => Object.values(NET_CLASS_PRESETS).map((n) => n.id + ' ' + n.traceMm + '/' + n.clearanceMm + 'mm').join(' · ')
    },
    {
      id: 'esp32lp', label: 'ESP32 land pattern', hint: 'ESP32_WROOM_LAND_PATTERN',
      run: () => { const p = ESP32_WROOM_LAND_PATTERN; return p.name + ' · ' + p.bodyW + '×' + p.bodyH + ' mm · ' + p.padsPerSide + ' pads/side · keepout ' + (p.antennaKeepoutMm || []).join('×'); }
    },
    {
      id: 'rpipico', label: 'Pico land pattern', hint: 'RPI_PICO_LAND_PATTERN',
      run: () => { const p = RPI_PICO_LAND_PATTERN; return p.name + ' · ' + p.bodyW + '×' + p.bodyH + ' mm · ' + p.padsPerSide + ' pads/side' + (p.castellated ? ' · castellated' : ''); }
    },
    {
      id: 'panelplan', label: 'Panel plan', hint: 'planPanelLayout',
      run: () => { const p = planPanelLayout(50, 40, 3, 2, { mode: 'mouse-bite' }); return p.totalBoards + ' boards · panel ' + p.panelW + '×' + p.panelH + ' mm · ' + p.mouseBiteCentersMm.length + ' tabs'; }
    },
    {
      id: 'annular', label: 'Annular ring', hint: 'checkAnnularRing',
      run: () => { const r = checkAnnularRing(1.0, 0.6); return (r.ok ? 'ok' : 'FAIL') + ' · ring ' + r.ringMm + ' mm'; }
    },
    {
      id: 'drillclr', label: 'Drill clearance', hint: 'checkDrillClearance',
      run: () => { const r = checkDrillClearance({ x: 0, y: 0 }, 0.5, { x: 1.0, y: 0 }, 0.5); return (r.ok ? 'ok' : 'FAIL') + ' · wall ' + r.wallMm + ' mm'; }
    },
    {
      id: 'padclr', label: 'Pad clearance', hint: 'checkPadToPadClearance',
      run: () => { const r = checkPadToPadClearance({ x: 0, y: 0 }, 0.8, { x: 1.0, y: 0 }, 0.8); return (r.ok ? 'ok' : 'FAIL') + ' · ' + r.clearanceMm + ' mm edge-to-edge'; }
    },
    {
      id: 'edgeclr', label: 'Edge clearance', hint: 'checkEdgeClearance',
      run: () => { const r = checkEdgeClearance({ x: 0.2, y: 5 }, 0.3, 20, 10); return (r.ok ? 'ok' : 'FAIL') + ' · ' + r.clearanceMm + ' mm to edge'; }
    },
    {
      id: 'c2-color', label: 'HSL & palettes', hint: 'colorHsl · generatePalette',
      run: () => colorHsl(210, 80, 55) + ' · triadic ' + generatePalette(210, 'triadic').join(' ')
    },
    {
      id: 'c2-noise', label: 'Perlin noise', hint: 'noiseSeed · noiseDetail · noise1D/2D/3D · fbm1D',
      run: () => { noiseSeed(7); noiseDetail(4, 0.5); return '1D ' + noise1D(0.3).toFixed(3) + ' · 2D ' + noise2D(1.2, 3.4).toFixed(3) + ' · 3D ' + noise3D(1, 2, 3).toFixed(3) + ' · fbm ' + fbm1D(0.5).toFixed(3); }
    },
    {
      id: 'c2-lerpcolor', label: 'Hex color lerp', hint: 'lerpColorHex',
      run: () => lerpColorHex('#FF453A', '#30D158', 0.5)
    },
    {
      id: 'c2-bezier', label: 'Bezier & spline', hint: 'bezierPoint · curvePoint',
      run: () => 'bezier t=.5 → ' + bezierPoint(0, 30, 60, 90, 0.5) + ' · catmull → ' + curvePoint(0, 30, 60, 90, 0.5)
    },
    {
      id: 'c2-gauss', label: 'Gaussian samples', hint: 'randomGaussian',
      run: () => 'mean 10 sd 2 → ' + Array.from({ length: 4 }, () => randomGaussian(10, 2).toFixed(2)).join(', ')
    },
    {
      id: 'c2-vector', label: 'PVector math', hint: 'PVector',
      run: () => { const v = new PVector(3, 4); const u = PVector.fromAngle(Math.PI / 2, 2); const nn = v.copy().normalize(); return 'mag ' + v.mag() + ' · normalized ' + nn.x.toFixed(2) + ',' + nn.y.toFixed(2) + ' · dot ' + v.dot(u).toFixed(2) + ' · cross z ' + v.cross(u).z.toFixed(2); }
    },
    {
      id: 'c2-turtle', label: 'Turtle graphics', hint: 'Turtle2D',
      run: () => { const ctx = mkCtx(); const t = new Turtle2D(ctx, 20, 20); t.right(90); t.forward(30); t.left(45); t.forward(10); return 'turtle at ' + t.x.toFixed(1) + ',' + t.y.toFixed(1) + ' heading ' + t.headingDeg + '°'; }
    },
    {
      id: 'c2-radial', label: 'Radial symmetry', hint: 'drawRadialSymmetry',
      run: () => { const ctx = mkCtx(); let slices = 0; drawRadialSymmetry(ctx, 60, 40, 8, () => { slices++; }); return slices + ' slices drawn around (60,40)'; }
    },
    {
      id: 'c2-spring', label: 'Particle spring', hint: 'Particle2D · applySpringForce',
      run: () => { const a = new Particle2D(0, 0); const b = new Particle2D(40, 0); applySpringForce(a, b, 10, 0.05); a.step(); b.step(); return 'rest 10, dist 40 → A(' + a.pos.x.toFixed(2) + ',' + a.pos.y.toFixed(2) + ') B(' + b.pos.x.toFixed(2) + ')'; }
    },
    {
      id: 'c2-print', label: 'Print guides, flash & onion', hint: 'drawPrintGuides · drawShutterFlash · drawOnionSkin · drawBezier',
      run: () => { const ctx = mkCtx(); drawPrintGuides(ctx, 120, 80); drawOnionSkin(ctx, [ctx.canvas], 0.25); drawBezier(ctx, 4, 40, 30, 4, 90, 76, 116, 40); drawShutterFlash(ctx, 120, 80, 0.4); return 'guides + onion + bezier + 40% flash drawn on 120×80'; }
    },
    {
      id: 'c2-blobs', label: 'Blob detector', hint: 'findThresholdBlobs',
      run: () => {
        const w = 8, h = 8, data = new Uint8ClampedArray(w * h * 4);
        const setPx = (x: number, y: number) => { const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = 255; };
        [[1, 1], [2, 1], [1, 2], [2, 2], [6, 6], [6, 7]].forEach(([x, y]) => setPx(x ?? 0, y ?? 0));
        return findThresholdBlobs(data, w, h, 200).map((b) => b.w + '×' + b.h + ' @' + b.x + ',' + b.y + ' (' + b.pixels + 'px)').join(' · ');
      }
    },
    {
      id: 'c2-gcode', label: 'G-code export', hint: 'polylinesToGcode',
      run: () => polylinesToGcode([[[0, 0], [10, 0], [10, 10]]], 1200).split('\n').slice(0, 5).join(' / ')
    },
    {
      id: 'c2-shape', label: 'PShape from SVG', hint: 'parseSvgPathToShape · PShape',
      run: () => { const sh = parseSvgPathToShape('M0 0 L10 0 L10 10 Z'); sh.translate(5, 5).scale(2); return sh.vertices.length + ' vertices · closed ' + sh.closed + ' · first ' + (sh.vertices[0]?.join(',') ?? ''); }
    },
    {
      id: 'c2-image', label: 'PImage ops', hint: 'PImage',
      run: () => { const img = new PImage(40, 30); img.tint('#30D158'); const crop = img.crop(0, 0, 10, 10); const resized = img.resize(20, 15); return '40×30 → crop ' + crop.width + '×' + crop.height + ' · resize ' + resized.width + '×' + resized.height; }
    },
    {
      id: 'c2-sketch', label: 'Sketch lifecycle', hint: 'createSketch2D',
      run: () => {
        const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48;
        let frames = 0;
        const handle = createSketch2D(cv, { setup: (p) => p.ctx.fillRect(0, 0, 10, 10), draw: () => { frames++; } });
        handle.dispose();
        return 'bound setup/draw to 64×48 canvas · disposed · frames ' + frames;
      }
    },
    {
      id: 'c3-proj', label: 'Projection matrices', hint: 'perspectiveMatrix · orthoMatrix',
      run: () => { const p = perspectiveMatrix(Math.PI / 3, 16 / 9, 0.1, 100); const o = orthoMatrix(-1, 1, -1, 1, 0.1, 100); return 'perspective[0] ' + (p[0] ?? 0).toFixed(3) + ' [5] ' + (p[5] ?? 0).toFixed(3) + ' · ortho[0] ' + (o[0] ?? 0).toFixed(3) + ' [15] ' + (o[15] ?? 0); }
    },
    {
      id: 'c3-lookat', label: 'lookAt view', hint: 'lookAtMatrix',
      run: () => { const m = lookAtMatrix([0, 0, 5], [0, 0, 0]); return 'eye(0,0,5) → m[14] ' + (m[14] ?? 0).toFixed(2) + ' · m[15] ' + (m[15] ?? 0); }
    },
    {
      id: 'c3-meshes', label: 'Mesh builders', hint: 'buildPlaneMesh · buildBoxMesh · buildSphereMesh · buildCylinderMesh · buildConeMesh · buildTorusMesh',
      run: () => {
        const ms: Array<[string, { positions: Float32Array; indices: Uint32Array }]> = [
          ['plane', buildPlaneMesh()], ['box', buildBoxMesh()], ['sphere', buildSphereMesh()],
          ['cyl', buildCylinderMesh()], ['cone', buildConeMesh()], ['torus', buildTorusMesh()]
        ];
        return ms.map(([n, m]) => n + ' ' + m.positions.length / 3 + 'v/' + m.indices.length / 3 + 't').join(' · ');
      }
    },
    {
      id: 'c3-ray', label: 'Ray–sphere hit', hint: 'intersectRaySphere',
      run: () => { const t = intersectRaySphere([0, 0, 5], [0, 0, -1], [0, 0, 0], 1); return t == null ? 'miss' : 'hit at t=' + t.toFixed(2); }
    },
    {
      id: 'c3-export', label: 'Mesh export', hint: 'exportMeshObj · exportMeshStl',
      run: () => { const m = buildBoxMesh(); return 'OBJ ' + exportMeshObj(m, 'box').split('\n').length + ' lines · STL ' + exportMeshStl(m, 'box').split('\n').length + ' lines'; }
    },
    {
      id: 'c3-bounds', label: 'Mesh bounds', hint: 'computeMeshBounds',
      run: () => { const b = computeMeshBounds(buildSphereMesh(0.5)); return 'size ' + b.size.map((v) => v.toFixed(2)).join('×') + ' · center ' + b.center.map((v) => v.toFixed(2)).join(','); }
    },
    {
      id: 'c3-parseobj', label: 'Parse OBJ', hint: 'parseObjMesh',
      run: () => { const m = parseObjMesh('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'); return m.positions.length / 3 + ' vertices · ' + m.indices.length / 3 + ' triangles'; }
    },
    {
      id: 'c3-parsestl', label: 'Parse ASCII STL', hint: 'parseAsciiStlMesh',
      run: () => { const m = parseAsciiStlMesh('solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t'); return m.positions.length / 3 + ' vertices · ' + m.indices.length / 3 + ' triangles'; }
    },
    {
      id: 'c3-terrain', label: 'Terrain mesh', hint: 'buildTerrainMesh',
      run: () => { const m = buildTerrainMesh(4, 3, 1, (x, z) => Math.sin(x) * Math.cos(z)); return '4×3 grid → ' + m.positions.length / 3 + ' vertices · ' + m.indices.length / 3 + ' triangles'; }
    },
    {
      id: 'c3-normals', label: 'Vertex normals', hint: 'computeVertexNormals',
      run: () => { const n = computeVertexNormals(buildBoxMesh()); return n.length + ' normal components · first ' + Array.from(n.slice(0, 3)).map((v) => v.toFixed(2)).join(','); }
    },
    {
      id: 'c3-wireframe', label: 'Wireframe edges', hint: 'extractWireframeEdges',
      run: () => { const e = extractWireframeEdges(buildSphereMesh(0.5, 8, 6)); return e.length / 2 + ' edges from an 8×6 sphere'; }
    },
    {
      id: 'c3-builder', label: 'MeshBuilder3D', hint: 'MeshBuilder3D',
      run: () => { const mb = new MeshBuilder3D(); mb.beginShape('TRIANGLES').normal(0, 0, 1).vertex(0, 0, 0).vertex(1, 0, 0).vertex(0, 1, 0); const m = mb.endShape(); return m.positions.length / 3 + ' vertices · ' + m.indices.length / 3 + ' triangle'; }
    },
    {
      id: 'c3-quat', label: 'Quaternion', hint: 'Quat',
      run: () => { const q = new Quat(0, 0, 0, 2).normalize(); const m = q.toMat4(); return 'normalized w ' + q.w.toFixed(3) + ' · mat4[0] ' + (m[0] ?? 0).toFixed(3) + ' · q×q w ' + q.multiply(q).w.toFixed(3); }
    },
    {
      id: 'c3-tonemap', label: 'Tone mapping', hint: 'toneMap',
      run: () => [0.5, 1, 2].map((x) => x + '→' + toneMap(x).toFixed(3)).join(' · ')
    },
    {
      id: 'c3-shadertoy', label: 'Shadertoy export', hint: 'exportToShadertoy',
      run: () => { const s = exportToShadertoy('gl_FragColor = vec4(1.0);'); return s.length + ' chars · ' + (s.includes('mainImage') ? 'has mainImage' : 'fragment wrapped'); }
    },
    {
      id: 'c3-orbit', label: 'Orbit camera', hint: 'OrbitCameraState',
      run: () => { const c = new OrbitCameraState(); c.drag(20, -10); c.zoom(-4); return 'eye ' + c.getEyePosition().map((v) => v.toFixed(2)).join(', ') + ' · r ' + c.radius.toFixed(1); }
    },
    {
      id: 'c3-lights', label: 'Three-point lights', hint: 'createLight · defaultThreePointLights',
      run: () => { const l = createLight('spot', { intensity: 0.8, coneAngleDeg: 30 }); return defaultThreePointLights().map((x) => x.type).join(',') + ' · spot ' + l.intensity + ' @' + l.coneAngleDeg + '°'; }
    },
    {
      id: 'c3-material', label: 'Materials', hint: 'createMaterial · shininessToRoughness',
      run: () => { const m = createMaterial('specular', [0.9, 0.8, 0.5], 64); return m.kind + ' · shininess ' + m.shininess + ' → roughness ' + shininessToRoughness(64).toFixed(3); }
    },
    {
      id: 'c3-uniforms', label: 'Shader uniforms', hint: 'createShaderUniforms',
      run: () => { const u = createShaderUniforms(1.5, 800, 600, 10, 20); return 'u_time ' + u.u_time + ' · res ' + u.u_resolution.join('×') + ' · mouse ' + u.u_mouse.join(','); }
    },
    {
      id: 'c3-fog', label: 'Linear fog', hint: 'linearFogFactor',
      run: () => [0, 5, 10, 20].map((d) => d + 'm:' + linearFogFactor(d, 2, 18).toFixed(2)).join(' · ')
    },
    {
      id: 'c3-lsystem', label: 'L-system', hint: 'expandLSystem',
      run: () => expandLSystem('F', { F: 'F+F-F' }, 3)
    },
    {
      id: 'c3-vectorfield', label: 'Vector field', hint: 'buildVectorFieldArrows',
      run: () => { const arrows = buildVectorFieldArrows((x, y, z) => [-y, x, z * 0], -1, 1, 1, 0.5); return arrows.length + ' arrows · first tip ' + (arrows[0]?.tip.map((v) => v.toFixed(2)).join(',') ?? ''); }
    },
    {
      id: 'c3-instancing', label: 'Instancing', hint: 'buildInstanceMatrices',
      run: () => { const m = buildInstanceMatrices([[1, 2, 3], [4, 5, 6]]); return m.length + ' floats · translation of #2 = ' + m[16 + 12] + ',' + m[16 + 13] + ',' + m[16 + 14]; }
    },
    {
      id: 'sd-csv', label: 'CSV table', hint: 'parseCsvTable · formatCsvTable',
      run: () => { const t = parseCsvTable('name,qty\nled,5\nres,10'); return t.headers.join('|') + ' → ' + t.rows.length + ' rows · formatted: ' + formatCsvTable(t).split('\n')[0]; }
    },
    {
      id: 'sd-map', label: 'Map projections', hint: 'projectMercator · projectEquirectangular',
      run: () => { const m = projectMercator(48.8584, 2.2945, 400, 300); const q = projectEquirectangular(48.8584, 2.2945, 400, 300); return 'Paris mercator ' + m.map((v) => v.toFixed(1)).join(',') + ' · equirect ' + q.map((v) => v.toFixed(1)).join(','); }
    },
    {
      id: 'sd-strings', label: 'String helpers', hint: 'splitTokens · joinStrings · trimStr · matchAllStr',
      run: () => splitTokens('a, b,,c', ',').join('|') + ' · ' + joinStrings(['x', 'y'], '-') + ' · "' + trimStr('  hi  ') + '" · ' + (matchAllStr('ID12 ID34', /ID\d+/g) || []).join(',')
    },
    {
      id: 'sd-loadjson', label: 'loadJSON (data URL)', hint: 'loadJSON',
      run: async () => { const j = await loadJSON<{ ok: boolean }>('data:application/json,{"ok":true}'); return 'loaded ' + JSON.stringify(j); }
    },
    {
      id: 'sd-xml', label: 'XML parse/serialize', hint: 'parseXML · serializeXML',
      run: () => { const doc = parseXML('<note id="1">hi</note>'); const node = doc.documentElement; return node.nodeName + ' id=' + node.getAttribute('id') + ' · serialized ' + serializeXML(node); }
    },
    {
      id: 'sd-loadstrings', label: 'loadStrings', hint: 'loadStrings',
      run: async () => { const lines = await loadStrings('data:text/plain,one%0Atwo'); return lines.length + ' lines: ' + lines.join('/'); }
    },
    {
      id: 'sd-loadbytes', label: 'loadBytes', hint: 'loadBytes',
      run: async () => { const b = await loadBytes('data:application/octet-stream;base64,SGk='); return b.length + ' bytes: ' + String.fromCharCode(...Array.from(b)); }
    },
    {
      id: 'sd-kv', label: 'kvStore', hint: 'kvStore',
      run: () => { kvStore.set('schemarick:lab-demo', { n: 42 }); const v = kvStore.get('schemarick:lab-demo', { n: 0 }); kvStore.remove('schemarick:lab-demo'); return 'round-trip n=' + v.n + ' · after remove ' + JSON.stringify(kvStore.get('schemarick:lab-demo', null)); }
    },
    {
      id: 'sd-loophase', label: 'Loop phase', hint: 'loopPhase',
      run: () => [0, 1, 2, 3].map((f) => f + ':' + loopPhase(f, 4).toFixed(2)).join(' · ')
    },
    {
      id: 'sd-videopresets', label: 'Video presets', hint: 'VIDEO_EXPORT_PRESETS',
      run: () => Object.entries(VIDEO_EXPORT_PRESETS).map(([k, v]) => k + ' ' + v.width + '×' + v.height).join(' · ')
    },
    {
      id: 'sd-sensorcsv', label: 'Sensor CSV logger', hint: 'SensorCsvLogger',
      run: () => { const lg = new SensorCsvLogger(['t', 'v']); lg.log([0, 3.3], 0); lg.log([1, 4.1], 1000); const csv = lg.toCsv(); return csv.split('\n').length + ' lines · ' + csv.split('\n')[1]; }
    },
    {
      id: 'sd-minimd', label: 'Mini markdown', hint: 'renderMiniMarkdown',
      run: () => renderMiniMarkdown('# Hi\n**bold** and `code`').slice(0, 70) + '…'
    },
    {
      id: 'sd-datasets', label: 'Sample datasets', hint: 'SAMPLE_DATASETS',
      run: () => Object.keys(SAMPLE_DATASETS).join(', ') + ' · weather rows ' + SAMPLE_DATASETS.weather.length
    },
    {
      id: 'sd-spritesheet', label: 'Sprite sheet frame', hint: 'spriteSheetFrame',
      run: () => { const f = spriteSheetFrame(5, 16, 16, 4, 12); return 'frame 5 → sx ' + f.sx + ' sy ' + f.sy + ' ' + f.sw + '×' + f.sh; }
    },
    {
      id: 'sd-normalize', label: 'Normalize series', hint: 'normalizeSeries',
      run: () => normalizeSeries([2, 4, 6]).map((v) => v.toFixed(2)).join(',')
    },
    {
      id: 'sd-regex', label: 'Safe regex test', hint: 'testRegex',
      run: () => { const r = testRegex('[a-z]+', 'g', 'ab 12 cd'); return r.error ? 'error: ' + r.error : 'matches ' + r.matches.join(','); }
    },
    {
      id: 'sd-safefetch', label: 'safeFetchText', hint: 'safeFetchText',
      run: async () => { const r = await safeFetchText('data:text/plain,hello'); return 'ok ' + r.ok + ' · "' + r.text + '" · err ' + r.error; }
    },
    {
      id: 'sd-preload', label: 'preloadImages', hint: 'preloadImages',
      run: async () => { const imgs = await preloadImages(['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==']); const img0 = imgs[0]; return imgs.length + ' image(s) · ' + (img0?.width ?? 0) + '×' + (img0?.height ?? 0); }
    },
    {
      id: 'sd-wrapsvg', label: 'Wrap SVG', hint: 'wrapSvgDoc',
      run: () => wrapSvgDoc('<circle cx="5" cy="5" r="4"/>', 10, 10).slice(0, 64) + '…'
    },
    {
      id: 'sd-framefilename', label: 'Frame filenames', hint: 'formatFrameFilename',
      run: () => formatFrameFilename(42) + ' · ' + formatFrameFilename(7, 'shot-', 'jpg', 3)
    },
    {
      id: 'au-osc', label: 'Oscillator', hint: 'createOsc',
      run: () => { const ctx = mkAudio(); const o = createOsc(ctx, 'square', 220); const r = o.type + ' @ ' + o.frequency.value + ' Hz'; o.disconnect(); ctx.close(); return r; }
    },
    {
      id: 'au-noise', label: 'Noise buffer', hint: 'createNoiseBuffer',
      run: () => { const ctx = mkAudio(); const b = createNoiseBuffer(ctx, 'pink', 0.5); const r = b.length + ' samples @' + b.sampleRate + ' Hz'; ctx.close(); return r; }
    },
    {
      id: 'au-adsr', label: 'ADSR envelope', hint: 'applyAdsr',
      run: () => { const ctx = mkAudio(); const g = ctx.createGain(); applyAdsr(g, ctx.currentTime, { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.2 }, 0.3); ctx.close(); return 'scheduled A10/D100/S50%/R200 ms on a gain node'; }
    },
    {
      id: 'au-filter', label: 'Biquad filter', hint: 'createFilter',
      run: () => { const ctx = mkAudio(); const f = createFilter(ctx, 'highpass', 800, 2); const r = f.type + ' @ ' + f.frequency.value + ' Hz Q' + f.Q.value; ctx.close(); return r; }
    },
    {
      id: 'au-delay', label: 'Delay FX', hint: 'createDelayFx',
      run: () => { const ctx = mkAudio(); const fx = createDelayFx(ctx, 0.3, 0.4); const r = 'delay ' + fx.input.delayTime.value.toFixed(2) + ' s · out gain ' + fx.output.gain.value; ctx.close(); return r; }
    },
    {
      id: 'au-dist', label: 'Distortion curve', hint: 'createDistortionCurve',
      run: () => { const c = createDistortionCurve(20, 256); return c.length + ' samples · mid ' + (c[128] ?? 0).toFixed(3) + ' · max ' + Math.max(...Array.from(c)).toFixed(3); }
    },
    {
      id: 'au-fft', label: 'FFT analyzer', hint: 'createFftAnalyzer',
      run: () => { const ctx = mkAudio(); const a = createFftAnalyzer(ctx, 256); const data = a.read(); const r = 'bins ' + data.length + ' · fft ' + a.node.fftSize; ctx.close(); return r; }
    },
    {
      id: 'au-wave', label: 'Waveform analyzer', hint: 'createWaveformAnalyzer',
      run: () => { const ctx = mkAudio(); const a = createWaveformAnalyzer(ctx, 512); const data = a.read(); const r = data.length + ' samples · RMS ' + a.amplitude().toFixed(4); ctx.close(); return r; }
    },
    {
      id: 'au-beat', label: 'Beat detector', hint: 'BeatDetector',
      run: () => { const d = new BeatDetector(); return [0.02, 0.02, 0.02, 0.2].map((en) => d.push(en)).join(' · ') + ' (last = onset)'; }
    },
    {
      id: 'au-wav', label: 'WAV encode → load', hint: 'encodeWavPcm16 · loadSoundFile',
      run: async () => {
        const ctx = mkAudio();
        const wav = encodeWavPcm16(new Float32Array(800).map((_, i) => Math.sin(i / 10) * 0.5), 8000);
        let bin = '';
        wav.forEach((b) => { bin += String.fromCharCode(b); });
        const sf = await loadSoundFile(ctx, 'data:audio/wav;base64,' + btoa(bin));
        const r = String.fromCharCode(...wav.slice(0, 4)) + ' · ' + wav.length + ' bytes → loaded ' + sf.duration.toFixed(3) + ' s';
        ctx.close();
        return r;
      }
    },
    {
      id: 'au-metro', label: 'Metronome', hint: 'createMetronome',
      run: () => { let beats = 0; const m = createMetronome(120, () => { beats++; }); m.start(); m.stop(); return '120 bpm metronome started/stopped · beats ' + beats; }
    },
    {
      id: 'au-pan', label: 'Stereo panner', hint: 'createStereoPanner',
      run: () => { const ctx = mkAudio(); const p = createStereoPanner(ctx, -0.5); const r = 'pan ' + p.pan.value; ctx.close(); return r; }
    },
    {
      id: 'ad-spectrum', label: 'Magnitude spectrum', hint: 'computeMagnitudeSpectrum',
      run: () => computeMagnitudeSpectrum([1, 0, -1, 0, 1, 0, -1, 0]).slice(0, 4).map((v) => v.toFixed(2)).join(', ')
    },
    {
      id: 'ad-trigger', label: 'Scope trigger index', hint: 'findScopeTriggerIndex',
      run: () => 'first rising 1.5 → ' + findScopeTriggerIndex([0, 1, 2, 3, 2, 1], 1.5) + ' · falling → ' + findScopeTriggerIndex([0, 1, 2, 3, 2, 1], 1.5, 'falling')
    },
    {
      id: 'ad-lissajous', label: 'Lissajous pairs', hint: 'buildLissajousPairs',
      run: () => { const p = buildLissajousPairs([0, 1, 0, -1], [1, 0, -1, 0]); const p0 = p[0]; return p.length + ' pairs · first (' + (p0?.x ?? 0) + ',' + (p0?.y ?? 0) + ')'; }
    },
    {
      id: 'ad-onewire', label: 'OneWire pulse decode', hint: 'decodeOneWirePulseUs',
      run: () => '70µs → ' + decodeOneWirePulseUs(70) + ' · 20µs → ' + decodeOneWirePulseUs(20)
    },
    {
      id: 'ad-bounce', label: 'Button bounce', hint: 'simulateButtonBounce',
      run: () => 'enabled: ' + simulateButtonBounce(true, true).map((b) => (b ? 1 : 0)).join('') + ' · disabled: ' + simulateButtonBounce(true, false).map((b) => (b ? 1 : 0)).join('')
    },
    {
      id: 'ad-noise', label: 'Injected noise', hint: 'injectSignalNoise',
      run: () => injectSignalNoise([0, 1, 2, 3], 0.1, 7).map((v) => v.toFixed(3)).join(', ')
    },
    {
      id: 'ad-diode', label: 'Diode drop test', hint: 'classifyDiodeDropTest',
      run: () => [null, 0.05, 0.32, 0.65, 1.9].map((v) => (v == null ? 'null' : v + 'V') + '→' + classifyDiodeDropTest(v)).join(' · ')
    },
    {
      id: 'ad-groundloop', label: 'Ground loop risk', hint: 'detectGroundLoopRisk',
      run: () => { const a = detectGroundLoopRisk(1); const b = detectGroundLoopRisk(4); return '1 tie: ' + a.risk + ' · 4 ties: ' + b.risk + ' (“' + b.message.slice(0, 40) + '…”)'; }
    },
    {
      id: 'ad-polarity', label: 'Reverse polarity', hint: 'checkReversePolarityRisk',
      run: () => 'no protection → risk ' + checkReversePolarityRisk(false, false) + ' · series diode → ' + checkReversePolarityRisk(true, false) + ' · PMOS → ' + checkReversePolarityRisk(false, true)
    },
    {
      id: 'ad-fault', label: 'Fault injector', hint: 'FaultInjector',
      run: () => { const f = new FaultInjector(); f.inject('U1', 'stuck-high'); f.inject('net5', 'open'); f.clear('net5'); return f.list().map((x) => x.targetId + ':' + x.kind).join(',') + ' · U1 = ' + f.get('U1') + ' · net5 = ' + f.get('net5'); }
    },
    {
      id: 'paramannot', label: 'Param annotations', hint: 'parseParamAnnotations',
      run: () => parseParamAnnotations('// @param speed 0 255 128\n// @param gain 0.0 1.0 0.5').map((p) => p.name + ' ' + p.min + '–' + p.max + ' def ' + p.defaultValue).join(' · ')
    },
    {
      id: 'v3-materials', label: 'Board materials', hint: 'PCB_MATERIAL_PRESETS · getBoardMaterialSwatch',
      run: () => Object.values(PCB_MATERIAL_PRESETS).map((m) => m.id + ' ' + m.baseHex).join(' · ') + ' · glossy roughness ' + getBoardMaterialSwatch('fr4-glossy').roughness
    },
    {
      id: 'v3-exploded', label: 'Exploded layers', hint: 'computeExplodedLayerOffsets',
      run: () => { const o = computeExplodedLayerOffsets(0.5); return 'F.Silk ' + o['F.Silk'] + ' mm · Parts ' + o.Parts + ' mm · B.Silk ' + o['B.Silk'] + ' mm'; }
    },
    {
      id: 'v3-height', label: 'Enclosure height check', hint: 'checkMaxComponentHeight',
      run: () => { const r = checkMaxComponentHeight([{ ref: 'U1', heightMm: 12 }, { ref: 'C1', heightMm: 4 }], 10); const v0 = r.violations[0]; return r.ok ? 'fits' : r.violations.length + ' over: ' + (v0?.ref ?? '') + ' +' + (v0?.overMm ?? 0) + ' mm'; }
    },
    {
      id: 'v3-clipz', label: 'Slice at Z', hint: 'clipItemsByPlaneZ',
      run: () => clipItemsByPlaneZ([{ z: 1, id: 'a' }, { z: 5, id: 'b' }, { z: 9, id: 'c' }], 6).map((x) => x.id).join(',')
    },
    {
      id: 'v3-dist', label: '3D caliper', hint: 'measure3dDistanceMm',
      run: () => measure3dDistanceMm([0, 0, 0], [3, 4, 12]) + ' mm'
    },
    {
      id: 'v3-viewpoints', label: 'Camera viewpoints', hint: 'CameraViewpointStore',
      run: () => { const s = new CameraViewpointStore(); s.save({ name: 'inspect', azimuthDeg: 30, elevationDeg: 45, distanceMm: 120, target: [0, 0, 0] }); const p = s.get('inspect'); return s.list().join(',') + ' · elev ' + (p ? p.elevationDeg : '–') + '°'; }
    },
    {
      id: 'v3-aabb', label: 'AABB collision', hint: 'checkAabbCollision',
      run: () => { const a = { minX: 0, minY: 0, minZ: 0, maxX: 10, maxY: 10, maxZ: 10 }; const b = { minX: 5, minY: 5, minZ: 5, maxX: 15, maxY: 15, maxZ: 15 }; return 'overlap ' + checkAabbCollision(a, b) + ' · with 6 mm clearance ' + checkAabbCollision(a, b, 6); }
    },
    {
      id: 'v3-standoffs', label: 'Standoff holes', hint: 'computeStandoffPositions',
      run: () => computeStandoffPositions(50, 40).map((p) => p.xMm + ',' + p.yMm).join(' · ')
    },
    {
      id: 'v3-hdri', label: 'HDRI presets', hint: 'HDRI_LIGHTING_PRESETS',
      run: () => HDRI_LIGHTING_PRESETS.map((h) => h.id + ' exp ' + h.exposure).join(' · ')
    },
    {
      id: 'v3-drill', label: 'Drill alignment', hint: 'verifyDrillHoleAlignment',
      run: () => { const r = verifyDrillHoleAlignment([{ x: 3.5, y: 3.5 }, { x: 46.5, y: 36.5 }], [{ x: 3.6, y: 3.5 }, { x: 46.5, y: 37.0 }]); return (r.ok ? 'aligned' : 'misaligned') + ' · max ' + r.maxErrorMm + ' mm'; }
    },
    {
      id: 'v3-visible', label: 'Bare-PCB filter', hint: 'filterVisibleParts3d',
      run: () => filterVisibleParts3d(['R1', 'C1', 'U1'], false).length + ' shown when hidden · ' + filterVisibleParts3d(['R1', 'C1', 'U1'], true).length + ' shown when visible'
    },
    {
      id: 'v3-mask', label: 'Soldermask opacity', hint: 'getSoldermaskOpacity',
      run: () => 'normal ' + getSoldermaskOpacity(false) + ' · x-ray ' + getSoldermaskOpacity(true)
    },
    {
      id: 'v3-dropin', label: 'Drop-in progress', hint: 'getDropInProgress',
      run: () => [0, 1, 2].map((i) => 'p' + i + ':' + getDropInProgress(0.2, i).toFixed(2)).join(' · ')
    },
    {
      id: 'v3-netmeshes', label: 'Net meshes', hint: 'getHighlightedNetMeshes',
      run: () => getHighlightedNetMeshes([{ id: 'm1', net: 'N1' }, { id: 'm2', net: 'N2' }, { id: 'm3', net: 'N1' }], 'N1').join(',')
    },
    {
      id: 'v3-keepout', label: 'Keep-out volume', hint: 'buildKeepoutVolumeBox',
      run: () => { const k = buildKeepoutVolumeBox('K1', 10, 20, 8, 6); return k.id + ' z 0–' + k.box.maxZ + ' mm · ' + k.colorHex + ' @' + k.opacity; }
    },
    {
      id: 'v3-northup', label: 'North-up pose', hint: 'getNorthUpCameraPose',
      run: () => { const p = getNorthUpCameraPose(100); return 'az ' + p.azimuthDeg + '° · elev ' + p.elevationDeg + '° · ' + p.distanceMm + ' mm'; }
    },
    {
      id: 'ee-thevenin', label: 'Thevenin divider', hint: 'theveninFromDivider',
      run: () => { const t = theveninFromDivider(12, 10000, 4700); return 'vTh ' + t.vTh + ' V · rTh ' + t.rTh + ' Ω · iN ' + (t.iNortonA * 1000).toFixed(2) + ' mA'; }
    },
    {
      id: 'ee-filter', label: 'Filter design', hint: 'designFilterCutoff',
      run: () => { const f = designFilterCutoff({ rOhm: 1000, cFarad: 100e-9 }); const d = designFilterCutoff({ cFarad: 100e-9, targetHz: 1000 }); return f.fcHz.toFixed(0) + ' Hz @1k/100n · 1kHz needs ' + d.rOhm + ' Ω'; }
    },
    {
      id: 'ee-opamp', label: 'Op-amp gain', hint: 'opAmpGain',
      run: () => { const inv = opAmpGain('inverting', 1000, 10000, 0.2); const ni = opAmpGain('non-inverting', 1000, 10000, 0.2); return 'inv ×' + inv.gain + ' → ' + inv.vout + ' V · non-inv ×' + ni.gain + ' → ' + ni.vout + ' V'; }
    },
    {
      id: 'ee-heatsink', label: 'Heatsink sizing', hint: 'heatsinkThermalCPerW',
      run: () => { const h = heatsinkThermalCPerW(2); return '2W → θSA ≤ ' + h.maxThetaSaCPerW + ' °C/W · heatsink ' + h.needsHeatsink; }
    },
    {
      id: 'ee-microstrip', label: 'Microstrip impedance', hint: 'microstripImpedanceOhm',
      run: () => microstripImpedanceOhm(0.3, 0.2) + ' Ω (0.3mm w, 0.2mm h, FR4)'
    },
    {
      id: 'ee-battery', label: 'Battery runtime', hint: 'estimateBatteryRuntimeHours',
      run: () => { const b = estimateBatteryRuntimeHours(2000, 120, 0.05, 0.1); return 'avg ' + b.avgMa + ' mA → ' + b.hours + ' h (' + b.days + ' days)'; }
    },
    {
      id: 'ee-awg', label: 'AWG voltage drop', hint: 'awgVoltageDrop',
      run: () => { const a = awgVoltageDrop(22, 2, 1); return '22AWG 2m @1A → ' + a.dropV + ' V drop · ' + a.lossW + ' W'; }
    },
    {
      id: 'ee-smdcode', label: 'SMD resistor code', hint: 'decodeSmdResistorCode',
      run: () => ['472', '1002', '4R7', 'ABC'].map((c) => c + '→' + decodeSmdResistorCode(c)).join(' · ')
    },
    {
      id: 'ee-xtal', label: 'Crystal load caps', hint: 'crystalLoadCapsPf',
      run: () => '18pF load, 3pF stray → ' + crystalLoadCapsPf(18) + ' pF per cap'
    },
    {
      id: 'ee-i2c', label: 'I2C pull-ups', hint: 'i2cPullupResistorRange',
      run: () => { const r = i2cPullupResistorRange(3.3, 100, 'fast'); return 'min ' + r.minOhm + ' Ω · max ' + r.maxOhm + ' Ω (3.3V, 100pF, fast)'; }
    },
    {
      id: 'ex-solder', label: 'Solder defect guide', hint: 'SOLDER_DEFECT_GUIDE',
      run: () => SOLDER_DEFECT_GUIDE.length + ' defects · ' + (SOLDER_DEFECT_GUIDE[0]?.title ?? '') + ': ' + (SOLDER_DEFECT_GUIDE[0]?.fix.slice(0, 40) ?? '') + '…'
    },
    {
      id: 'ex-esd', label: 'ESD checklist', hint: 'ESD_SAFETY_CHECKLIST',
      run: () => ESD_SAFETY_CHECKLIST.length + ' items · first: ' + (ESD_SAFETY_CHECKLIST[0]?.item.slice(0, 42) ?? '') + '…'
    },
    {
      id: 'ex-leaderboard', label: 'Leaderboard rank', hint: 'rankLeaderboard',
      run: () => rankLeaderboard([{ name: 'Ada', score: 80, timeSec: 40 }, { name: 'Ben', score: 90, timeSec: 55 }, { name: 'Cy', score: 90, timeSec: 35 }]).map((e) => e.name).join(' > ')
    },
    {
      id: 'ex-badges', label: 'Achievement badges', hint: 'ACHIEVEMENT_BADGES · unlockedBadges',
      run: () => ACHIEVEMENT_BADGES.length + ' badges · unlocked at 6 completed: ' + unlockedBadges(6).join(',')
    },
    {
      id: 'ex-eye', label: 'Eye opening', hint: 'estimateEyeOpening01',
      run: () => estimateEyeOpening01(1, 0.25, 0.1) + ' open (1 ns UI)'
    },
    {
      id: 'ex-gamma', label: 'Reflection Γ', hint: 'reflectionCoefficientGamma',
      run: () => 'ZL 0 → ' + reflectionCoefficientGamma(0) + ' · ZL 50 → ' + reflectionCoefficientGamma(50) + ' · ZL ∞ → ' + reflectionCoefficientGamma(1e9)
    },
    {
      id: 'ex-flyback', label: 'Flyback clamp', hint: 'flybackSpikeComparison',
      run: () => { const f = flybackSpikeComparison(12, 180); return 'spike ' + f.withoutDiodeV + ' V vs clamped ' + f.withDiodeV + ' V'; }
    },
    {
      id: 'ex-inputnoise', label: 'Floating input', hint: 'simulateInputNoise',
      run: () => 'floating: ' + simulateInputNoise(false).map((b) => (b ? 1 : 0)).join('') + ' · pulled-up: ' + simulateInputNoise(true, 4).map((b) => (b ? 1 : 0)).join('')
    },
    {
      id: 'ex-gaterise', label: 'MOSFET gate rise', hint: 'estimateMosfetGateRiseNs',
      run: () => estimateMosfetGateRiseNs(22, 15) + ' ns (22Ω, 15nC)'
    },
    {
      id: 'ex-bjt', label: 'BJT region', hint: 'classifyBjtRegion',
      run: () => [[0.4, 5], [0.7, 0.2], [0.7, 5]].map(([a, b]) => 'Vbe ' + a + '/Vce ' + b + ' → ' + classifyBjtRegion(a ?? 0, b ?? 0)).join(' · ')
    },
    {
      id: 'dbg-nullguard', label: 'Null guard', hint: 'guardNullDeref',
      run: () => { try { guardNullDeref(null, 'sensor'); } catch (e) { return 'threw: ' + (e as Error).message.slice(0, 46); } return 'no throw'; }
    },
    {
      id: 'dbg-heapfrag', label: 'Heap fragmentation', hint: 'estimateHeapFragmentation',
      run: () => { const h = estimateHeapFragmentation([512, 128, 64]); return 'total ' + h.totalFree + ' B · largest ' + h.largestFree + ' · frag ' + h.fragmentationRatio; }
    },
    {
      id: 'dbg-lineprofiler', label: 'Line profiler', hint: 'LineProfiler',
      run: () => { const p = new LineProfiler(); p.record(12, 3.2); p.record(12, 1.1); p.record(40, 2.5); return p.hotspots().map((h) => 'L' + h.line + ' ' + h.totalMs + 'ms').join(' · '); }
    },
    {
      id: 'dbg-warnpresets', label: 'Warning presets', hint: 'STRICT_WARNING_PRESETS',
      run: () => Object.entries(STRICT_WARNING_PRESETS).map(([k, v]) => k + ':' + [v.wall ? 'Wall' : '', v.wextra ? 'Wextra' : '', v.werror ? 'Werror' : ''].filter(Boolean).join('+')).join(' · ')
    },
    {
      id: 'dbg-structs', label: 'C++ structs', hint: 'extractCppStructs',
      run: () => extractCppStructs('struct Point { int x; }; class Led { }; enum Mode { ON };').join(',')
    },
    {
      id: 'dbg-eeprom', label: 'Virtual EEPROM', hint: 'VirtualEeprom',
      run: () => { const ee = new VirtualEeprom(16); ee.write(0, 0xAB); ee.write(1, 0xCD); return ee.read(0).toString(16) + ' ' + ee.hexDump(0, 4) + ' · json ' + ee.toJson().slice(0, 18) + '…'; }
    },
    {
      id: 'dbg-libconflicts', label: 'Library conflicts', hint: 'detectLibraryVersionConflicts',
      run: () => detectLibraryVersionConflicts([{ source: 'sketch', library: 'Servo', version: '1.2.0' }, { source: 'platformio', library: 'Servo', version: '1.1.8' }, { source: 'sketch', library: 'Wire', version: '1.0.0' }]).map((c) => c.library + ' ' + c.versions.join(' vs ')).join(' · ') || 'no conflicts'
    },
    {
      id: 'cpp-templates', label: 'Template names', hint: 'extractTemplateNames',
      run: () => extractTemplateNames('template<typename T> class Box {}; template<int N> struct Arr {};').join(',')
    },
    {
      id: 'cpp-defaultparams', label: 'Default params', hint: 'parseDefaultParams',
      run: () => parseDefaultParams("int a, float b = 1.5, char c = 'x'").map((p) => p.name + (p.defaultVal ? '=' + p.defaultVal : '')).join(' · ')
    },
    {
      id: 'cpp-lambdas', label: 'Lambda count', hint: 'countLambdaExpressions',
      run: () => String(countLambdaExpressions('auto f = [](int x) { return x; }; auto g = [&](float y) mutable { return y; };'))
    },
    {
      id: 'cpp-safepointer', label: 'Safe pointer', hint: 'SafePointerBox',
      run: () => { const p = new SafePointerBox([10, 20, 30], 1); return p.deref() + ' · +1 → ' + p.add(1).deref(); }
    },
    {
      id: 'cpp-units', label: 'Compilation units', hint: 'splitCompilationUnits',
      run: () => { const u = splitCompilationUnits(['main.ino', 'pins.h', 'util.cpp', 'config.hpp']); return 'headers ' + u.headers.join(',') + ' · sources ' + u.sources.join(','); }
    },
    {
      id: 'cpp-interrupts', label: 'Interrupt dispatch', hint: 'InterruptControllerSim',
      run: () => { const ic = new InterruptControllerSim(); const order: string[] = []; ic.attach(2, () => order.push('pin2'), 0); ic.attach(3, () => order.push('pin3'), 5); const n = ic.triggerMany([2, 3]); return n + ' fired: ' + order.join(' > '); }
    },
    {
      id: 'cpp-sleep', label: 'Sleep modes', hint: 'SleepModeTracker',
      run: () => { const s = new SleepModeTracker(); s.enterSleep('PWR_DOWN'); const woke = s.wakeInterrupt(); return 'mode ' + s.mode + ' · woke ' + woke; }
    },
    {
      id: 'cpp-proccolor', label: 'Processing color', hint: 'ProcessingColorCompat',
      run: () => { const c = ProcessingColorCompat.color(255, 128, 0); return '0x' + c.toString(16) + ' → r' + ProcessingColorCompat.red(c) + ' g' + ProcessingColorCompat.green(c) + ' b' + ProcessingColorCompat.blue(c); }
    },
    {
      id: 'cpp-fsmgraph', label: 'FSM graph check', hint: 'validateStateMachineGraph',
      run: () => 'valid: ' + validateStateMachineGraph(['IDLE', 'RUN'], [{ from: 'IDLE', to: 'RUN' }]) + ' · dangling: ' + validateStateMachineGraph(['IDLE'], [{ from: 'IDLE', to: 'GONE' }])
    },
    {
      id: 'cpp-pwafiles', label: 'PWA file handlers', hint: 'PWA_FILE_HANDLERS',
      run: () => PWA_FILE_HANDLERS.map((h) => h.action + ' ' + Object.keys(h.accept).join(',')).join(' · ')
    },
    {
      id: 'rt-stepctrl', label: 'Step controller', hint: 'DebugStepController',
      run: () => { const d = new DebugStepController(); d.stepOver(2); return 'depth 3 pause ' + d.shouldPause(3) + ' · depth 2 pause ' + d.shouldPause(2); }
    },
    {
      id: 'rt-callstack', label: 'Call stack', hint: 'CallStackTracker',
      run: () => { const cs = new CallStackTracker(); cs.push('setup', 10); cs.push('readSensor', 42); return 'depth ' + cs.depth() + ' · top ' + (cs.list()[0]?.fn ?? ''); }
    },
    {
      id: 'rt-ghosthint', label: 'Ghost value hint', hint: 'formatGhostValueHint',
      run: () => formatGhostValueHint({ i: 3, t: 22.5, on: true })
    },
    {
      id: 'rt-errorpause', label: 'Error pause', hint: 'ErrorPauseState',
      run: () => { const ep = new ErrorPauseState(); const pause = ep.capture('array OOB', 12); return 'pause ' + pause + ' · ' + ep.lastError?.message + ' @L' + ep.lastError?.line; }
    },
    {
      id: 'rt-aunit', label: 'AUnit suite', hint: 'AUnitSuite',
      run: () => { const s = new AUnitSuite(); s.test('adds', () => 1 + 1 === 2); s.test('throws', () => { throw new Error('boom'); }); const r = s.summary(); return r.passed + ' passed · ' + r.failed + ' failed'; }
    },
    {
      id: 'rt-fuzz', label: 'Pin fuzz vectors', hint: 'generatePinFuzzVectors',
      run: () => { const rows = generatePinFuzzVectors(3, 4, 7); return rows.length + ' samples · first [' + (rows[0]?.join(', ') ?? '') + ']'; }
    },
    {
      id: 'rt-overloadkey', label: 'Overload key', hint: 'resolveOverloadKey',
      run: () => resolveOverloadKey('print', ['int', ' float '])
    },
    {
      id: 'rt-ifdef', label: 'Ifdef evaluation', hint: 'evalIfdefDirective',
      run: () => { const defined = new Set(['DEBUG']); return '#ifdef DEBUG ' + evalIfdefDirective('ifdef', 'DEBUG', defined) + ' · #ifndef WIFI ' + evalIfdefDirective('ifndef', 'WIFI', defined); }
    },
    {
      id: 'rt-hwtimer', label: 'Hardware timer', hint: 'HardwareTimerState',
      run: () => { const tm = new HardwareTimerState(16e6); tm.totalCycles = 16000; return '16k cycles @16MHz → ' + tm.millis().toFixed(3) + ' ms'; }
    },
    {
      id: 'cb-encoder', label: 'Optical encoder', hint: 'opticalEncoderRpm',
      run: () => opticalEncoderRpm(40, 1000) + ' rpm (40 pulses/s, 20 ppr)'
    },
    {
      id: 'cb-stepper', label: 'Microstep angle', hint: 'tmcMicrostepAngleDeg',
      run: () => '16 µsteps, 100 steps → ' + tmcMicrostepAngleDeg(100) + '° · 32 µsteps → ' + tmcMicrostepAngleDeg(100, 32) + '°'
    },
    {
      id: 'cb-mqtt', label: 'MQTT broker', hint: 'VirtualMqttBroker',
      run: () => { const b = new VirtualMqttBroker(); const got: string[] = []; b.subscribe('home/temp', (_t, p) => got.push(p)); b.publish('home/temp', '22.5'); b.publish('home/hum', '45'); return got.join(',') + ' received · history ' + b.history.length; }
    },
    {
      id: 'cb-ble', label: 'BLE GATT registry', hint: 'BleGattRegistry',
      run: () => { const r = new BleGattRegistry(); r.write('2A19', new Uint8Array([87])); const val = r.read('2a19'); return r.listUuids().join(',') + ' → ' + (val ? Array.from(val).join(',') : 'none'); }
    },
    {
      id: 'cb-can', label: 'CAN frame format', hint: 'formatCanFrame',
      run: () => formatCanFrame({ id: 0x123, data: [0xDE, 0xAD, 0xBE, 0xEF] }) + ' · ext ' + formatCanFrame({ id: 0x18FF50E5, extended: true, data: [1, 2] })
    },
    {
      id: 'cb-ov2640', label: 'OV2640 scenes', hint: 'OV2640_SAMPLE_SCENES',
      run: () => OV2640_SAMPLE_SCENES.map((s) => s.id + '@' + s.resolution).join(' · ')
    },
    {
      id: 'cb-vibration', label: 'Haptic intensity', hint: 'vibrationIntensity01',
      run: () => 'PWM 64 → ' + vibrationIntensity01(64) + ' · 255 → ' + vibrationIntensity01(255)
    },
    {
      id: 'cb-spiflash', label: 'SPI flash', hint: 'SpiFlashMemory',
      run: () => { const f = new SpiFlashMemory(32); f.writeBytes(4, [0xAA, 0xBB]); const rd = f.readBytes(4, 2).map((b) => b.toString(16)).join(' '); f.eraseAll(); return rd + ' · after erase 0x' + (f.readBytes(4, 1)[0] ?? 0).toString(16); }
    },
    {
      id: 'cb-osc', label: 'OSC packets', hint: 'OscPacketMonitor',
      run: () => { const o = new OscPacketMonitor(); o.record('/led', [1], 0); o.record('/freq', [440], 10); const p1 = o.packets[1]; return o.packets.length + ' packets · ' + (p1?.address ?? '') + ' ' + (p1?.args.join(',') ?? ''); }
    },
    {
      id: 'cb-midi', label: 'MIDI notes', hint: 'MidiNoteTracker',
      run: () => { const m = new MidiNoteTracker(); m.noteOn(60, 100); m.noteOn(64, 80); m.noteOff(60); m.setCc(7, 127); return 'active ' + Array.from(m.activeNotes.keys()).join(',') + ' · CC7 ' + m.ccValues.get(7); }
    },
    {
      id: 'ds-hub75', label: 'HUB75 framebuffer', hint: 'Hub75FrameBuffer',
      run: () => { const fb = new Hub75FrameBuffer(8, 4); fb.setPixel(2, 1, 255, 128, 0); return 'px(2,1) = rgb(' + fb.getPixel(2, 1).join(',') + ') · oob ' + fb.getPixel(99, 99).join(','); }
    },
    {
      id: 'ds-touch', label: 'Touch mapping', hint: 'mapTouchToDisplay',
      run: () => { const t = mapTouchToDisplay(2000, 1900); return 'raw(2000,1900) → (' + t.x + ',' + t.y + ')'; }
    },
    {
      id: 'ds-epaper', label: 'E-paper refresh', hint: 'chooseEpaperRefreshMode',
      run: () => '9 partials → ' + chooseEpaperRefreshMode(9) + ' · 10 → ' + chooseEpaperRefreshMode(10)
    },
    {
      id: 'ds-oled', label: 'OLED page buffer', hint: 'OledPageBuffer',
      run: () => { const o = new OledPageBuffer(128, 64); o.setPixel(10, 12, true); return 'px(10,12) ' + o.getPixel(10, 12) + ' · pages ' + o.pages + ' · neighbor ' + o.getPixel(10, 13); }
    },
    {
      id: 'ds-glsl', label: 'GLSL errors', hint: 'parseGlslCompileErrors',
      run: () => parseGlslCompileErrors('ERROR: 0:12: syntax error\nWARNING: x\nERROR: 0:20: undeclared identifier').map((e) => 'L' + e.line + ' ' + e.message).join(' · ')
    },
    {
      id: 'ds-uniforms', label: 'GLSL uniforms', hint: 'extractGlslUniforms',
      run: () => extractGlslUniforms('uniform float u_time;\nuniform vec3 u_color;\nfloat x;').map((u) => u.type + ' ' + u.name).join(' · ')
    },
    {
      id: 'ds-postfx', label: 'Post-FX presets', hint: 'POST_FX_PRESETS',
      run: () => Object.entries(POST_FX_PRESETS).map(([k, v]) => k + '(' + Object.keys(v).length + ')').join(' · ')
    },
    {
      id: 'ds-pointcloud', label: 'Point-cloud downsample', hint: 'downsamplePointCloud',
      run: () => downsamplePointCloud([[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3]], 2).length + ' of 4 points kept'
    },
    {
      id: 'ds-gpustats', label: 'GPU frame stats', hint: 'GpuFrameStats',
      run: () => { const g = new GpuFrameStats(); g.recordDraw(120); g.recordDraw(80); return g.drawCalls + ' draws · ' + g.triangles + ' tris'; }
    },
    {
      id: 'ds-webgl', label: 'WebGL recovery', hint: 'WebGlRecoveryState',
      run: () => { const w = new WebGlRecoveryState(); w.onContextLost(); const lost = w.contextLost + '/' + w.lossCount; w.onContextRestored(); return 'lost ' + lost + ' → restored ' + w.contextLost; }
    },
    {
      id: 'cg-style', label: 'Sketch style score', hint: 'scoreSketchStyle',
      run: () => { const a = scoreSketchStyle('void setup(){ pinMode(13, OUTPUT); }\nvoid loop(){ digitalWrite(13, HIGH); delay(500); }'); const b = scoreSketchStyle('const int LED = 13; // blink\nvoid setup(){ pinMode(LED, OUTPUT); }\nvoid loop(){ digitalWrite(LED, HIGH); }'); return 'delay+magic pin: ' + a.score + ' · commented const: ' + b.score; }
    },
    {
      id: 'cg-easing', label: 'Easing functions', hint: 'EASING_FUNCTIONS',
      run: () => Object.entries(EASING_FUNCTIONS).map(([k, f]) => k + '(.5)=' + f(0.5).toFixed(2)).join(' · ')
    },
    {
      id: 'cg-bitmap', label: 'Bitmap → PROGMEM', hint: 'bitmapToProgmemC',
      run: () => bitmapToProgmemC('heart', [[false, true, true, false], [true, false, false, true], [true, true, true, true], [true, false, false, true]]).split('\n').slice(0, 2).join(' / ')
    },
    {
      id: 'cg-rgb565', label: 'RGB565 pack', hint: 'rgbToRgb565',
      run: () => [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]].map(([r, g, b]) => 'rgb(' + r + ',' + g + ',' + b + ')=0x' + rgbToRgb565(r ?? 0, g ?? 0, b ?? 0).toString(16).padStart(4, '0')).join(' · ')
    },
    {
      id: 'cg-img565', label: 'ImageData → RGB565 header', hint: 'imageDataToRgb565Header',
      run: () => imageDataToRgb565Header('sprite', new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]), 2, 1).split('\n').slice(0, 3).join(' / ')
    },
    {
      id: 'cg-crc', label: 'Modbus CRC-16', hint: 'crc16Modbus · generateCrc16CSnippet',
      run: () => { const crc = crc16Modbus(new Uint8Array([0x01, 0x03, 0x00, 0x00, 0x00, 0x0A])); return '0x' + crc.toString(16).toUpperCase() + ' · snippet ' + generateCrc16CSnippet().split('\n').length + ' lines'; }
    },
    {
      id: 'cg-bits', label: 'Bit breakdown', hint: 'bitBreakdown',
      run: () => { const b = bitBreakdown(0xB4, 8); return b.dec + ' · ' + b.hex + ' · ' + b.bin + ' · bits ' + b.bits.map((x) => (x ? 1 : 0)).join(''); }
    },
    {
      id: 'cg-pwm', label: 'PWM stats', hint: 'calcPwmStats',
      run: () => { const p = calcPwmStats(128, 490, 5); return p.dutyPct + '% · ' + p.avgVoltage + ' V avg · ' + p.highUs + '/' + p.lowUs + ' µs'; }
    },
    {
      id: 'cg-colorconst', label: 'Color constants', hint: 'hexToColorConstants',
      run: () => { const c = hexToColorConstants('#FF8800'); return 'rgb(' + c.rgb.join(',') + ') · ' + c.fastLed + ' · ' + c.uint32; }
    },
    {
      id: 'cg-pcm', label: 'PCM → C array', hint: 'pcmSamplesToCArray',
      run: () => pcmSamplesToCArray('beep', [0, 0.5, -0.5, 1]).split('\n').slice(0, 3).join(' / ')
    },
    {
      id: 'cg-pid', label: 'PID step response', hint: 'analyzePidStepResponse',
      run: () => { const r = analyzePidStepResponse([{ tMs: 0, value: 0 }, { tMs: 10, value: 4 }, { tMs: 20, value: 6 }, { tMs: 30, value: 5.2 }, { tMs: 40, value: 5 }, { tMs: 50, value: 5 }], 5); return 'overshoot ' + r.overshootPct + '% · peak ' + r.peak + ' · settling ' + r.settlingMs + ' ms'; }
    },
    {
      id: 'cg-bezier', label: 'Bezier snippet', hint: 'formatBezierSnippet',
      run: () => formatBezierSnippet(10, 80, 40, 10, 80, 10, 110, 80)
    },
    {
      id: 'cg-glyph', label: 'Glyph → C array', hint: 'glyphToCArray',
      run: () => glyphToCArray('A', [[false, true, false], [true, false, true], [true, true, true], [true, false, true], [true, false, true]]).split('\n')[0] + ' ' + glyphToCArray('A', [[false, true, false], [true, false, true], [true, true, true], [true, false, true], [true, false, true]]).split('\n')[1]
    },
    {
      id: 'pcb-stackup', label: 'Layer stackup', hint: 'STACKUP_LAYERS',
      run: () => '2L: ' + STACKUP_LAYERS[2].join(',') + ' · 4L: ' + STACKUP_LAYERS[4].length + ' layers · 6L: ' + STACKUP_LAYERS[6].join(',')
    },
    {
      id: 'pcb-viaspec', label: 'Via spec', hint: 'createViaSpec',
      run: () => { const v = createViaSpec(10, 20, 'blind', { drillMm: 0.2 }); return v.type + ' ' + v.fromLayer + '→' + v.toLayer + ' · ' + v.drillMm + '/' + v.diameterMm + ' mm'; }
    },
    {
      id: 'pcb-diffpair', label: 'Diff-pair offsets', hint: 'computeDiffPairOffsets',
      run: () => { const p = computeDiffPairOffsets([{ x: 0, y: 0 }, { x: 10, y: 0 }], 0.2, 0.2); return 'pos ' + JSON.stringify(p.pos[1]) + ' · neg ' + JSON.stringify(p.neg[1]); }
    },
    {
      id: 'pcb-hatched', label: 'Hatched pour', hint: 'generateHatchedPourLines',
      run: () => '80×50 pour → ' + generateHatchedPourLines(0, 0, 80, 50, 2).length + ' hatch segments'
    },
    {
      id: 'pcb-keepout', label: 'Keep-out test', hint: 'isPointInKeepout',
      run: () => { const z = isPointInKeepout(5, 5, [{ id: 'K1', x: 0, y: 0, w: 10, h: 10, reason: 'antenna' }]); return z ? 'inside ' + z.id + ' (' + z.reason + ')' : 'clear'; }
    },
    {
      id: 'pcb-dangling', label: 'Dangling stubs', hint: 'detectDanglingTraceStubs',
      run: () => detectDanglingTraceStubs([{ x1: 0, y1: 0, x2: 5, y2: 0 }, { x1: 5, y1: 0, x2: 5, y2: 5 }], [{ x: 0, y: 0 }]).map((p) => p.x + ',' + p.y).join(' · ')
    },
    {
      id: 'pcb-maze', label: 'A* maze route', hint: 'mazeRouteGridAStar',
      run: () => { const path = mazeRouteGridAStar(6, 6, { x: 0, y: 0 }, { x: 5, y: 5 }, new Set(['2,2', '2,3', '3,2'])); return path ? path.length + ' steps: ' + path.slice(0, 4).map((p) => p.x + ',' + p.y).join(' → ') + '…' : 'blocked'; }
    },
    {
      id: 'pcb-sortnets', label: 'Net priority sort', hint: 'sortNetsByPriority',
      run: () => sortNetsByPriority([{ netClass: 'signal' as const }, { netClass: 'power' as const }, { netClass: 'clock' as const }, { netClass: 'diff' as const }]).map((n) => n.netClass).join(' > ')
    },
    {
      id: 'pcb-layervis', label: 'Layer visibility', hint: 'LayerVisibilityState',
      run: () => { const l = new LayerVisibilityState(); l.toggle('B.Cu'); const off = l.getOpacity('B.Cu'); l.solo('F.Cu'); return 'B.Cu toggled ' + off + ' · solo F.Cu → F ' + l.getOpacity('F.Cu') + ' B ' + l.getOpacity('B.Cu'); }
    },
    {
      id: 'pcb-ratsnest', label: 'Ratsnest filter', hint: 'filterRatsnestByNetClass',
      run: () => filterRatsnestByNetClass([{ netClass: 'power', id: 'w1' }, { netClass: 'signal', id: 'w2' }], new Set(['power'])).map((w) => w.id).join(',')
    },
    {
      id: 'pcb-rectoutline', label: 'Rect outline', hint: 'createRectBoardOutline',
      run: () => { const o = createRectBoardOutline(50, 30); return o.kind + ' ' + o.widthMm + '×' + o.heightMm + ' · ' + o.vertices.length + ' vertices'; }
    },
    {
      id: 'pcb-rounded', label: 'Rounded outline', hint: 'buildRoundedRectOutline',
      run: () => { const o = buildRoundedRectOutline(40, 25, 3, 4); return o.kind + ' · r' + o.cornerRadiusMm + ' · ' + o.vertices.length + ' vertices'; }
    },
    {
      id: 'pcb-circle', label: 'Circular outline', hint: 'buildCircularOutline',
      run: () => { const o = buildCircularOutline(30, 16); return o.kind + ' · ' + o.vertices.length + ' segments · ' + o.widthMm + ' mm'; }
    },
    {
      id: 'pcb-cutout', label: 'Board cutout', hint: 'addBoardCutout',
      run: () => { const o = addBoardCutout(createRectBoardOutline(20, 10), 5, 4, 6, 2); const c0 = o.cutouts[0]; return o.cutouts.length + ' cutout: ' + (c0?.wMm ?? 0) + '×' + (c0?.hMm ?? 0) + ' mm'; }
    },
    {
      id: 'pcb-viastitch', label: 'Via stitching', hint: 'generateViaStitchingGrid',
      run: () => { const g = generateViaStitchingGrid(40, 30); const g0 = g[0]; return g.length + ' stitching vias · first ' + (g0?.x ?? 0) + ',' + (g0?.y ?? 0); }
    },
    {
      id: 'pcb-miter', label: '45° miter', hint: 'miterBend45',
      run: () => miterBend45({ x: 0, y: 0 }, { x: 10, y: 5 }).map((p) => p.x + ',' + p.y).join(' → ')
    },
    {
      id: 'pcb-teardrop', label: 'Teardrop', hint: 'computeTeardropPolygon',
      run: () => { const pts = computeTeardropPolygon({ x: 0, y: 0 }, 1, 0, 0.3); return pts.length + ' points · first ' + JSON.stringify(pts[0]); }
    },
    {
      id: 'pcb-serpentine', label: 'Serpentine', hint: 'generateSerpentineMeander',
      run: () => { const m = generateSerpentineMeander(0, 0, 10, 1.5, 1.2); const m1 = m[1]; return m.length + ' points · second x ' + (m1?.x ?? 0) + ' y ' + (m1?.y ?? 0); }
    },
    {
      id: 'pcb-thermal', label: 'Thermal spokes', hint: 'generateThermalReliefSpokes',
      run: () => { const s = generateThermalReliefSpokes({ x: 0, y: 0 }, 1, 2); return s.length + ' spokes · width ' + (s[0]?.widthMm ?? 0) + ' mm'; }
    },
    {
      id: 'pcb-refdes', label: 'Refdes placement', hint: 'autoPlaceRefdesLabel',
      run: () => { const p = autoPlaceRefdesLabel({ x: 10, y: 20, w: 8, h: 4 }); return 'refdes at ' + p.x + ', ' + p.y; }
    },
    {
      id: 'pcb-airwires', label: 'Ratsnest airwires', hint: 'countRatsnestAirwires',
      run: () => { const a = countRatsnestAirwires([{ net: 'VCC' }, { net: 'VCC' }, { net: 'N1' }]); return a.total + ' total · VCC ' + a.byNet.VCC; }
    },
    {
      id: 'fp-snappin', label: 'Snap to pin', hint: 'findNearestSnapPin',
      run: () => { const p = findNearestSnapPin({ x: 10, y: 10 }, [{ id: 'A', x: 12, y: 10 }, { id: 'B', x: 40, y: 40 }]); return p ? p.id + ' within 16 px' : 'none'; }
    },
    {
      id: 'fp-rubberband', label: 'Rubber-band wire', hint: 'stretchRubberBandWire',
      run: () => stretchRubberBandWire([{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 10 }], 'end', { x: 20, y: 0 }).map((p) => p.x + ',' + p.y).join(' → ')
    },
    {
      id: 'fp-route', label: 'Ortho/45 routing', hint: 'routeOrthogonalOr45',
      run: () => routeOrthogonalOr45({ x: 0, y: 0 }, { x: 10, y: 6 }, 'ortho').map((p) => p.x + ',' + p.y).join(' → ') + ' · 45°: ' + routeOrthogonalOr45({ x: 0, y: 0 }, { x: 10, y: 6 }, '45').map((p) => p.x + ',' + p.y).join(' → ')
    },
    {
      id: 'fp-hoparc', label: 'Bridge hop', hint: 'wireBridgeHopArcPath',
      run: () => wireBridgeHopArcPath(10, 5, 4)
    },
    {
      id: 'fp-floating', label: 'Floating inputs', hint: 'checkFloatingDigitalInputs',
      run: () => { const w = checkFloatingDigitalInputs([{ id: 'D2', mode: 'input', driven: false }, { id: 'D3', mode: 'input_pullup', driven: false }, { id: 'D4', mode: 'output', driven: true }]); return w.length + ' warning(s) · ' + (w[0] || 'none'); }
    },
    {
      id: 'fp-cutouts', label: 'Connector cutouts', hint: 'CONNECTOR_CUTOUT_SPECS',
      run: () => { const c = CONNECTOR_CUTOUT_SPECS['usb-c']; return Object.keys(CONNECTOR_CUTOUT_SPECS).length + ' connectors · USB-C ' + c.widthMm + '×' + c.heightMm + ' mm'; }
    },
    {
      id: 'fp-unoshield', label: 'Uno shield headers', hint: 'UNO_R3_SHIELD_HEADERS',
      run: () => 'pitch ' + UNO_R3_SHIELD_HEADERS.pitchMm + ' · D0–D7 x: ' + UNO_R3_SHIELD_HEADERS.digitalLowPinsX.join(',') + ' · gap ' + UNO_R3_SHIELD_HEADERS.nonStandardGapMm + ' mm'
    },
    {
      id: 'fp-flip', label: 'Flip to bottom', hint: 'flipFootprintToBottom',
      run: () => { const f = flipFootprintToBottom({ xMm: 5, side: 'top' as const }, 40); return 'x ' + f.xMm + ' · ' + f.side; }
    },
    {
      id: 'fp-padring', label: 'Pad clearance ring', hint: 'computePadClearanceRing',
      run: () => computePadClearanceRing(1.0) + ' mm ring radius for a 1 mm pad'
    },
    {
      id: 'fp-walkaround', label: 'Walk around obstacle', hint: 'walkAroundObstaclePath',
      run: () => walkAroundObstaclePath({ x: 0, y: 5 }, { x: 20, y: 5 }, { minX: 8, minY: 0, maxX: 12, maxY: 10 }).map((p) => p.x + ',' + p.y).join(' → ')
    },
    {
      id: 's-breakaway', label: 'Breakaway tabs', hint: 'generateBreakawayTabsSvg',
      run: () => { const s = generateBreakawayTabsSvg(10, 5, 5); return s.length + ' chars · ' + (s.match(/<circle/g) || []).length + ' holes'; }
    },
    {
      id: 's-stenciltext', label: 'Stencil text', hint: 'generateStencilTextSvg',
      run: () => generateStencilTextSvg('SR-42').slice(0, 80) + '…'
    },
    {
      id: 's-diffrev', label: 'PCB revision diff', hint: 'diffPcbRevisions',
      run: () => { const d = diffPcbRevisions({ parts: [{ ref: 'R1', x: 0, y: 0 }, { ref: 'R2', x: 1, y: 1 }], traces: 3, vias: 1 }, { parts: [{ ref: 'R1', x: 2, y: 0 }, { ref: 'R3', x: 3, y: 3 }], traces: 4, vias: 2 }); return 'added ' + d.added.join(',') + ' · removed ' + d.removed.join(',') + ' · moved ' + d.moved.join(',') + ' · Δtrace ' + d.traceDelta; }
    },
    {
      id: 's-assembly', label: 'Assembly guide', hint: 'buildAssemblyGuideMarkdown',
      run: () => buildAssemblyGuideMarkdown('Blink LED', [{ ref: 'R1', value: '220Ω', footprint: '0603' }, { ref: 'D1', value: 'Red LED' }]).split('\n').slice(0, 3).join(' / ')
    },
    {
      id: 's-schsymbol', label: 'Schematic symbol SVG', hint: 'exportSchematicSymbolSvg',
      run: () => exportSchematicSymbolSvg('NE555', ['GND', 'TRIG'], ['VCC', 'OUT', 'DIS']).length + ' chars'
    },
    {
      id: 's-fpsvg', label: 'PCB footprint SVG', hint: 'exportPcbFootprintSvg',
      run: () => exportPcbFootprintSvg('0603', [{ xMm: 0.8, yMm: 1, wMm: 0.8, hMm: 0.95 }, { xMm: 2.4, yMm: 1, wMm: 0.8, hMm: 0.95 }]).length + ' chars'
    },
    {
      id: 's-bboverlay', label: 'Breadboard overlay', hint: 'buildBreadboardOverlaySvg',
      run: () => buildBreadboardOverlaySvg([{ label: 'GND', xMm: 10, yMm: 10 }, { label: '5V', xMm: 20, yMm: 10 }]).length + ' chars'
    },
    {
      id: 's-clisummary', label: 'CLI summary', hint: 'formatCliCheckSummary',
      run: () => { const s = formatCliCheckSummary(1, 0, 3); return s.line + ' · exit ' + s.exitCode; }
    },
    {
      id: 's-pinoutcard', label: 'Pocket pinout card', hint: 'buildPocketPinoutCardSvg',
      run: () => buildPocketPinoutCardSvg('Arduino Uno', [{ num: 1, label: 'D1/TX' }, { num: 2, label: 'D0/RX' }]).length + ' chars'
    },
    {
      id: 's-pid', label: 'PID controller', hint: 'PidController',
      run: () => { const pid = new PidController(2, 0.5, 0.1); pid.step(10, 0, 0.1); const out = pid.step(10, 4, 0.1); pid.reset(); return 'step output ' + out.toFixed(2) + ' · after reset ' + pid.step(0, 0, 0.1).toFixed(2); }
    },
    {
      id: 'ln-tour', label: 'Annotated tour', hint: 'AnnotatedTour',
      run: () => { const t = new AnnotatedTour([{ line: 1, title: 'Setup', explanation: 'Runs once' }, { line: 5, title: 'Loop', explanation: 'Runs forever' }]); const first = t.current(); t.next(); return first?.title + ' → ' + t.current()?.title + ' → prev ' + t.prev()?.title; }
    },
    {
      id: 'ln-builtin', label: 'Builtin docs', hint: 'explainBuiltinFunction',
      run: () => explainBuiltinFunction('millis') + ' | unknown: ' + explainBuiltinFunction('nope')
    },
    {
      id: 'ln-challenge', label: 'Challenge tests', hint: 'runCodingChallengeTests',
      run: () => { const r = runCodingChallengeTests((n: number) => n * 2, [{ label: 'double 3', input: 3, expected: 6 }, { label: 'double 0', input: 0, expected: 1 }]); return r.passed + '/' + r.total + ' passed · first fail ' + (r.results.find((x) => !x.ok)?.label || 'none'); }
    },
    {
      id: 'ln-metrics', label: 'Solution metrics', hint: 'compareSolutionMetrics',
      run: () => { const m = compareSolutionMetrics('void setup(){ delay(500); }\nvoid loop(){}', 'const int L = 13;\nvoid setup(){}\nvoid loop(){ millis(); }'); return 'user ' + m.userLines + ' lines/' + m.userDelays + ' delays vs ref ' + m.refLines + '/' + m.refDelays; }
    },
    {
      id: 'ln-hints', label: 'Hint ladder', hint: 'HintLadder',
      run: () => { const h = new HintLadder(['Check wiring', 'Check polarity', 'Check resistor value']); h.revealNext(); h.revealNext(); return h.revealedCount() + ' revealed · next: ' + h.revealNext() + ' · again: ' + h.revealNext(); }
    },
    {
      id: 'ln-millis', label: 'Millis refactor', hint: 'suggestNonBlockingMillis',
      run: () => (suggestNonBlockingMillis('void loop(){ delay(250); }') || '(no delay)').split('\n').slice(0, 3).join(' / ')
    },
    {
      id: 'ln-pointerdiag', label: 'Pointer diagram', hint: 'formatPointerDiagram',
      run: () => formatPointerDiagram([{ name: 'x', address: 0x1F, value: '42' }, { name: 'p', address: 0x20, value: '0x1F', pointsTo: 'x' }]).map((r) => r.name + '@' + r.hexAddr + '=' + r.value).join(' · ')
    },
    {
      id: 'ln-handout', label: 'Workshop handout', hint: 'buildHandoutMarkdown',
      run: () => buildHandoutMarkdown('Blink Workshop', ['Arduino Uno', 'LED', '220Ω'], 'void setup() {}').split('\n').slice(0, 4).join(' / ')
    },
    {
      id: 'ln-prompts', label: 'Daily prompts list', hint: 'DAILY_PROMPTS',
      run: () => DAILY_PROMPTS.length + ' prompts · ' + DAILY_PROMPTS.map((p) => p.tag).join(',')
    },
    {
      id: 'ln-dailyprompt', label: 'Daily prompt', hint: 'getDailyPrompt',
      run: () => { const p = getDailyPrompt('2026-12-20'); return p.title + ' [' + p.tag + ']'; }
    },
    {
      id: 'ln-showcase', label: 'Showcase filter', hint: 'filterShowcaseByTag',
      run: () => filterShowcaseByTag([{ tags: ['led', 'pwm'], t: 'a' }, { tags: ['servo'], t: 'b' }], 'pwm').map((i) => i.t).join(',')
    },
    {
      id: 'cr-fontstack', label: 'Local Font Stack', hint: 'buildLocalFontStack',
      run: () => buildLocalFontStack('Inter', [400, 700])
    },
    {
      id: 'cr-hexcolor', label: 'RGB ↔ hex', hint: 'rgbToHexString · hexToRgbTuple',
      run: () => rgbToHexString(255, 128, 0) + ' → ' + JSON.stringify(hexToRgbTuple('#FF8000'))
    },
    {
      id: 'cr-anaglyph', label: 'Anaglyph pixel', hint: 'computeAnaglyphRgb',
      run: () => computeAnaglyphRgb([255, 0, 0], [0, 255, 255]).join(',')
    },
    {
      id: 'cr-patch', label: 'Bezier patch', hint: 'evalQuadraticBezierPatch',
      run: () => evalQuadraticBezierPatch([[[0, 0, 0], [0, 1, 0], [0, 2, 0]], [[1, 0, 0], [1, 1, 0], [1, 2, 0]], [[2, 0, 0], [2, 1, 0], [2, 2, 0]]], 0.5, 0.5).map((x) => x.toFixed(2)).join(',')
    },
    {
      id: 'cr-overlaykeys', label: 'Overlay keys', hint: 'SKETCH_CONTROL_OVERLAY_KEYS',
      run: () => SKETCH_CONTROL_OVERLAY_KEYS.slice(0, 3).map((k) => k.key + ':' + k.action).join(' · ')
    },
    {
      id: 'cr-dpad', label: 'Virtual D-pad', hint: 'VIRTUAL_DPAD_LAYOUT',
      run: () => VIRTUAL_DPAD_LAYOUT.map((d) => d.id + d.label).join(' ')
    },
    {
      id: 'cr-datafolder', label: 'Virtual data folder', hint: 'VirtualDataFolder',
      run: () => { const f = new VirtualDataFolder(); f.put('notes.txt', 'hi'); f.put('img.bin', new Uint8Array([1, 2])); const got = f.get('notes.txt'); f.remove('img.bin'); return f.list().join(',') + ' · notes=' + got; }
    },
    {
      id: 'cr-timeline', label: 'Animation timeline', hint: 'AnimationTimeline',
      run: () => { const t = new AnimationTimeline(120); t.seek(30); const s = t.step(); return 'frame ' + s + ' · ' + (t.progress01() * 100).toFixed(1) + '%'; }
    },
    {
      id: 'cr-barcode', label: 'Barcode SVG', hint: 'buildBarcodeSvg',
      run: () => { const s = buildBarcodeSvg('SR42'); return s.length + ' chars · ' + (s.match(/<rect/g) || []).length + ' rects'; }
    },
    {
      id: 'cr-pwamanifest', label: 'PWA manifest', hint: 'buildSketchPwaManifest',
      run: () => buildSketchPwaManifest('Blink Sketch').slice(0, 60) + '…'
    },
    {
      id: 'sh-texconfig', label: 'Texture config', hint: 'TEXTURE_CONFIG',
      run: () => TEXTURE_CONFIG.modes.join('/') + ' · ' + TEXTURE_CONFIG.wraps.join('/')
    },
    {
      id: 'sh-pingpong', label: 'Ping-pong buffers', hint: 'PingPongBufferState',
      run: () => { const p = new PingPongBufferState(); const a = p.readIndex + '→' + p.writeIndex; p.swap(); return a + ' · after swap ' + p.readIndex + '→' + p.writeIndex; }
    },
    {
      id: 'sh-sdf', label: 'SDF shapes', hint: 'sdfCircle2d · sdfBox2d',
      run: () => 'circle r5 @(3,4) = ' + sdfCircle2d(3, 4, 5).toFixed(2) + ' · box 10×6 @(7,4) = ' + sdfBox2d(7, 4, 10, 6).toFixed(2)
    },
    {
      id: 'sh-eq', label: 'Equalizer bars', hint: 'fftToEqualizerBars',
      run: () => fftToEqualizerBars([10, 20, 30, 40, 50, 60, 70, 80], 8).map((v) => v.toFixed(1)).join(',')
    },
    {
      id: 'sh-imu', label: 'IMU pitch/roll', hint: 'imuAccelToPitchRoll',
      run: () => { const flat = imuAccelToPitchRoll(0, 0, 9.8); const tilt = imuAccelToPitchRoll(4.9, 0, 8.5); return 'flat → pitch ' + flat.pitchDeg.toFixed(1) + '° roll ' + flat.rollDeg.toFixed(1) + '° · tilted pitch ' + tilt.pitchDeg.toFixed(1) + '°'; }
    },
    {
      id: 'sh-ultrasonic', label: 'Ultrasonic zoom', hint: 'ultrasonicToCameraZoom',
      run: () => [10, 60, 200].map((d) => d + 'cm→' + ultrasonicToCameraZoom(d).toFixed(1)).join(' · ')
    },
    {
      id: 'sh-msaa', label: 'MSAA presets', hint: 'MSAA_SAMPLE_PRESETS',
      run: () => MSAA_SAMPLE_PRESETS.join(', ') + ' samples'
    },
    {
      id: 'sh-volume', label: 'Volume slice', hint: 'sliceScalarVolume',
      run: () => sliceScalarVolume((x, y, z) => x + y + z, 4, 1).join(',')
    },
    {
      id: 'sh-motion', label: 'Motion vector', hint: 'estimateMotionVector',
      run: () => { const w = 4, h = 4; const prev = Array(w * h).fill(0); const curr = Array(w * h).fill(0); prev[2 * 4 + 1] = 1; curr[2 * 4 + 2] = 1; const mv = estimateMotionVector(prev, curr, w, h, 1); return 'shift → dx ' + mv.dx + ' dy ' + mv.dy; }
    },
    {
      id: 'sh-muxaudio', label: 'Canvas audio mux', hint: 'canMuxCanvasAudio',
      run: () => String(canMuxCanvasAudio()) + ' (MediaStream/MediaRecorder available)'
    },
    {
      id: 'bb-striptracks', label: 'Stripboard tracks', hint: 'generateStripboardTracks',
      run: () => { const t = generateStripboardTracks(10, 20); return t.length + ' strips · last y ' + (t[9]?.yMm ?? 0) + ' mm · width ' + (t[0]?.xEndMm ?? 0) + ' mm'; }
    },
    {
      id: 'bb-perfpads', label: 'Perfboard pads', hint: 'generatePerfboardPads',
      run: () => { const pads = generatePerfboardPads(5, 8); const last = pads[pads.length - 1]; return pads.length + ' pads · last row' + (last?.row ?? 0) + ' col' + (last?.col ?? 0) + ' @' + (last?.xMm ?? 0) + ',' + (last?.yMm ?? 0); }
    },
    {
      id: 'bb-trackcuts', label: 'Track cuts', hint: 'StripboardTrackCuts',
      run: () => { const c = new StripboardTrackCuts(); c.toggle(2, 5); c.toggle(2, 9); const has = c.isCut(2, 5); return c.list().length + ' cuts · has(2,5) ' + has + ' · un-cut → ' + c.toggle(2, 5); }
    },
    {
      id: 'bb-wireorder', label: 'Wire layer order', hint: 'getWireLayerOrder',
      run: () => getWireLayerOrder(true).join('>') + ' · ' + getWireLayerOrder(false).join('>')
    },
    {
      id: 'bb-ribbon', label: 'Ribbon offsets', hint: 'buildRibbonCableOffsets',
      run: () => buildRibbonCableOffsets(5, 4).join(',')
    },
    {
      id: 'bb-twisted', label: 'Twisted pair', hint: 'twistedPairPaths',
      run: () => { const p = twistedPairPaths(0, 0, 40, 0); return 'wireA ' + p.wireA.split(' ').slice(0, 8).join(' ') + '… · wireB ' + p.wireB.length + ' chars'; }
    },
    {
      id: 'bb-locks', label: 'Component locks', hint: 'ComponentLockRegistry',
      run: () => { const l = new ComponentLockRegistry(); l.lock('U1'); const off = l.toggle('U1'); const on = l.toggle('U1'); return 'toggle off ' + off + ' · toggle on ' + on + ' · locked ' + l.isLocked('U1'); }
    },
    {
      id: 'bb-groups', label: 'Component groups', hint: 'ComponentGroupRegistry',
      run: () => { const g = new ComponentGroupRegistry(); g.createGroup('LEDs', ['D1', 'D2']); const grp = g.groupOf('D1'); const members = g.membersOf('LEDs').join(','); g.ungroup('LEDs'); return grp + ' · members ' + members + ' · after ungroup ' + g.groupOf('D1'); }
    },
    {
      id: 'bb-rotate', label: 'Rotate point', hint: 'rotatePointArbitrary',
      run: () => { const p = rotatePointArbitrary({ x: 1, y: 0 }, { x: 0, y: 0 }, 90); return '(' + p.x + ', ' + p.y + ') rotated 90°'; }
    },
    {
      id: 'bb-ledhex', label: 'LED colors', hint: 'LED_COLOR_HEX',
      run: () => Object.entries(LED_COLOR_HEX).slice(0, 4).map(([k, v]) => k + '=' + v).join(' · ')
    },
    {
      id: 'bv-flipx', label: 'Flip X', hint: 'flipBreadboardX',
      run: () => 'x 10 on 100-wide: ' + flipBreadboardX(10, 100, true) + ' · unflipped: ' + flipBreadboardX(10, 100, false)
    },
    {
      id: 'bv-misaligned', label: 'Misaligned IC legs', hint: 'detectMisalignedIcLegs',
      run: () => detectMisalignedIcLegs([0, 10, 20.5, 31, 40, 55], 10, 1.5).join(',') + ' flagged'
    },
    {
      id: 'bv-railholes', label: 'Rail holes', hint: 'getConnectedRailHoles',
      run: () => getConnectedRailHoles('+', 'top', 5).join(',')
    },
    {
      id: 'bv-ratsnest', label: 'Breadboard ratsnest', hint: 'filterBreadboardRatsnest',
      run: () => filterBreadboardRatsnest(['a', 'b'], false).length + ' shown when hidden · ' + filterBreadboardRatsnest(['a', 'b'], true).length + ' when visible'
    },
    {
      id: 'bv-daisychain', label: 'Daisy-chain rails', hint: 'daisyChainPowerRails',
      run: () => daisyChainPowerRails('bb1', 'bb2').map((x) => x.from + '→' + x.to + '(' + x.net + ')').join(' · ')
    },
    {
      id: 'bv-busentry', label: 'Bus entry SVG', hint: 'busEntryTapSvg',
      run: () => busEntryTapSvg(10, 20, 'up', 6)
    },
    {
      id: 'bv-splitic', label: 'Split multi-unit IC', hint: 'splitMultiUnitIc',
      run: () => splitMultiUnitIc('U1', 2, 8).map((u) => u.unitRef + '(' + u.pinCount + 'p)').join(',')
    },
    {
      id: 'bv-dimension', label: 'Dimension callout', hint: 'dimensionCalloutSvg',
      run: () => dimensionCalloutSvg(10, 60, 30, '50 mm').slice(0, 60) + '…'
    },
    {
      id: 'bv-propstable', label: 'Properties rows', hint: 'buildPropertiesTableRows',
      run: () => buildPropertiesTableRows([{ id: 'u1', slug: 'ne555', k: 'U1', params: { ohms: 1000 } }, { id: 'r1', slug: 'resistor', k: 'r1' }]).map((r) => r.ref + ':' + r.value).join(' · ')
    },
    {
      id: 'bv-dnp', label: 'DNP overlay', hint: 'renderDnpCrossOverlaySvg',
      run: () => renderDnpCrossOverlaySvg(0, 0, 10, 6).slice(0, 50) + '…'
    },
    {
      id: 'cl-comments', label: 'Comment threads', hint: 'CommentThreadStore',
      run: () => { const cs = new CommentThreadStore(); const a = cs.add('D1', 'Ada', 'Polarity?'); cs.add('D1', 'Ben', 'Check anode'); cs.resolve(a.id); const list = cs.forTarget('D1'); return list.length + ' comments · first resolved ' + (list[0]?.resolved ?? false); }
    },
    {
      id: 'cl-rubric', label: 'Rubric grade', hint: 'gradeRubric',
      run: () => { const r = gradeRubric([{ id: 'wiring', label: 'Wiring', maxPoints: 5, passed: true }, { id: 'code', label: 'Code', maxPoints: 5, passed: false }]); return r.score + '/' + r.maxScore + ' = ' + r.percent + '%'; }
    },
    {
      id: 'cl-metadata', label: 'Project metadata', hint: 'createProjectMetadata',
      run: () => { const m = createProjectMetadata({ title: ' Blink ', tags: [' LED ', 'led', ''] }); return m.title + ' · ' + m.license + ' · tags ' + m.tags.join(','); }
    },
    {
      id: 'cl-roles', label: 'Role permissions', hint: 'hasRolePermission',
      run: () => (['viewer', 'editor', 'owner'] as const).map((r) => r + ' edit:' + hasRolePermission(r, 'edit')).join(' · ')
    },
    {
      id: 'cl-undotree', label: 'Branching undo tree', hint: 'UndoTree',
      run: () => { const u = new UndoTree('start'); u.push('a'); u.push('b'); const back = u.undo(); const redo = u.redo(); return 'size ' + u.size() + ' · undo ' + back + ' · redo ' + redo + ' · current ' + u.current(); }
    },
    {
      id: 'cl-remapper', label: 'Shortcut remapper', hint: 'ShortcutRemapper',
      run: () => { const r = new ShortcutRemapper('vscode'); r.rebind('wire', 'Ctrl+Shift+W'); return 'preset vscode wire ' + r.get('wire') + ' · find ' + r.get('find'); }
    },
    {
      id: 'cl-sharemeta', label: 'Share link meta', hint: 'buildShareLinkMeta',
      run: () => { const m = buildShareLinkMeta('https://s.app/#s=abc', { ttlHours: 1 }); return m.readOnly + ' · expires ' + (m.expiresAtIso ? 'yes' : 'never'); }
    },
    {
      id: 'cl-fork', label: 'Fork snapshot', hint: 'forkProjectSnapshot',
      run: () => { const f = forkProjectSnapshot({ id: 'p1', title: 'Blink' }, 'p2', 'Ada'); return f.id + ' “' + f.title + '” forked from ' + f.forkedFrom; }
    },
    {
      id: 'cl-blinktest', label: 'Blink testbench', hint: 'evaluateBlinkTestbench',
      run: () => { const samples = Array.from({ length: 40 }, (_, i) => i % 10 < 5); const r = evaluateBlinkTestbench(samples, 100, 10); return (r.passed ? 'PASS' : 'FAIL') + ' · measured ' + r.measuredHz + ' Hz vs target ' + r.targetHz; }
    },
    {
      id: 'cl-templates', label: 'Project templates', hint: 'PROJECT_TEMPLATES_META',
      run: () => PROJECT_TEMPLATES_META.map((t) => t.title + '(' + t.category + ')').join(' · ')
    },
    {
      id: 'cl-cmdpalette', label: 'Command palette filter', hint: 'filterCommandPalette',
      run: () => filterCommandPalette([{ label: 'Run sketch', keywords: ['sim'] }, { label: 'Export Gerber', keywords: ['pcb'] }, { label: 'New file' }], 'pcb').map((c) => c.label).join(',')
    },
    {
      id: 'cl-tui', label: 'i18n labels', hint: 'tUi',
      run: () => tUi('run') + ' / ' + tUi('run', 'de') + ' / ' + tUi('run', 'ja') + ' / ' + tUi('nope')
    },
    {
      id: 'cl-localnum', label: 'Localized numbers', hint: 'formatLocalizedNumber',
      run: () => formatLocalizedNumber(1234.5678) + ' · ' + formatLocalizedNumber(1234.5678, 'de-DE')
    },
    {
      id: 'cs-timeline', label: 'Snapshot timeline', hint: 'SnapshotTimeline',
      run: () => { const t = new SnapshotTimeline<{ code: string }>(); const id = t.commit('first', { code: 'v1' }); t.commit('second', { code: 'v2' }); const first = t.get(id); return t.list().length + ' commits · first data ' + (first ? first.code : 'null'); }
    },
    {
      id: 'cs-branching', label: 'Branching store', hint: 'BranchingCircuitStore',
      run: () => { const b = new BranchingCircuitStore<{ v: number }>({ v: 1 }); b.fork('experiment'); const data = b.switchTo('experiment'); return b.list().join(',') + ' · active ' + b.active + ' · v ' + (data ? data.v : 'null'); }
    },
    {
      id: 'cs-crashrecovery', label: 'Crash recovery', hint: 'CrashRecoveryBuffer',
      run: () => { const c = new CrashRecoveryBuffer<{ n: number }>(); c.write({ n: 1 }); const rec = c.recover(); c.clear(); return 'recovered ' + JSON.stringify(rec) + ' · pending after clear ' + c.hasPending(); }
    },
    {
      id: 'cs-tutorialrec', label: 'Tutorial recorder', hint: 'TutorialRecorder',
      run: () => { const r = new TutorialRecorder(); r.record('click', 'Run button'); r.record('type', 'delay(100)'); return r.list().map((x) => x.order + ':' + x.action).join(' · '); }
    },
    {
      id: 'cs-wiringchecklist', label: 'Wiring checklist', hint: 'verifyWiringChecklist',
      run: () => { const req = [{ a: 'D9', b: 'R1.1', label: 'LED resistor' }, { a: 'GND', b: 'R2.2', label: 'Ground' }]; const actual = [{ from: 'R1.1', to: 'D9' }]; return verifyWiringChecklist(req, actual).map((c) => c.label + ':' + c.done).join(' · '); }
    },
    {
      id: 'cs-undoserialize', label: 'Serialize undo', hint: 'serializeUndoHistory',
      run: () => serializeUndoHistory([1, 2, 3], 2)
    },
    {
      id: 'vr-photooverlay', label: 'Photo overlay', hint: 'createPhotoOverlayTransform',
      run: () => JSON.stringify(createPhotoOverlayTransform({ opacity: 0.7, scale: 1.5 }))
    },
    {
      id: 'vr-bendpoint', label: 'Wire bendpoint', hint: 'updateWireBendpoint',
      run: () => updateWireBendpoint([{ x: 0, y: 0 }, { x: 10, y: 10 }], 1, { x: 5, y: 5 }).map((p) => p.x + ',' + p.y).join(' → ')
    },
    {
      id: 'vr-symbolstd', label: 'Symbol standard', hint: 'getSymbolStandardStyle',
      run: () => { const iec = getSymbolStandardStyle('iec'); const ieee = getSymbolStandardStyle('ieee'); return iec.standard + ' → ' + iec.resistorShape + ' · ' + ieee.standard + ' → ' + ieee.resistorShape; }
    },
    {
      id: 'vr-crossprobe', label: 'Cross-probe', hint: 'CrossProbeSelection',
      run: () => { const cp = new CrossProbeSelection(); cp.selectComponent('U1'); const a = cp.componentId; cp.selectNet('N1'); return a + ' → net ' + cp.netName + ' (component ' + cp.componentId + ')'; }
    },
    {
      id: 'vr-groundpour', label: 'Ground pour', hint: 'buildGroundPourRect',
      run: () => { const g = buildGroundPourRect('F.Cu', 20, 10); const v1 = g.vertices[1]; return g.layer + ' ' + g.net + ' · ' + g.vertices.length + ' vertices · second ' + (v1?.x ?? 0) + ',' + (v1?.y ?? 0); }
    },
    {
      id: 'vr-silkclip', label: 'Silk clip', hint: 'clipSilkscreenFromPads',
      run: () => { const kept = clipSilkscreenFromPads([{ x: 0, y: 0, t: 'R1' }, { x: 5, y: 5, t: 'R2' }], [{ x: 0, y: 0, radiusMm: 1 }], 0.2); return kept.length + ' kept · ' + kept.map((k) => k.t).join(','); }
    },
    {
      id: 'vr-silkstyle', label: 'Silk text style', hint: 'createSilkscreenTextStyle',
      run: () => { const s = createSilkscreenTextStyle({ fontSizeMm: 5, rotationDeg: 90 }); return s.fontSizeMm + ' mm · rot ' + s.rotationDeg + '° · stroke ' + s.strokeWeightMm; }
    },
    {
      id: 'vr-opampdyn', label: 'Op-amp limits', hint: 'solveOpAmpDynamicLimits',
      run: () => { const r = solveOpAmpDynamicLimits(100, 1e6, 10000, 0.5); return 'max gain ' + r.maxClosedLoopGain + ' · effective ' + r.effectiveGain + ' · max sine ' + r.maxSineAmpV + ' V'; }
    },
    {
      id: 'vr-scopescales', label: 'Scope scale presets', hint: 'SCOPE_SCALE_PRESETS',
      run: () => 'time/div ' + SCOPE_SCALE_PRESETS.timeMsPerDiv.length + ' steps · volts/div ' + SCOPE_SCALE_PRESETS.voltsPerDiv.join('/')
    },
    {
      id: 'vr-dotvelocity', label: 'Current dot speed', hint: 'currentDotVelocityPxPerSec',
      run: () => [100, -250].map((i) => i + 'mA → ' + currentDotVelocityPxPerSec(i) + ' px/s').join(' · ') + ' · electron ' + currentDotVelocityPxPerSec(100, true)
    },
    {
      id: 'dg-warnpolicy', label: 'Warning policy', hint: 'applyWarningPolicy',
      run: () => applyWarningPolicy([{ severity: 'warning', message: 'unused var' }, { severity: 'error', message: 'syntax' }], { wError: true }).map((d) => d.severity + ':' + d.message).join(' · ')
    },
    {
      id: 'dg-asserts', label: 'Assertions', hint: 'assertEqual · assertNear',
      run: () => { const a = assertEqual(2, 2); const b = assertNear(1.0004, 1, 0.001); const c = assertEqual(1, 2); return [a, b, c].map((r) => (r.pass ? 'pass' : 'fail: ' + r.message)).join(' · '); }
    },
    {
      id: 'dg-cyclecounter', label: 'Cycle counter', hint: 'CycleCounter',
      run: () => { const c = new CycleCounter(); c.tick(10); c.tick(5); const last = c.endLoop(); return 'current ' + c.current + ' · last loop ' + last; }
    },
    {
      id: 'dg-coverage', label: 'Line coverage', hint: 'LineCoverageTracker',
      run: () => { const t = new LineCoverageTracker(); [3, 3, 7].forEach((l) => t.mark(l)); return 'lines ' + t.executedLines().join(',') + ' · L3 hits ' + t.count(3); }
    },
    {
      id: 'dg-recursion', label: 'Recursion guard', hint: 'RecursionGuard',
      run: () => { const g = new RecursionGuard(4); try { for (let i = 0; i < 6; i++) g.enter('fib'); } catch (e) { return 'depth ' + g.currentDepth + ' → threw: ' + (e as Error).message.slice(0, 40); } return 'no guard trigger'; }
    },
    {
      id: 'dg-safearray', label: 'Safe array', hint: 'safeArrayAt',
      run: () => { const a = [10, 20, 30]; const ok = safeArrayAt(a, 1, 'a'); try { safeArrayAt(a, 9, 'a'); } catch (e) { return 'a[1] = ' + ok + ' · a[9] threw: ' + (e as Error).message; } return ''; }
    },
    {
      id: 'dg-safeintdiv', label: 'Safe integer div', hint: 'safeIntDiv',
      run: () => safeIntDiv(7, 2) + ' · ' + safeIntDiv(-7, 2) + ' · ' + (() => { try { safeIntDiv(1, 0); } catch (e) { return 'div0 → ' + (e as Error).message; } return ''; })()
    },
    {
      id: 'dg-watchdog', label: 'Watchdog', hint: 'WatchdogTimer',
      run: () => { const w = new WatchdogTimer(50); w.pet(100); return 'expired @120 ' + w.expired(120) + ' · @200 ' + w.expired(200); }
    },
    {
      id: 'su-console', label: 'Sketch console', hint: 'SketchConsole',
      run: () => { const c = new SketchConsole(3); c.print('he'); c.println('llo'); c.println('warn', 'warn'); c.println('e', 'error'); c.println('x'); const en = c.getEntries(); return en.length + ' entries · first “' + (en[0]?.text ?? '') + '” · last “' + (en[en.length - 1]?.text ?? '') + '”'; }
    },
    {
      id: 'su-table', label: 'Console table', hint: 'formatConsoleTable',
      run: () => formatConsoleTable([{ pin: 'D9', v: 5 }, { pin: 'A0', v: 2.5 }]).split('\n').slice(0, 3).join(' / ')
    },
    {
      id: 'su-frameprofiler', label: 'Frame profiler', hint: 'FrameProfiler',
      run: () => { const f = new FrameProfiler(); f.record(1.5, 2.5); f.record(2, 3); const s = f.summary(); return 'avg ' + s.avgTotalMs.toFixed(2) + ' ms · max ' + s.maxTotalMs + ' · ~' + s.estFps.toFixed(0) + ' fps'; }
    },
    {
      id: 'su-heap', label: 'Heap snapshot', hint: 'getHeapSnapshot',
      run: () => { const h = getHeapSnapshot(); return h ? h.usedMB + ' / ' + h.limitMB + ' MB used' : 'performance.memory not exposed'; }
    },
    {
      id: 'ih-histogram', label: 'Image histogram', hint: 'computeImageHistogram',
      run: () => { const h = computeImageHistogram(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255])); return 'red 255 → ' + h.r[255] + ' · green 255 → ' + h.g[255] + ' · luma 0 → ' + h.luma[0]; }
    },
    {
      id: 'ih-foldranges', label: 'Fold ranges', hint: 'findFoldableRanges',
      run: () => findFoldableRanges('void setup() {\n  int x = 1;\n}\nvoid loop() {\n}\n').map(([a, b]) => a + '-' + b).join(', ')
    },
    {
      id: 'ih-rainbow', label: 'Rainbow brackets', hint: 'rainbowBracketDepths',
      run: () => rainbowBracketDepths('if ((a)) { b; }').map((bk) => bk.char + bk.colorIdx).join(' ')
    },
    {
      id: 'ih-colorblind', label: 'Color-blind sim', hint: 'simulateColorBlind',
      run: () => 'red → deuteranopia ' + simulateColorBlind(255, 0, 0, 'deuteranopia').join(',') + ' · protanopia ' + simulateColorBlind(255, 0, 0, 'protanopia').join(',')
    },
    {
      id: 'ip-columnsel', label: 'Column selection', hint: 'extractColumnSelection',
      run: () => extractColumnSelection('abcd\nefgh\nijkl', 1, 3, 1, 3).join(' | ')
    },
    {
      id: 'ip-p5hooks', label: 'p5 lifecycle hooks', hint: 'P5_LIFECYCLE_HOOKS',
      run: () => P5_LIFECYCLE_HOOKS.join(', ')
    },
    {
      id: 'st-colorcentroid', label: 'Color centroid', hint: 'findColorCentroid',
      run: () => { const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 255]); const c = findColorCentroid(data, 2, 2, [255, 0, 0], 60); return c ? 'centroid ' + c.x + ',' + c.y + ' (' + c.count + ' px)' : 'none'; }
    },
    {
      id: 'st-pointerlock', label: 'Pointer lock', hint: 'requestCanvasPointerLock',
      run: () => { const cv = document.createElement('canvas'); try { requestCanvasPointerLock(cv); return 'requested (needs a user gesture and an attached canvas)'; } catch { return 'blocked without user gesture'; } }
    },
    {
      id: 'st-cursor', label: 'Canvas cursor', hint: 'setCanvasCursor',
      run: () => { const cv = document.createElement('canvas'); setCanvasCursor(cv, 'CROSS'); const a = cv.style.cursor; setCanvasCursor(cv, 'NONE'); return a + ' → ' + cv.style.cursor; }
    },
    {
      id: 'sh-b64', label: 'Base64url bytes', hint: 'b64urlEncodeBytes · b64urlDecodeBytes',
      run: () => { const bytes = new Uint8Array([72, 105, 255]); const enc = b64urlEncodeBytes(bytes); const dec = b64urlDecodeBytes(enc); return enc + ' → ' + Array.from(dec).join(','); }
    },
    {
      id: 'cam-worldscreen', label: 'World → screen', hint: 'worldToScreen',
      run: () => worldToScreen(100, 50, { x: 10, y: 5, k: 2 }).join(',')
    },
    {
      id: 'const-caticon', label: 'Category icon', hint: 'catIcon',
      run: () => catIcon('Sensors').join(' ') + ' · unknown ' + catIcon('???').join(' ')
    },
    {
      id: 'idb-get', label: 'IndexedDB get', hint: 'idbGet',
      run: async () => { await idbSet('schemarick:lab-demo', { n: 7 }); const v = await idbGet<{ n: number }>('schemarick:lab-demo'); return 'read back ' + JSON.stringify(v); }
    },
    {
      id: 'sw-logicsummary', label: 'Logic summary', hint: 'summarizeLogicChannels',
      run: () => { const s = summarizeLogicChannels([[0, 1, 1, 0, 1], [1, 0, 1, 0, 0]]); return 'hint ' + s.protocolHint + ' · ' + JSON.stringify(s).slice(0, 70); }
    },
    {
      id: 'headless-suite', label: 'Headless determinism suite', hint: 'runHeadlessShimSuite',
      run: () => { const results = runHeadlessShimSuite(); return results.length + ' sims · ' + results.filter((r) => r.ok).length + ' ok · fingerprint ' + shimSuiteFingerprint(results); }
    }
  ];

  return (
    <section className="glass calc-card">
      <div className="calc-head">
        <div className="calc-title">
          <span className="calc-ic" style={{ color: '#BF5AF2' }}><Icon name="layers" size={16} /></span>
          <div><h3>Virtual Peripherals</h3><span className="calc-formula">built-in library shims · run each demo</span></div>
        </div>
      </div>
      <div className="shim-list">
        {demos.map((d) => (
          <div key={d.id} className="shim-row">
            <div className="shim-main">
              <b>{d.label}</b>
              <span className="shim-hint mono">{d.hint}</span>
              {out[d.id] && <span className="shim-out mono">{out[d.id]}</span>}
            </div>
            {d.id === 'ping' && (
              <input className="txt-in mono shim-in" type="number" aria-label="Distance in cm" value={pingCm} onChange={(e: ChangeEvent<HTMLInputElement>) => setPingCm(e.target.value)} />
            )}
            {d.id === 'ads' && (
              <input className="txt-in mono shim-in" type="number" step="0.1" aria-label="Voltage for ADS1115" value={adsV} onChange={(e: ChangeEvent<HTMLInputElement>) => setAdsV(e.target.value)} />
            )}
            <button type="button" className="btn btn-sm" disabled={busy === d.id} onClick={() => run(d.id, d.run)}>{busy === d.id ? '…' : 'Run'}</button>
          </div>
        ))}
      </div>
      <p className="calc-note">Each demo instantiates the same shim classes the sketch runtime uses for virtual sensors, displays and radios.</p>
    </section>
  );
}

/**
 * Documented limits of the shims shown in this lab (also surfaced as compile
 * warnings by `shimCompileWarnings()` in library-shims.ts):
 * - I2C/SPI/1-Wire are simulated at the protocol level; real bus capacitance,
 *   clock stretching and interrupt latency are not modeled.
 * - Wi-Fi/TCP/TLS are intentionally absent: PubSubClient records publishes but
 *   never opens a socket; use the WebSocket relay for real networking.
 * - Preferences/NVS is in-memory only (no flash wear or power-loss persistence).
 * - Servo/Timer PWM conflicts are reported, but analogWrite timers are not fully simulated.
 * - Display shims record draw calls; they do not render pixel-perfect hardware timing.
 */
export const SHIM_LAB_COMPAT_NOTES = [
  { area: 'I2C/SPI/1-Wire', level: 'simulated-only', note: 'Protocol-level simulation; no bus capacitance, clock stretching or interrupt latency.' },
  { area: 'Wi-Fi/TCP/TLS', level: 'unsupported', note: 'No real sockets; PubSubClient only records publishes. Use the WebSocket relay.' },
  { area: 'Preferences/NVS', level: 'simulated-only', note: 'In-memory store without flash wear or power-loss persistence.' },
  { area: 'Servo/PWM', level: 'partial', note: 'Timer conflicts are reported; PWM timers are not fully simulated.' },
  { area: 'Displays', level: 'partial', note: 'Draw calls are recorded, not rendered with hardware timing.' }
] as const;
