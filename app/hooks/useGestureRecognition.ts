'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { GestureState, HandDetection, DEFAULT_CONFIG, PhotoBoothConfig } from '../types';

interface UseGestureRecognitionResult {
  gestureState: GestureState;
  processDetections: (detections: HandDetection[], canvasWidth: number) => void;
  onNavigateLeft: (callback: () => void) => void;
  onNavigateRight: (callback: () => void) => void;
  onHoldComplete: (callback: () => void) => void;
  resetHold: () => void;
}

export function useGestureRecognition(
  config: PhotoBoothConfig = DEFAULT_CONFIG
): UseGestureRecognitionResult {
  const [gestureState, setGestureState] = useState<GestureState>({
    isHandPresent: false,
    handCenter: null,
    handArea: 0,
    isInLeftZone: false,
    isInRightZone: false,
    isInCenterZone: false,
    holdProgress: 0,
    lastMotion: 0,
  });

  // Callbacks
  const onNavigateLeftRef = useRef<(() => void) | null>(null);
  const onNavigateRightRef = useRef<(() => void) | null>(null);
  const onHoldCompleteRef = useRef<(() => void) | null>(null);

  // Timing refs
  const lastNavTimeRef = useRef<number>(0);
  const holdStartTimeRef = useRef<number | null>(null);
  const lastHandCenterRef = useRef<{ x: number; y: number } | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);

  const onNavigateLeft = useCallback((callback: () => void) => {
    onNavigateLeftRef.current = callback;
  }, []);

  const onNavigateRight = useCallback((callback: () => void) => {
    onNavigateRightRef.current = callback;
  }, []);

  const onHoldComplete = useCallback((callback: () => void) => {
    onHoldCompleteRef.current = callback;
  }, []);

  const resetHold = useCallback(() => {
    holdStartTimeRef.current = null;
    holdTriggeredRef.current = false;
    setGestureState(prev => ({ ...prev, holdProgress: 0 }));
  }, []);

  const processDetections = useCallback((
    detections: HandDetection[],
    canvasWidth: number
  ) => {
    const now = Date.now();
    
    // Find the most prominent hand (largest bounding box)
    let bestHand: HandDetection | null = null;
    let maxArea = 0;
    
    for (const detection of detections) {
      // Filter for hand-like detections
      if (detection.label === 'open' || detection.label === 'closed' || 
          detection.label === 'point' || detection.label === 'pinch' ||
          detection.label === 'face') {
        // Skip face detections
        if (detection.label === 'face') continue;
        
        const area = detection.bbox[2] * detection.bbox[3];
        if (area > maxArea) {
          maxArea = area;
          bestHand = detection;
        }
      }
    }

    if (!bestHand) {
      // No hand detected
      holdStartTimeRef.current = null;
      setGestureState({
        isHandPresent: false,
        handCenter: null,
        handArea: 0,
        isInLeftZone: false,
        isInRightZone: false,
        isInCenterZone: false,
        holdProgress: 0,
        lastMotion: 0,
      });
      return;
    }

    // Calculate hand center (bbox is [x, y, width, height])
    const centerX = bestHand.bbox[0] + bestHand.bbox[2] / 2;
    const centerY = bestHand.bbox[1] + bestHand.bbox[3] / 2;
    const handArea = bestHand.bbox[2] * bestHand.bbox[3];

    // Calculate normalized position (0-1)
    const normalizedX = centerX / canvasWidth;

    // Determine zones
    const isInLeftZone = normalizedX < config.leftZoneThreshold;
    const isInRightZone = normalizedX > config.rightZoneThreshold;
    const isInCenterZone = !isInLeftZone && !isInRightZone;

    // Calculate motion from last position
    let motion = 0;
    if (lastHandCenterRef.current) {
      const dx = centerX - lastHandCenterRef.current.x;
      const dy = centerY - lastHandCenterRef.current.y;
      motion = Math.sqrt(dx * dx + dy * dy);
    }
    lastHandCenterRef.current = { x: centerX, y: centerY };

    // Handle navigation (left/right zones with debounce)
    const timeSinceLastNav = now - lastNavTimeRef.current;
    
    if (timeSinceLastNav > config.navDebounceMs) {
      if (isInLeftZone && onNavigateLeftRef.current) {
        onNavigateLeftRef.current();
        lastNavTimeRef.current = now;
      } else if (isInRightZone && onNavigateRightRef.current) {
        onNavigateRightRef.current();
        lastNavTimeRef.current = now;
      }
    }

    // Handle hold-to-start (center zone, stable hand)
    let holdProgress = 0;
    
    if (isInCenterZone && motion < config.holdStabilityThreshold) {
      if (holdStartTimeRef.current === null) {
        holdStartTimeRef.current = now;
      }
      
      const holdDuration = now - holdStartTimeRef.current;
      holdProgress = Math.min(holdDuration / config.holdDurationMs, 1);
      
      // Trigger callback when hold completes
      if (holdProgress >= 1 && !holdTriggeredRef.current && onHoldCompleteRef.current) {
        holdTriggeredRef.current = true;
        onHoldCompleteRef.current();
      }
    } else {
      // Reset hold if hand moves too much or leaves center
      holdStartTimeRef.current = null;
      holdTriggeredRef.current = false;
    }

    setGestureState({
      isHandPresent: true,
      handCenter: { x: centerX, y: centerY },
      handArea,
      isInLeftZone,
      isInRightZone,
      isInCenterZone,
      holdProgress,
      lastMotion: motion,
    });
  }, [config]);

  return {
    gestureState,
    processDetections,
    onNavigateLeft,
    onNavigateRight,
    onHoldComplete,
    resetHold,
  };
}
