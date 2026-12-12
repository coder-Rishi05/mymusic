import { Sliders, Timer, Waves } from 'lucide-react';
import { EQ_FREQUENCIES, EQ_PRESETS } from '../audio/DirectAudioAdapter';
import { usePlayerStore } from '../stores/usePlayerStore';
import { AudioVisualizer } from './AudioVisualizer';

function formatFreq(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : String(hz);
}

export function EqualizerPanel() {
  const {
    eqPreset,
    eqGains,
    crossfadeSec,
    sleepTimerEndsAt,
    setEqPreset,
    setEqBand,
    setCrossfadeSec,
    setSleepTimer,
  } = usePlayerStore();

  const remainingMin = sleepTimerEndsAt
    ? Math.max(1, Math.ceil((sleepTimerEndsAt - Date.now()) / 60_000))
    : null;

  return (
    <div className="space-y-4 p-3">
      <AudioVisualizer />

      {/* 10-Band Equalizer */}
      <section
        className="pixel-box space-y-3 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Sliders className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>10-Band Equalizer</span>
          </span>
          <span className="text-[10px]" style={{ color: 'var(--accent)' }}>
            {eqPreset}
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          {Object.keys(EQ_PRESETS).map((preset) => (
            <button
              key={preset}
              onClick={() => setEqPreset(preset)}
              className="rounded px-2 py-1 text-[10px] font-medium"
              style={{
                backgroundColor: eqPreset === preset ? 'var(--accent)' : 'var(--bg-elevated)',
                color: eqPreset === preset ? 'var(--accent-fg)' : 'var(--fg-muted)',
              }}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-2 pt-1">
          {EQ_FREQUENCIES.map((freq, idx) => (
            <div key={freq} className="flex flex-col items-center gap-1">
              <span className="text-[9px]" style={{ color: 'var(--fg-muted)' }}>
                {eqGains[idx] > 0 ? `+${eqGains[idx]}` : eqGains[idx]}dB
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={eqGains[idx] ?? 0}
                onChange={(e) => setEqBand(idx, Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
                aria-label={`${formatFreq(freq)} Hz`}
              />
              <span className="text-[9px] font-mono" style={{ color: 'var(--fg-muted)' }}>
                {formatFreq(freq)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Crossfade */}
      <section
        className="pixel-box space-y-2 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-semibold">
            <Waves className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>Crossfade</span>
          </span>
          <span style={{ color: 'var(--fg-muted)' }}>{crossfadeSec}s</span>
        </div>
        <input
          type="range"
          min={0}
          max={12}
          step={1}
          value={crossfadeSec}
          onChange={(e) => setCrossfadeSec(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
        />
      </section>

      {/* Sleep Timer */}
      <section
        className="pixel-box space-y-2 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-semibold">
            <Timer className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>Sleep Timer</span>
          </span>
          <span style={{ color: 'var(--accent)' }}>
            {remainingMin ? `${remainingMin}m left` : 'Off'}
          </span>
        </div>
        <div className="flex gap-1.5">
          {[null, 15, 30, 45, 60].map((mins) => (
            <button
              key={String(mins)}
              onClick={() => setSleepTimer(mins)}
              className="flex-1 rounded py-1 text-[10px] font-semibold"
              style={{
                backgroundColor:
                  (mins === null && !sleepTimerEndsAt) ||
                  (mins !== null && remainingMin !== null && Math.abs(remainingMin - mins) <= 1)
                    ? 'var(--accent)'
                    : 'var(--bg-elevated)',
                color:
                  (mins === null && !sleepTimerEndsAt) ||
                  (mins !== null && remainingMin !== null && Math.abs(remainingMin - mins) <= 1)
                    ? 'var(--accent-fg)'
                    : 'var(--fg-muted)',
              }}
            >
              {mins === null ? 'Off' : `${mins}m`}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
