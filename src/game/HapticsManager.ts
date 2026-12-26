import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export class HapticsManager {
  public light(): void {
    try {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    } catch {
      // Silent fallback on web or unsupported devices
    }
  }

  public medium(): void {
    try {
      void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
    } catch {
      // Silent fallback on web or unsupported devices
    }
  }

  public error(): void {
    try {
      void Haptics.notification({ type: NotificationType.Error }).catch(() => {});
    } catch {
      // Silent fallback on web or unsupported devices
    }
  }
}
