import { requireOptionalNativeModule } from 'expo';

export type NativeExit = {
  at: number;
  /** android.app.ApplicationExitInfo REASON_* */
  reason: number;
  description: string | null;
  foreground: boolean;
  trace: string | null;
};

type CrashLogModule = {
  /** What to save next to a crash: session, screen and last steps, as JSON. */
  setContext(json: string): void;
  /** The crash that closed the app last time, as JSON. Returned once. */
  takeCrash(): Promise<string | null>;
  /** Why Android says the app last closed. Null before Android 11. */
  lastExit(): Promise<NativeExit | null>;
};

/** Null in Expo Go, on the web, and in an APK built before this module existed. */
export const crashLog = requireOptionalNativeModule<CrashLogModule>('MashaweerCrashLog');
