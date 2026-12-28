import { requireOptionalNativeModule } from 'expo';

/**
 * 'done': the app is about to be replaced. 'asked': Android is showing its own "update?" question.
 * 'needs_user': it would have to ask, and nobody is looking. 'failed': it was refused.
 */
export type InstallResult = 'done' | 'asked' | 'needs_user' | 'failed';

export type SelfUpdateModule = {
  /** `supported`: this file was built to update itself. `allowed`: the phone's "install unknown apps" is on for it. */
  state(): { supported: boolean; allowed: boolean };
  /** The phone's "install unknown apps" screen for this app. */
  openSettings(): void;
  /** Keeps the newer APK ready. Fails when the file is not a newer version of this app. */
  download(url: string, build: number): Promise<void>;
  /**
   * Replaces the app with the downloaded file. `interactive`: the person pressed, so Android may ask them,
   * and a notification with `title` and `text` offers to open the app again once it was replaced.
   */
  install(interactive: boolean, title: string, text: string): Promise<InstallResult>;
};

/** Null in Expo Go, on the web, and in an APK built before this module existed. */
export const selfUpdate = requireOptionalNativeModule<SelfUpdateModule>('MashaweerSelfUpdate');
