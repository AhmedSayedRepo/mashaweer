import { Image } from 'react-native';

/** The browser build (the end-to-end tests) shows the SVG as a picture. */
export function QrCode({ uri, label }: { uri: string; label: string }) {
  return <Image accessibilityLabel={label} source={{ uri }} style={{ width: 200, height: 200, alignSelf: 'center' }} />;
}
