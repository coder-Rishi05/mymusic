import { useThemeStore } from '../stores/useThemeStore';

export function CrtOverlay() {
  const crt = useThemeStore((s) => s.config.appearance.crtEffect);
  const reducedMotion = useThemeStore((s) => s.config.appearance.reducedMotion);

  if (!crt.enabled || reducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999]"
    >
      <div className="crt-scanlines absolute inset-0" />
      {crt.vignette && <div className="crt-vignette absolute inset-0" />}
      {crt.phosphorGlow && <div className="crt-phosphor absolute inset-0" />}
    </div>
  );
}
