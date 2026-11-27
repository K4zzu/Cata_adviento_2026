import { useEffect, useRef } from 'react';
import { GardenEngine } from '../garden/GardenEngine.js';
import './Garden.css';

/**
 * Jardín "I Love You". React solo monta el DOM; el dibujo lo hace
 * GardenEngine (WebGL2 imperativo) para no re-renderizar a 30 fps.
 */
export default function Garden({ glow = true, trail = true, density = 1 }) {
  const rootRef = useRef(null);
  const glRef = useRef(null);
  const hudRef = useRef(null);
  const linkRef = useRef(null);
  const cursorRef = useRef(null);
  const cursorInRef = useRef(null);
  const safeRef = useRef(null);
  const engineRef = useRef(null);

  useEffect(() => {
    const engine = new GardenEngine({
      root: rootRef.current,
      gl: glRef.current,
      hud: hudRef.current,
      link: linkRef.current,
      cursor: cursorRef.current,
      cursorIn: cursorInRef.current,
      safe: safeRef.current,
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setOptions({ glow, trail, density });
  }, [glow, trail, density]);

  return (
    <main ref={rootRef} className="garden" data-screen-label="Garden">
      <h1 className="sr-only">I Love You — un corazón que dice te amo en 114 idiomas. Toca el corazón para abrir tu calendario.</h1>
      <canvas ref={glRef} className="garden__canvas" aria-hidden="true" />
      <canvas ref={hudRef} className="garden__canvas garden__hud" aria-hidden="true" />
      <a
        ref={linkRef}
        className="garden__link"
        href="https://github.com/K4zzu"
        target="_blank"
        rel="noopener noreferrer"
      >
        K4zzu · click me · github ↗
      </a>
      <div ref={cursorRef} className="garden__cursor" aria-hidden="true">
        <div ref={cursorInRef} className="garden__cursor-in">♥︎</div>
      </div>
      {/* mide env(safe-area-inset-*) para el HUD dibujado en canvas */}
      <div ref={safeRef} className="garden__safe" aria-hidden="true" />
    </main>
  );
}
