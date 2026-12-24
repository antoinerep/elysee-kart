/**
 * Sous Node, les villes sautent leurs textures dessinées sur canvas (`typeof document`). Ce canvas factice, qui ne
 * dessine rien mais garde ses dimensions, les fait créer pour pouvoir les peser.
 */
export function fakeDocument(): unknown {
  const noop = (): void => {};
  const context = (): unknown =>
    new Proxy(
      {
        measureText: (s: string) => ({ width: s.length * 10 }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        createPattern: () => null,
      } as Record<string | symbol, unknown>,
      { get: (o, k) => (k in o ? o[k] : noop) },
    );
  return {
    createElement: () => {
      const g = context();
      return { width: 300, height: 150, style: {}, getContext: () => g };
    },
  };
}
