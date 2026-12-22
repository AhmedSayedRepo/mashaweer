import Constants from 'expo-constants';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { MAP_PAGE } from './page';
import type { MapCommand, MapEvent } from './types';

export type MapFrameHandle = { send: (c: MapCommand) => void };
export type MapFrameProps = { label: string; onEvent: (e: MapEvent) => void };

/** The map's server asks every app to say its own name instead of a browser's. */
const app = Constants.expoConfig;
const USER_AGENT = `Mashaweer/${app?.version ?? '1'} (${Platform.OS}; ${app?.android?.package ?? app?.slug ?? 'app'})`;

/** The page that draws the map (page.ts), in a WebView. The browser build has MapFrame.web.tsx. */
export const MapFrame = forwardRef<MapFrameHandle, MapFrameProps>(function MapFrame({ label, onEvent }, ref) {
  const web = useRef<WebView<object>>(null);
  const [life, setLife] = useState(0);
  useImperativeHandle(ref, () => ({
    send: (c) => web.current?.injectJavaScript(`window.mapDo&&window.mapDo(${JSON.stringify(c)});true;`),
  }));
  // The phone can stop the page to free memory, which leaves a white box until it is started again.
  const restart = () => setLife((n) => n + 1);
  return (
    <WebView<object>
      key={life}
      ref={web}
      style={StyleSheet.absoluteFill}
      source={{ html: MAP_PAGE }}
      userAgent={USER_AGENT}
      originWhitelist={['*']}
      accessibilityLabel={label}
      nestedScrollEnabled
      overScrollMode="never"
      scrollEnabled={false}
      textZoom={100}
      setSupportMultipleWindows={false}
      onMessage={(e) => onEvent(JSON.parse(e.nativeEvent.data) as MapEvent)}
      // The credit on the map is a link: it opens in the browser, not in place of the map.
      onShouldStartLoadWithRequest={({ url }) => {
        if (!/^https?:/.test(url)) return true;
        Linking.openURL(url).catch(() => {});
        return false;
      }}
      onRenderProcessGone={restart}
      onContentProcessDidTerminate={restart}
    />
  );
});
