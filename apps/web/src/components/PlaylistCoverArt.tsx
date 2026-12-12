import { Disc3 } from 'lucide-react';

interface PlaylistCoverArtProps {
  seed: string;
  size?: 'sm' | 'lg';
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function PlaylistCoverArt({ seed, size = 'sm' }: PlaylistCoverArtProps) {
  const hash = hashSeed(seed);
  const angle = hash % 360;
  const isLg = size === 'lg';

  return (
    <div
      className={`pixel-box relative flex shrink-0 items-center justify-center overflow-hidden ${
        isLg ? 'h-28 w-28 rounded-xl sm:h-36 sm:w-36' : 'h-7 w-7 rounded'
      }`}
      style={{
        background: `linear-gradient(${angle}deg, var(--accent) 0%, color-mix(in srgb, var(--accent-2) 60%, var(--bg)) 100%)`,
        color: 'var(--accent-fg)',
      }}
    >
      <Disc3 className={isLg ? 'h-12 w-12 opacity-85' : 'h-3.5 w-3.5'} />
    </div>
  );
}
