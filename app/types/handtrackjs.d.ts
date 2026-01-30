declare module 'handtrackjs' {
  export interface HandDetection {
    bbox: [number, number, number, number];
    class: number;
    label: string;
    score: number;
  }

  export interface ModelParams {
    flipHorizontal?: boolean;
    maxNumBoxes?: number;
    iouThreshold?: number;
    scoreThreshold?: number;
  }

  export interface Model {
    detect: (video: HTMLVideoElement | HTMLCanvasElement | ImageData) => Promise<HandDetection[]>;
    dispose: () => void;
  }

  export function load(params?: ModelParams): Promise<Model>;
  export function startVideo(video: HTMLVideoElement): Promise<boolean>;
  export function stopVideo(video: HTMLVideoElement): void;
}
