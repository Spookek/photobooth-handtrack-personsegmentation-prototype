'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useWebcam, useHandTracking, useSegmentation, useGestureRecognition } from '../hooks';
import { AppState, DEFAULT_CONFIG } from '../types';
import { FRAMES, BACKGROUNDS } from '../data/assets';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

export function PhotoBooth() {
  // State
  const [appState, setAppState] = useState<AppState>('BOOT');
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [currentBackgroundIndex, setCurrentBackgroundIndex] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [showDebug, setShowDebug] = useState(true);
  const [segmentationEnabled, setSegmentationEnabled] = useState(true); // Toggle for person segmentation

  // Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tempCanvasRef = useRef<HTMLCanvasElement | null>(null); // Reusable temp canvas for masking
  const animationFrameRef = useRef<number | null>(null);
  const backgroundImageRef = useRef<HTMLImageElement | null>(null);
  const frameImageRef = useRef<HTMLImageElement | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pointGestureProcessedRef = useRef<boolean>(false); // Track if point gesture was already processed
  const currentBackgroundIndexRef = useRef<number>(0); // Ref to avoid render loop recreation
  const currentFrameIndexRef = useRef<number>(0); // Ref to avoid render loop recreation

  // Hooks
  const { videoRef, isReady: isWebcamReady, error: webcamError, startWebcam } = useWebcam();
  const { 
    isModelLoaded: isHandModelLoaded, 
    detections, 
    error: handError, 
    loadModel: loadHandModel,
    startDetection,
    stopDetection 
  } = useHandTracking();
  const { 
    isModelLoaded: isSegmentationLoaded, 
    error: segmentationError, 
    loadModel: loadSegmentationModel,
    segmentFrame 
  } = useSegmentation();
  const { 
    gestureState, 
    resetHold 
  } = useGestureRecognition(DEFAULT_CONFIG);

  // Load background image (with cleanup to prevent memory leaks and stacking)
  const loadBackgroundImage = useCallback((src: string, color?: string) => {
    // Clear previous image reference first to prevent stacking
    if (backgroundImageRef.current) {
      backgroundImageRef.current.onload = null;
      backgroundImageRef.current.onerror = null;
      backgroundImageRef.current.src = ''; // Cancel any pending load
      backgroundImageRef.current = null;
    }
    
    if (!src && color) {
      return;
    }
    
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      backgroundImageRef.current = img;
    };
    img.onerror = () => {
      backgroundImageRef.current = null;
    };
    img.src = src;
  }, []);

  // Load frame image
  const loadFrameImage = useCallback((src: string) => {
    if (!src) {
      frameImageRef.current = null;
      return;
    }
    
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      frameImageRef.current = img;
    };
    img.onerror = () => {
      frameImageRef.current = null;
    };
    img.src = src;
  }, []);

  // Start capture sequence
  const startCapture = useCallback(() => {
    if (appState !== 'READY') return;
    
    setAppState('COUNTDOWN');
    setCountdown(DEFAULT_CONFIG.countdownSeconds);
    
    countdownIntervalRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          // Capture!
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
          }
          capturePhoto();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [appState]);

  // Capture photo
  const capturePhoto = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Get the current canvas as an image
    const imageData = canvas.toDataURL('image/png');
    setCapturedImage(imageData);
    setAppState('CAPTURED');
    resetHold();
  }, [resetHold]);

  // Retake photo
  const retakePhoto = useCallback(() => {
    setCapturedImage(null);
    setAppState('READY');
    resetHold();
  }, [resetHold]);

  // Download photo
  const downloadPhoto = useCallback(() => {
    if (!capturedImage) return;
    
    const link = document.createElement('a');
    link.download = `photobooth-${Date.now()}.png`;
    link.href = capturedImage;
    link.click();
  }, [capturedImage]);

  // Render loop
  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = canvas?.getContext('2d');
    
    if (!canvas || !video || !ctx || !video.videoWidth) {
      animationFrameRef.current = requestAnimationFrame(renderFrame);
      return;
    }

    // Clear canvas
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 1. Draw background (use ref to avoid recreating renderFrame)
    const currentBg = BACKGROUNDS[currentBackgroundIndexRef.current];
    if (backgroundImageRef.current) {
      ctx.drawImage(backgroundImageRef.current, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    } else if (currentBg?.color) {
      ctx.fillStyle = currentBg.color;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    } else {
      // Default gradient
      const gradient = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      gradient.addColorStop(0, '#1e40af');
      gradient.addColorStop(1, '#3b82f6');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // 2. Draw segmented person (or raw video if segmentation not ready/disabled)
    if (segmentationEnabled && isSegmentationLoaded && appState !== 'CAPTURED') {
      // Get segmentation mask
      const mask = segmentFrame(video);
      
      if (mask && offscreenCanvasRef.current && maskCanvasRef.current) {
        const offCtx = offscreenCanvasRef.current.getContext('2d');
        const maskCtx = maskCanvasRef.current.getContext('2d');
        
        if (offCtx && maskCtx) {
          // Draw video to offscreen canvas
          offCtx.drawImage(video, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
          
          // Draw mask
          maskCtx.putImageData(mask, 0, 0);
          
          // Use mask as alpha for video
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          
          // Use the reusable temp canvas for the masked person (prevents memory leak)
          const tempCanvas = tempCanvasRef.current;
          const tempCtx = tempCanvas?.getContext('2d');
          
          if (tempCtx && tempCanvas) {
            // Clear temp canvas first
            tempCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            
            // Reset composite operation before drawing video
            tempCtx.globalCompositeOperation = 'source-over';
            
            // Draw video first
            tempCtx.drawImage(video, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            
            // Apply mask using destination-in
            tempCtx.globalCompositeOperation = 'destination-in';
            tempCtx.drawImage(maskCanvasRef.current, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            
            // Draw masked person onto main canvas
            ctx.drawImage(tempCanvas, 0, 0);
          }
          
          ctx.restore();
        }
      }
    } else if (appState !== 'CAPTURED') {
      // Fallback: draw raw video (mirrored) - when segmentation disabled or not loaded
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(video, -CANVAS_WIDTH, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }

    // 3. Draw frame overlay (use ref to avoid recreating renderFrame)
    const currentFrame = FRAMES[currentFrameIndexRef.current];
    if (frameImageRef.current && currentFrame?.src) {
      ctx.drawImage(frameImageRef.current, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // Continue render loop (unless captured)
    if (appState !== 'CAPTURED') {
      animationFrameRef.current = requestAnimationFrame(renderFrame);
    }
  }, [
    isSegmentationLoaded, 
    segmentFrame, 
    appState,
    videoRef,
    segmentationEnabled
  ]);

  // Point gesture detection for background cycling
  useEffect(() => {
    if (appState !== 'READY') return;

    // Check if any detection has "point" label
    const hasPointGesture = detections.some(det => det.label === 'point');

    if (hasPointGesture) {
      // If point gesture detected and not yet processed, cycle background
      if (!pointGestureProcessedRef.current) {
        pointGestureProcessedRef.current = true;
        setCurrentBackgroundIndex(prev => (prev + 1) % BACKGROUNDS.length);
      }
      // If point is still there, do nothing (already processed)
    } else {
      // No point gesture detected (hand gone or gesture changed) - reset for next point
      pointGestureProcessedRef.current = false;
    }
  }, [detections, appState]);

  // Load assets when indices change
  useEffect(() => {
    currentBackgroundIndexRef.current = currentBackgroundIndex;
    const bg = BACKGROUNDS[currentBackgroundIndex];
    loadBackgroundImage(bg.src, bg.color);
  }, [currentBackgroundIndex, loadBackgroundImage]);

  useEffect(() => {
    currentFrameIndexRef.current = currentFrameIndex;
    const frame = FRAMES[currentFrameIndex];
    loadFrameImage(frame.src);
  }, [currentFrameIndex, loadFrameImage]);

  // Initialize
  useEffect(() => {
    // Create offscreen canvases
    offscreenCanvasRef.current = document.createElement('canvas');
    offscreenCanvasRef.current.width = CANVAS_WIDTH;
    offscreenCanvasRef.current.height = CANVAS_HEIGHT;
    
    maskCanvasRef.current = document.createElement('canvas');
    maskCanvasRef.current.width = CANVAS_WIDTH;
    maskCanvasRef.current.height = CANVAS_HEIGHT;

    tempCanvasRef.current = document.createElement('canvas');
    tempCanvasRef.current.width = CANVAS_WIDTH;
    tempCanvasRef.current.height = CANVAS_HEIGHT;

    // Load models
    const initialize = async () => {
      setLoadingProgress(10);
      
      await startWebcam();
      setLoadingProgress(30);
      
      await loadHandModel();
      setLoadingProgress(60);
      
      await loadSegmentationModel();
      setLoadingProgress(100);
    };

    initialize();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
      stopDetection();
    };
  }, []);

  // Start detection and rendering when webcam is ready
  useEffect(() => {
    if (isWebcamReady && videoRef.current) {
      startDetection(videoRef.current);
      renderFrame();
      
      if (isHandModelLoaded || isSegmentationLoaded) {
        setAppState('READY');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWebcamReady, isHandModelLoaded, isSegmentationLoaded, startDetection, videoRef]);

  // Update app state based on model loading
  useEffect(() => {
    if (webcamError || handError || segmentationError) {
      setAppState('ERROR');
    } else if (isWebcamReady && (isHandModelLoaded || isSegmentationLoaded)) {
      if (appState === 'BOOT') {
        setAppState('READY');
      }
    }
  }, [isWebcamReady, isHandModelLoaded, isSegmentationLoaded, webcamError, handError, segmentationError, appState]);

  // Keyboard controls (fallback)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case ' ':
        case 'Enter':
          if (appState === 'READY') {
            startCapture();
          } else if (appState === 'CAPTURED') {
            retakePhoto();
          }
          break;
        case 'd':
        case 'D':
          if (appState === 'CAPTURED') {
            downloadPhoto();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [startCapture, retakePhoto, downloadPhoto, appState]);

  // Error state
  const errorMessage = webcamError || handError || segmentationError;

  return (
    <div className="photobooth-container">
      {/* Hidden video element for webcam source */}
      <video
        ref={videoRef}
        className="hidden-video"
        playsInline
        muted
      />

      {/* Main canvas */}
      <div className="canvas-wrapper">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="main-canvas"
        />

        {/* Loading overlay */}
        {appState === 'BOOT' && (
          <div className="overlay loading-overlay">
            <div className="loading-content">
              <div className="loading-spinner" />
              <p className="loading-text">Loading Photo Booth...</p>
              <div className="progress-bar">
                <div 
                  className="progress-fill" 
                  style={{ width: `${loadingProgress}%` }}
                />
              </div>
              <p className="loading-detail">
                {loadingProgress < 30 && 'Initializing camera...'}
                {loadingProgress >= 30 && loadingProgress < 60 && 'Loading hand tracking...'}
                {loadingProgress >= 60 && loadingProgress < 100 && 'Loading segmentation...'}
                {loadingProgress >= 100 && 'Almost ready!'}
              </p>
            </div>
          </div>
        )}

        {/* Error overlay */}
        {appState === 'ERROR' && (
          <div className="overlay error-overlay">
            <div className="error-content">
              <span className="error-icon">⚠️</span>
              <h2>Something went wrong</h2>
              <p>{errorMessage}</p>
              <button 
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Countdown overlay */}
        {appState === 'COUNTDOWN' && (
          <div className="overlay countdown-overlay">
            <div className="countdown-number">{countdown}</div>
          </div>
        )}

        {/* Captured overlay */}
        {appState === 'CAPTURED' && capturedImage && (
          <div className="overlay captured-overlay">
            <img src={capturedImage} alt="Captured" className="captured-preview" />
            <div className="captured-actions">
              <button className="btn btn-secondary" onClick={retakePhoto}>
                🔄 Retake
              </button>
              <button className="btn btn-primary" onClick={downloadPhoto}>
                📥 Download
              </button>
            </div>
          </div>
        )}

        {/* Debug Panel */}
        {showDebug && (
          <div className="debug-panel">
            <div className="debug-header">
              <span>🐛 Hand Gesture Debug</span>
              <button className="debug-close" onClick={() => setShowDebug(false)}>×</button>
            </div>
            <div className="debug-content">
              <div className="debug-row">
                <span className="debug-label">Model Status:</span>
                <span className={`debug-value ${isHandModelLoaded ? 'active' : ''}`}>
                  {isHandModelLoaded ? '✅ Loaded' : '⏳ Loading...'}
                </span>
              </div>
              <div className="debug-row">
                <span className="debug-label">Webcam:</span>
                <span className={`debug-value ${isWebcamReady ? 'active' : ''}`}>
                  {isWebcamReady ? '✅ Ready' : '⏳ Starting...'}
                </span>
              </div>
              {handError && (
                <div className="debug-row">
                  <span className="debug-label">Error:</span>
                  <span className="debug-value" style={{ color: '#ef4444' }}>{handError}</span>
                </div>
              )}
              <div className="debug-divider" />
              <div className="debug-row">
                <span className="debug-label">Hand Detected:</span>
                <span className={`debug-value ${gestureState.isHandPresent ? 'active' : ''}`}>
                  {gestureState.isHandPresent ? '✅ YES' : '❌ NO'}
                </span>
              </div>
              {gestureState.handCenter && (
                <>
                  <div className="debug-row">
                    <span className="debug-label">Position:</span>
                    <span className="debug-value">
                      X: {Math.round(gestureState.handCenter.x)} | Y: {Math.round(gestureState.handCenter.y)}
                    </span>
                  </div>
                  <div className="debug-row">
                    <span className="debug-label">Normalized X:</span>
                    <span className="debug-value">
                      {(gestureState.handCenter.x / CANVAS_WIDTH * 100).toFixed(1)}%
                    </span>
                  </div>
                </>
              )}
              <div className="debug-row">
                <span className="debug-label">Hand Area:</span>
                <span className="debug-value">{Math.round(gestureState.handArea)} px²</span>
              </div>
              <div className="debug-row">
                <span className="debug-label">Motion:</span>
                <span className="debug-value">{gestureState.lastMotion.toFixed(1)} px/frame</span>
              </div>
              <div className="debug-divider" />
              <div className="debug-row">
                <span className="debug-label">Detections:</span>
                <span className="debug-value">{detections.length}</span>
              </div>
              {detections.map((det, i) => (
                <div key={i} className="debug-detection">
                  <span className="debug-label">#{i + 1}</span>
                  <span className="debug-value">
                    {det.label} ({(det.score * 100).toFixed(0)}%) @ [{Math.round(det.bbox[0])}, {Math.round(det.bbox[1])}]
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Debug toggle button */}
        {!showDebug && (
          <button className="debug-toggle" onClick={() => setShowDebug(true)}>
            🐛
          </button>
        )}
      </div>

      {/* Controls panel */}
      <div className="controls-panel">
        <div className="controls-section">
          <h3>Frame</h3>
          <span className="carousel-label">
            {FRAMES[currentFrameIndex]?.name || 'None'}
          </span>
        </div>

        <div className="controls-section">
          <h3>Background</h3>
          <span className="carousel-label">
            {BACKGROUNDS[currentBackgroundIndex]?.name || 'Default'}
          </span>
        </div>

    

        <div className="status-panel">
          <div className="status-item">
            <span className={`status-dot ${isWebcamReady ? 'active' : ''}`} />
            Camera
          </div>
          <div className="status-item">
            <span className={`status-dot ${isHandModelLoaded ? 'active' : ''}`} />
            Hand Tracking
          </div>
          <div className="status-item">
            <span className={`status-dot ${isSegmentationLoaded ? 'active' : ''}`} />
            Segmentation
          </div>
        </div>

        <div className="help-text">
          <p><strong>👆 Point Gesture Tutorial:</strong></p>
          <p>• Make a pointing gesture (index finger up) to change background</p>
        
          {/* <p><strong>Keyboard:</strong></p>
          <p>• Space/Enter = capture, D = download</p> */}
        </div>
      </div>
    </div>
  );
}
