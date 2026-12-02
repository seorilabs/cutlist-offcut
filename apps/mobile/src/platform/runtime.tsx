import { AnchoredBanner, useAppBootstrap } from "@seorilabs/app-mobile-kit";
import type { KeyValueStoragePort } from "@seorilabs/product-core";

export { createAppTranslator, detectDeviceLocale } from "@seorilabs/app-mobile-kit";

const BANNER_ONLY = { maxAppOpenPerDay: 0 };

export function useRuntime(onHydrate: (storage: KeyValueStoragePort) => Promise<void>) {
  return useAppBootstrap({ appSlug: "cutlist-offcut", adPolicy: BANNER_ONLY, onHydrate });
}

export function ProjectBanner({ allowed }: { allowed: boolean }) {
  return <AnchoredBanner canRequestAds={allowed} />;
}
