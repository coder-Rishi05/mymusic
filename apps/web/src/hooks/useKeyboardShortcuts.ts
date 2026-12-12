import { useEffect } from 'react';
import type { ShortcutBinding } from '@my-spotify/shared';

export function formatKeyEvent(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');

  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();

  if (!['Control', 'Shift', 'Alt', 'Meta'].includes(key)) {
    parts.push(key);
  }
  return parts.join('+');
}

export function useKeyboardShortcuts(
  bindings: ShortcutBinding[],
  handlers: Record<string, () => void>,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      const combo = formatKeyEvent(e);
      const hasModifier = e.ctrlKey || e.metaKey || e.altKey;

      // Always support Ctrl+Shift+F as secondary instant search shortcut
      if (combo === 'Ctrl+Shift+F' && handlers['instant-search']) {
        e.preventDefault();
        handlers['instant-search']();
        return;
      }

      if (inInput && !hasModifier) return;

      const matched = bindings.find(
        (b) => b.keybinding.toLowerCase() === combo.toLowerCase(),
      );
      if (matched && handlers[matched.id]) {
        e.preventDefault();
        handlers[matched.id]();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindings, handlers, enabled]);
}
