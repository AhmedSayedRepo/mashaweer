import { NativeModule, requireOptionalNativeModule } from 'expo';

export type AlertPermissions = {
  /** Android 14+: the alert may cover a locked screen. */
  fullScreen: boolean;
  /** "Display over other apps": the alert may open by itself over another app. */
  overlay: boolean;
};

declare class OrderAlertModule extends NativeModule<{ onAlert: (e: { orderId: string }) => void }> {
  /** Off while the courier can't take another order: the push is then an ordinary notification. */
  setEnabled(enabled: boolean): void;
  /** The order whose alert opened the app. Returned once. */
  takePending(): string | null;
  /** The ringing notification, once per order. */
  show(orderId: string, title: string, body: string): void;
  dismiss(orderId: string): void;
  /** This assignment's pickup is behind the courier: a late push for it is dropped. Missing in older APKs. */
  pickupDone?(orderId: string, accepted: number): void;
  /** The same ring while the alert is on the screen. */
  startRinging(): void;
  stopRinging(): void;
  unlock(): Promise<void>;
  hideOverLockScreen(): Promise<void>;
  permissions(): AlertPermissions;
  openFullScreenSettings(): void;
  openOverlaySettings(): void;
}

/** Null on iOS, on the web, in Expo Go, and in an APK built before this module existed. */
export const orderAlert = requireOptionalNativeModule<OrderAlertModule>('MashaweerOrderAlert');
