"use dom";

import { mountEggScene, type EggContainer, type EggScene } from "@flocknerd/egg-scene";
import { useEffect, useRef } from "react";

type Props = {
  container: EggContainer;
  eggs: number;
  /** Turning true plays the hop once. */
  logged: boolean;
  background: string;
  onReady: () => Promise<void>;
  onFail: () => Promise<void>;
  dom?: import("expo/dom").DOMProps;
};

/** The shared 3D scene. It needs WebGL, so this file runs in a web view; keep native imports out of it. */
export default function EggSceneDom({ container, eggs, logged, background, onReady, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<EggScene | null>(null);
  const latest = useRef({ container, eggs, onReady, onFail });
  latest.current = { container, eggs, onReady, onFail };
  // Starts at the first value, so opening or reloading on an already logged day doesn't hop.
  const wasLogged = useRef(logged);

  useEffect(() => {
    document.documentElement.style.background = background;
    Object.assign(document.body.style, { background, margin: "0", overflow: "hidden" });
  }, [background]);

  useEffect(() => {
    if (!host.current) return;
    const mounted = mountEggScene(host.current, {
      container: latest.current.container,
      eggs: latest.current.eggs,
      onReady: () => void latest.current.onReady(),
      onFail: () => void latest.current.onFail(),
    });
    scene.current = mounted;
    return () => {
      scene.current = null;
      mounted.destroy();
    };
  }, []);

  useEffect(() => scene.current?.show(container, eggs), [container, eggs]);

  useEffect(() => {
    if (logged && !wasLogged.current) scene.current?.hop();
    wasLogged.current = logged;
  }, [logged]);

  return <div ref={host} aria-hidden style={{ position: "fixed", inset: 0 }} />;
}
