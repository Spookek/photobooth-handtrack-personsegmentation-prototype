'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as handTrack from 'handtrackjs';
import { HandDetection } from '../types';

// Define model type based on what handTrack.load() returns
type HandtrackModel = Awaited<ReturnType<typeof handTrack.load>>;

interface UseHandTrackingResult {
  isModelLoaded: boolean;
  detections: HandDetection[];
  error: string | null;
  loadModel: () => Promise<void>;
  startDetection: (video: HTMLVideoElement) => void;
  stopDetection: () => void;
}

const modelParams = {
  flipHorizontal: true,
  outputStride: 16,
  imageScaleFactor: 1,
  maxNumBoxes: 20,
  iouThreshold: 0.2,
  scoreThreshold: 0.6,
  modelType: "ssd320fpnlite",
  modelSize: "small",
  bboxLineWidth: "2",
  fontSize: 17,
};

export function useHandTracking(): UseHandTrackingResult {
  const modelRef = useRef<HandtrackModel | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isRunningRef = useRef<boolean>(false);
  const detectionsRef = useRef<HandDetection[]>([]);
  
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [detections, setDetections] = useState<HandDetection[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadModel = useCallback(async () => {
    try {
      setError(null);
      console.log('Loading hand tracking model...');
      const model = await handTrack.load(modelParams);
      modelRef.current = model;
      setIsModelLoaded(true);
      console.log('Hand tracking model loaded successfully!');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load hand tracking model';
      setError(errorMessage);
      console.error('Hand tracking error:', err);
    }
  }, []);

  // Use ref-based detection loop to avoid re-render cycles
  useEffect(() => {
    let frameCount = 0;
    const THROTTLE_FRAMES = 3; // Only update state every N frames
    
    const runDetectionLoop = async () => {
      if (!isRunningRef.current) return;
      
      if (!modelRef.current || !videoRef.current) {
        animationFrameRef.current = requestAnimationFrame(runDetectionLoop);
        return;
      }

      if (videoRef.current.readyState < 2 || !videoRef.current.videoWidth) {
        animationFrameRef.current = requestAnimationFrame(runDetectionLoop);
        return;
      }

      try {
        const predictions = await modelRef.current.detect(videoRef.current);
        detectionsRef.current = predictions;
        
        // Throttle state updates to reduce re-renders
        frameCount++;
        if (frameCount >= THROTTLE_FRAMES) {
          frameCount = 0;
          setDetections(predictions);
        }
      } catch (err) {
        console.error('Detection error:', err);
      }

      if (isRunningRef.current) {
        animationFrameRef.current = requestAnimationFrame(runDetectionLoop);
      }
    };

    if (isRunningRef.current) {
      runDetectionLoop();
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [isModelLoaded]); // Only re-run when model loads

  const startDetection = useCallback(async (video: HTMLVideoElement) => {
    videoRef.current = video;
    
    try {
      await handTrack.startVideo(video);
    } catch (err) {
      console.error('Error starting video:', err);
    }
    
    isRunningRef.current = true;
    
    // Trigger the detection loop
    if (!animationFrameRef.current && modelRef.current) {
      const runLoop = async () => {
        if (!isRunningRef.current) return;
        
        if (modelRef.current && videoRef.current && 
            videoRef.current.readyState >= 2 && videoRef.current.videoWidth) {
          try {
            const predictions = await modelRef.current.detect(videoRef.current);
            detectionsRef.current = predictions;
            setDetections([...predictions]); // Create new array reference
          } catch (err) {
            console.error('Detection error:', err);
          }
        }
        
        if (isRunningRef.current) {
          animationFrameRef.current = requestAnimationFrame(runLoop);
        }
      };
      runLoop();
    }
  }, []);

  const stopDetection = useCallback(() => {
    isRunningRef.current = false;
    
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    
    if (videoRef.current) {
      handTrack.stopVideo(videoRef.current);
    }
    
    detectionsRef.current = [];
    setDetections([]);
  }, []);

  useEffect(() => {
    return () => {
      isRunningRef.current = false;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (modelRef.current) {
        modelRef.current.dispose();
      }
    };
  }, []);

  return {
    isModelLoaded,
    detections,
    error,
    loadModel,
    startDetection,
    stopDetection,
  };
}
