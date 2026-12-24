import { WebView } from 'react-native-webview';
import { View } from 'react-native';

/** The QR code Supabase draws for an authenticator app, which is an SVG: a phone needs a page to show it. */
export function QrCode({ uri, label }: { uri: string; label: string }) {
  const svg = uri.slice(uri.indexOf('<svg'));
  return (
    <View accessibilityLabel={label} style={{ width: 200, height: 200, alignSelf: 'center', backgroundColor: '#fff' }}>
      <WebView
        source={{ html: `<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}svg{width:100vw;height:100vh}</style>${svg}` }}
        originWhitelist={['*']}
        scrollEnabled={false}
        javaScriptEnabled={false}
      />
    </View>
  );
}
