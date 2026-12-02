import { useEffect, useRef, useState } from "react";
import { createBackupEnvelope, formatMessage, resolveSupportedLocale, type KeyValueStoragePort, type TranslationCatalog } from "@seorilabs/product-core";

const PREFIX = "cutlist-offcut:";

async function dumpAll() {
  const result: Record<string, string> = {};
  for (const key of Object.keys(localStorage)) {
    const value = localStorage.getItem(key);
    if (key.startsWith(PREFIX) && value !== null) result[key.slice(PREFIX.length)] = value;
  }
  return result;
}

const storage: KeyValueStoragePort = {
  async getString(key) { return localStorage.getItem(PREFIX + key); },
  async setString(key, value) { localStorage.setItem(PREFIX + key, value); },
  async deleteKey(key) { localStorage.removeItem(PREFIX + key); },
  async clearAll() {
    for (const key of Object.keys(await dumpAll())) localStorage.removeItem(PREFIX + key);
  },
};

export function detectDeviceLocale() {
  return resolveSupportedLocale(new URLSearchParams(location.search).get("lang") ?? navigator.language);
}

export function createAppTranslator(catalog: TranslationCatalog, locale = detectDeviceLocale()) {
  return (key: string, params?: Record<string, string | number>) => formatMessage(catalog, locale, key, params);
}

export function useRuntime(onHydrate: (storage: KeyValueStoragePort) => Promise<void>) {
  const hydrate = useRef(onHydrate);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void hydrate.current(storage).finally(() => setReady(true));
  }, []);
  return {
    ready, storage,
    consent: { canRequestAds: false, isPrivacyOptionsRequired: false },
    async openPrivacyOptions() {},
    async clearAllLocalData() { await storage.clearAll(); },
    async exportLocalBackup() {
      const envelope = createBackupEnvelope("cutlist-offcut", await dumpAll(), Date.now());
      const url = URL.createObjectURL(new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "cutlist-offcut-backup.json";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
}

// The web runtime exercises the application without contacting the native ads SDK.
export function ProjectBanner(_props: { allowed: boolean }) { return null; }
