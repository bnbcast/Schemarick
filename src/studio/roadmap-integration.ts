/* Unified integration barrel exporting all 7 roadmap batch modules and runtime capabilities. */
import { isWebGpuAvailable } from './batch4-collab-webgl-extras.ts';
import { isBarcodeDetectorSupported } from './batch5-bridge-ide-extras.ts';
import {
  detectTauriRuntime,
  supportsOffscreenCanvas,
  supportsSharedArrayBufferWasm,
  selectCircuitRendererMode,
  CI_QUALITY_GATES,
  SIM_CORE_RELEASE_META
} from './batch7-platform-perf-extras.ts';

export * from './batch1-eda-extras.ts';
export * from './batch2-parts-sim-extras.ts';
export * from './batch3-viewer3d-extras.ts';
export * from './batch4-collab-webgl-extras.ts';
export * from './batch5-bridge-ide-extras.ts';
export * from './batch6-libs-gallery-extras.ts';
export * from './batch7-platform-perf-extras.ts';

export interface StudioRuntimeCapabilities {
  tauriDesktop: boolean;
  webGpu: boolean;
  offscreenCanvas: boolean;
  sharedArrayBufferWasm: boolean;
  barcodeDetector: boolean;
  recommendedRenderer: 'svg' | 'canvas2d';
  ciGates: typeof CI_QUALITY_GATES;
  simCoreMeta: typeof SIM_CORE_RELEASE_META;
}

/** Detect active browser/desktop capabilities and recommended rendering mode for the current circuit size. */
export function getStudioCapabilities(partCount = 0): StudioRuntimeCapabilities {
  return {
    tauriDesktop: detectTauriRuntime(),
    webGpu: isWebGpuAvailable(),
    offscreenCanvas: supportsOffscreenCanvas(),
    sharedArrayBufferWasm: supportsSharedArrayBufferWasm(),
    barcodeDetector: isBarcodeDetectorSupported(),
    recommendedRenderer: selectCircuitRendererMode(partCount),
    ciGates: CI_QUALITY_GATES,
    simCoreMeta: SIM_CORE_RELEASE_META
  };
}
