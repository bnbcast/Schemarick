/* Lightweight types and defaults for the PCB Photo/3D viewers.
 * Kept separate from PcbPhotoAnd3DView.tsx so panels can initialize their
 * state without statically importing the heavy viewer module (0732). */

export type PhotoBoardColor = 'Blue' | 'Green' | 'Red' | 'Black' | 'White' | 'Purple' | 'Yellow';
export type PhotoSurfaceFinish = 'Gold' | 'Silver';

/** DRC cross-probe overlay shared with the Industrial Console and 2D PCB canvas (0375). */
export interface PcbProbeOverlay {
  refs: string[];
  point: { x: number; y: number } | null;
  label: string;
}

export interface PhotoViewSettings {
  background: string;
  units: 'mm' | 'mil' | 'inch';
  gridVisible: boolean;
  gridStyle: 'Line' | 'Dot';
  gridSizeMm: number;
  boardSide: 'Top' | 'Bottom';
  silkScreen: boolean;
  boardColor: PhotoBoardColor;
  surfaceFinish: PhotoSurfaceFinish;
}

export interface View3DLayerFlags {
  model3d: boolean;
  topSilk: boolean;
  topSolderMask: boolean;
  topPasteMask: boolean;
  topLayer: boolean;
  substrate1: boolean;
  bottomLayer: boolean;
  bottomPasteMask: boolean;
  bottomSolderMask: boolean;
  bottomSilk: boolean;
}

export interface View3DSettings {
  units: 'mm' | 'mil' | 'inch';
  background: string;
  boardThicknessMm: number;
  layerDistanceMm: number;
  boardColor: PhotoBoardColor;
  surfaceFinish: PhotoSurfaceFinish;
  layers: View3DLayerFlags;
}

export const DEFAULT_PHOTO_SETTINGS: PhotoViewSettings = {
  background: '#000000',
  units: 'mm',
  gridVisible: true,
  gridStyle: 'Line',
  gridSizeMm: 2,
  boardSide: 'Top',
  silkScreen: true,
  boardColor: 'Blue',
  surfaceFinish: 'Gold'
};

export const DEFAULT_3D_SETTINGS: View3DSettings = {
  units: 'mm',
  background: '#808080',
  boardThicknessMm: 1.6,
  layerDistanceMm: 0,
  boardColor: 'Blue',
  surfaceFinish: 'Gold',
  layers: {
    model3d: true,
    topSilk: true,
    topSolderMask: true,
    topPasteMask: true,
    topLayer: true,
    substrate1: true,
    bottomLayer: true,
    bottomPasteMask: true,
    bottomSolderMask: true,
    bottomSilk: true
  }
};
