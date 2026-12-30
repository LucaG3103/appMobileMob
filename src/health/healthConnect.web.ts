// Web preview: Health Connect exists only on Android, so the web build shows demo data.
import type { HealthData } from '../analysis/types';
import { demoHealthData } from './demoData';

export const ZEPP_PACKAGE = 'com.huami.watch.hmwatchmanager';
export type HcStatus = 'available' | 'needsUpdate' | 'unavailable';

export async function healthConnectStatus(): Promise<HcStatus> {
  return 'available';
}
export async function hasPermissions(): Promise<boolean> {
  return true;
}
export async function askPermissions(): Promise<boolean> {
  return true;
}
export function openHealthConnectSettings(): void {}
export async function fetchHealthData(days: number, _zeppOnly: boolean): Promise<HealthData> {
  return demoHealthData(days);
}
