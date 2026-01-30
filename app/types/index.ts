// Photo Booth PoC Type Definitions

export type AppState = 
  | 'BOOT'           // Loading models
  | 'READY'          // Preview running
  | 'NAV_COOLDOWN'   // After navigation, brief cooldown
  | 'HOLD_TO_START'  // User holding hand in center
  | 'COUNTDOWN'      // 3...2...1 countdown
  | 'CAPTURED'       // Photo captured, showing result
  | 'ERROR';         // No camera permission, etc.

export interface HandDetection {
  bbox: [number, number, number, number]; // [x, y, width, height]
  class: number;
  label: string;
  score: number;
}

export interface GestureState {
  isHandPresent: boolean;
  handCenter: { x: number; y: number } | null;
  handArea: number;
  isInLeftZone: boolean;
  isInRightZone: boolean;
  isInCenterZone: boolean;
  holdProgress: number; // 0 to 1
  lastMotion: number;
}

export interface FrameOption {
  id: string;
  name: string;
  src: string; // Path to PNG with transparent center
}

export interface BackgroundOption {
  id: string;
  name: string;
  src: string; // Path to background image
  color?: string; // Fallback color
}

export interface PhotoBoothConfig {
  // Gesture timing
  navDebounceMs: number;
  holdDurationMs: number;
  countdownSeconds: number;
  
  // Zone thresholds (percentage of screen width)
  leftZoneThreshold: number;  // 0.3 = left 30%
  rightZoneThreshold: number; // 0.7 = right 70%+ is right zone
  
  // Hold detection
  holdStabilityThreshold: number; // Max movement allowed during hold
  
  // Performance
  targetFps: number;
}

export const DEFAULT_CONFIG: PhotoBoothConfig = {
  navDebounceMs: 800,
  holdDurationMs: 5000,
  countdownSeconds: 3,
  leftZoneThreshold: 0.3,
  rightZoneThreshold: 0.7,
  holdStabilityThreshold: 30, // pixels
  targetFps: 30,
};
