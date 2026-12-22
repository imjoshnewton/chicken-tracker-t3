export type EggContainer = "carton" | "basket";

export type EggScene = {
  /** Shows `eggs` (up to 48) in the carton or basket, dropping new ones in unless Reduce Motion is on. */
  show(container: EggContainer, eggs: number): void;
  /** A small hop for the newest dozen, for when a log is saved. */
  hop(): void;
  destroy(): void;
};

/** Fills `host` with the 3D scene. Browser only: call it from an effect. `onFail` means there is no scene to show. */
export declare function mountEggScene(
  host: HTMLElement,
  options: { container: EggContainer; eggs: number; onReady?: () => void; onFail?: () => void },
): EggScene;
