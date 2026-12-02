'use client';

import { useEffect, useRef } from 'react';
import { deskBus, type DeskEventType, type EventOf } from './bus.ts';

/** Hears the desk's events of a type while the component stands; the newest handler is always the one called. */
export function useDeskEvent<T extends DeskEventType>(type: T, handler: (event: EventOf<T>) => void): void {
  const held = useRef(handler);
  held.current = handler;
  useEffect(() => deskBus.on(type, (event) => held.current(event)), [type]);
}
