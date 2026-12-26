import { useRef } from 'react';

export function ResizeHandle({ vertical, min = .25, max = .75, value, change, label }: {
  vertical: boolean; min?: number; max?: number; value: number; change: (ratio: number) => void; label: string;
}) {
  const origin = useRef({ value: 0, pos: 0, size: 1 });
  const clamp = (number: number) => change(Math.max(min, Math.min(max, number)));
  return <div role="separator" className={'resize-handle ' + (vertical ? 'vertical' : 'horizontal')}
    tabIndex={0} aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={Math.round(min * 100)}
    aria-valuemax={Math.round(max * 100)} aria-orientation={vertical ? 'vertical' : 'horizontal'}
    onDoubleClick={() => clamp((min + max) / 2)}
    onKeyDown={event => {
      const prev = vertical ? 'ArrowLeft' : 'ArrowUp';
      const next = vertical ? 'ArrowRight' : 'ArrowDown';
      if (event.key === prev || event.key === next) {
        event.preventDefault();
        clamp(value + (event.key === next ? .04 : -.04));
      }
    }}
    onPointerDown={event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const h = event.currentTarget, rect = h.parentElement!.getBoundingClientRect();
      origin.current = { value, pos: vertical ? event.clientX : event.clientY, size: vertical ? rect.width : rect.height };
      h.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const { value: start, pos, size } = origin.current;
      clamp(start + ((vertical ? event.clientX : event.clientY) - pos) / size);
    }}
    onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}/>
}
