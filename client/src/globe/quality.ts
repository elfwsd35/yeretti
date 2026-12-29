export interface Quality {
  maxPixelRatio: number;
  coastTexture: string;
  /** 1 draws every city light, 2 draws every second one. */
  keepEveryLight: number;
}

const HIGH: Quality = {
  maxPixelRatio: 2,
  coastTexture: '/textures/coast-8192.png',
  keepEveryLight: 1,
};

const LOW: Quality = {
  maxPixelRatio: 1.5,
  coastTexture: '/textures/coast-4096.png',
  keepEveryLight: 2,
};

/** Phones, small processors and graphics chips with small texture limits get the light version. */
export function pickQuality(maxTextureSize: number): Quality {
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
  const isWeak = navigator.hardwareConcurrency <= 4 || maxTextureSize < 8192;
  return isTouchDevice || isWeak ? LOW : HIGH;
}
