'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { ImageSegmenter, FilesetResolver } from '@mediapipe/tasks-vision';

interface UseSegmentationResult {
  isModelLoaded: boolean;
  error: string | null;
  loadModel: () => Promise<void>;
  segmentFrame: (video: HTMLVideoElement) => ImageData | null;
  getMask: () => ImageData | null;
}

export function useSegmentation(): UseSegmentationResult {
  const segmenterRef = useRef<ImageSegmenter | null>(null);
  const lastMaskRef = useRef<ImageData | null>(null);
  
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadModel = useCallback(async () => {
    try {
      setError(null);
      
      // Load the vision WASM files
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );

      // Create the image segmenter
      const segmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      });

      segmenterRef.current = segmenter;
      setIsModelLoaded(true);
      console.log('Segmentation model loaded');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load segmentation model';
      setError(errorMessage);
      console.error('Segmentation error:', err);
    }
  }, []);

  const segmentFrame = useCallback((video: HTMLVideoElement): ImageData | null => {
    if (!segmenterRef.current || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    try {
      const timestamp = performance.now();
      const result = segmenterRef.current.segmentForVideo(video, timestamp);
      
      if (result.categoryMask) {
        const maskData = result.categoryMask.getAsUint8Array();
        const width = result.categoryMask.width;
        const height = result.categoryMask.height;
        
        // Convert to ImageData (RGBA format)
        const imageData = new ImageData(width, height);
        
        for (let i = 0; i < maskData.length; i++) {
          const idx = i * 4;
          // Mask value from selfie segmenter: 0 = person/foreground, other values = background
          // We need alpha=255 for person (to keep), alpha=0 for background (to hide)
          const isPerson = maskData[i] === 0;
          imageData.data[idx] = 255;     // R
          imageData.data[idx + 1] = 255; // G
          imageData.data[idx + 2] = 255; // B
          imageData.data[idx + 3] = isPerson ? 255 : 0; // A (alpha for masking)
        }
        
        lastMaskRef.current = imageData;
        result.categoryMask.close();
        return imageData;
      }
      
      return null;
    } catch (err) {
      console.error('Segmentation frame error:', err);
      return null;
    }
  }, []);

  const getMask = useCallback(() => {
    return lastMaskRef.current;
  }, []);

  useEffect(() => {
    return () => {
      if (segmenterRef.current) {
        segmenterRef.current.close();
      }
    };
  }, []);

  return {
    isModelLoaded,
    error,
    loadModel,
    segmentFrame,
    getMask,
  };
}
