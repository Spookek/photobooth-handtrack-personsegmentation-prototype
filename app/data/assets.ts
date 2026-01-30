import { FrameOption, BackgroundOption } from '../types';

// Placeholder frames (5 frames as per requirements)
export const FRAMES: FrameOption[] = [
  {
    id: 'frame-none',
    name: 'No Frame',
    src: '', // Empty means no frame overlay
  },
  {
    id: 'frame-classic',
    name: 'Classic',
    src: '/frames/classic.svg',
  },
  {
    id: 'frame-party',
    name: 'Party',
    src: '/frames/party.svg',
  },
  {
    id: 'frame-elegant',
    name: 'Elegant',
    src: '/frames/elegant.svg',
  },
  {
    id: 'frame-fun',
    name: 'Fun',
    src: '/frames/fun.svg',
  },
];

// Placeholder backgrounds (3 backgrounds as per requirements)
export const BACKGROUNDS: BackgroundOption[] = [
  {
    id: 'bg-gradient-blue',
    name: 'Blue Gradient',
    src: '/backgrounds/gradient-blue.svg',
    color: '#1e40af',
  },
  {
    id: 'bg-gradient-purple',
    name: 'Purple Gradient',
    src: '/backgrounds/gradient-purple.svg',
    color: '#7c3aed',
  },
  {
    id: 'bg-gradient-sunset',
    name: 'Sunset',
    src: '/backgrounds/gradient-sunset.svg',
    color: '#f97316',
  },
];
