import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { timing, withMotion } from './motion-kit';

/** A number that rolls up into place when it changes. The first number to arrive doesn't. */
export function Rolling({ value, children }: { value: string | number; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(1));
  const last = useRef(value);
  useEffect(() => {
    const before = last.current;
    last.current = value;
    if (before === value || typeof before !== 'number') return;
    withMotion(
      () => {
        at.setValue(0);
        timing(at, 1, 350).start();
      },
      () => {},
    );
  }, [at, value]);
  const translateY = at.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return <Animated.View style={{ opacity: at, transform: [{ translateY }] }}>{children}</Animated.View>;
}
