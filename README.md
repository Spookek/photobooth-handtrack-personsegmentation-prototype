# PhotoBooth PoC — Gesture Navigation + Person Segmentation

A Next.js web application that creates an interactive photo booth experience with real-time person segmentation and gesture-based navigation.

## Features

- **Real-time webcam preview** with person segmentation (MediaPipe Selfie Segmentation)
- **Hand gesture navigation** using handtrack.js:
  - Move hand to left/right zones to navigate between frames
  - Hold hand steady in center for 5 seconds to capture a photo
- **Composited image output** (background → segmented person → frame overlay)
- **Multiple backgrounds and frames** to choose from
- **Keyboard fallback controls** for accessibility

## Tech Stack

- **Next.js 16** with React 19
- **MediaPipe Tasks Vision** for person segmentation
- **handtrack.js** for hand detection
- **TypeScript** for type safety
- **TailwindCSS** for styling

## Getting Started

### Prerequisites

- Node.js 18+ 
- A webcam

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Controls

### Gesture Controls
| Action | Gesture |
|--------|---------|
| Navigate frames left | Move hand to left 30% of screen |
| Navigate frames right | Move hand to right 30% of screen |
| Capture photo | Hold hand steady in center for 5 seconds |

### Keyboard Controls
| Key | Action |
|-----|--------|
| ← / → | Navigate frames |
| Shift + ← / → | Navigate backgrounds |
| Space / Enter | Capture photo |
| D | Download captured photo |

## App States

1. **BOOT** - Loading models (camera, hand tracking, segmentation)
2. **READY** - Live preview running, accepting gestures
3. **NAV_COOLDOWN** - Brief cooldown after navigation
4. **HOLD_TO_START** - User holding hand in center (progress ring shown)
5. **COUNTDOWN** - 3...2...1 countdown before capture
6. **CAPTURED** - Photo captured, showing result with Retake/Download options
7. **ERROR** - No camera permission or model loading failure

## Visual Composition

The rendering pipeline layers in order:
1. Background image (selected from carousel)
2. Segmented person (webcam pixels masked by segmentation)
3. Frame overlay (PNG/SVG with transparent center)

## Project Structure

```
app/
├── components/
│   └── PhotoBooth.tsx    # Main photo booth component
├── data/
│   └── assets.ts         # Frame and background definitions
├── hooks/
│   ├── useWebcam.ts          # Webcam capture hook
│   ├── useHandTracking.ts    # Hand detection hook
│   ├── useSegmentation.ts    # Person segmentation hook
│   └── useGestureRecognition.ts  # Gesture state machine
├── types/
│   └── index.ts          # TypeScript type definitions
└── page.tsx              # Main page
public/
├── backgrounds/          # Background images (SVG)
└── frames/              # Frame overlays (SVG)
```

## Configuration

Default settings can be modified in `app/types/index.ts`:

```typescript
export const DEFAULT_CONFIG: PhotoBoothConfig = {
  navDebounceMs: 800,        // Cooldown between navigation gestures
  holdDurationMs: 5000,      // Time to hold for capture (5 seconds)
  countdownSeconds: 3,       // Countdown before capture
  leftZoneThreshold: 0.3,    // Left 30% of screen
  rightZoneThreshold: 0.7,   // Right 30% of screen (70%+)
  holdStabilityThreshold: 30, // Max movement (pixels) during hold
  targetFps: 30,
};
```

## Browser Compatibility

- Chrome (recommended)
- Firefox
- Edge
- Safari (may require permissions)

## Performance Targets

- 24-30 fps on decent laptop
- Graceful degradation:
  - If segmentation model not ready → shows raw webcam + frame + background
  - If hand model not ready → keyboard fallback available

## License

MIT
