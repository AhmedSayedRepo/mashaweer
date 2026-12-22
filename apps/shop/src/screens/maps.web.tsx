// The browser build of this app is only for the end-to-end tests (see e2e/): react-native-maps has
// no web version, so the maps are left out. The phones use maps.tsx.
import { Body } from '@mashaweer/mobile';
import type { ReactNode } from 'react';

export type { Point } from './maps';

export function DropoffPicker(_props: object): ReactNode {
  return <Body muted>الخريطة في تطبيق الموبايل بس.</Body>;
}
export function TrackMap(_props: object): ReactNode {
  return <Body muted>الخريطة في تطبيق الموبايل بس.</Body>;
}
export function MapKey(_props: object): ReactNode {
  return null;
}
export function useTrail() {
  return [];
}
