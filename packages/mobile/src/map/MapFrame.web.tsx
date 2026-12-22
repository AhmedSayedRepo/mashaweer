import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { MapFrameHandle, MapFrameProps } from './MapFrame';
import { MAP_PAGE } from './page';
import type { MapEvent } from './types';

/** The same page in an iframe: the browser builds are for the end-to-end tests (see e2e/). */
export const MapFrame = forwardRef<MapFrameHandle, MapFrameProps>(function MapFrame({ label, onEvent }, ref) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useImperativeHandle(ref, () => ({ send: (c) => frame.current?.contentWindow?.postMessage(JSON.stringify(c), '*') }));
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow) handler.current(JSON.parse(e.data as string) as MapEvent);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);
  return createElement('iframe', {
    ref: frame,
    title: label,
    srcDoc: MAP_PAGE,
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 },
  });
});
