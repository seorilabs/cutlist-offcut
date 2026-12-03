import { AnchoredBanner, useAppBootstrap } from "@seorilabs/app-mobile-kit";
import type { KeyValueStoragePort } from "@seorilabs/product-core";
import { Platform } from "react-native";

export { createAppTranslator, detectDeviceLocale } from "@seorilabs/app-mobile-kit";

const BANNER_ONLY = { maxAppOpenPerDay: 0 };

export function useRuntime(onHydrate: (storage: KeyValueStoragePort) => Promise<void>) {
  return useAppBootstrap({ appSlug: "cutlist-offcut", adPolicy: BANNER_ONLY, onHydrate });
}

export function ProjectBanner({ allowed }: { allowed: boolean }) {
  // Expo inlines public build variables in app code.
  const unitId = __DEV__ || Platform.OS !== "android"
    ? undefined
    : process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID?.trim() || undefined;
  return <AnchoredBanner canRequestAds={allowed} unitId={unitId} />;
}
