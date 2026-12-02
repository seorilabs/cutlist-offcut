import { useRef, useState } from "react";
import type { KeyValueStoragePort, Workshop } from "@seorilabs/product-core";
import type { Draft } from "./draft";

const KEY = "workshop.v1";
const EMPTY: Workshop<Draft> = { projects: [], offcuts: [] };

export function useWorkshop() {
  const [workshop, setWorkshop] = useState(EMPTY);
  const [error, setError] = useState("");
  const [unreadable, setUnreadable] = useState(false);
  const current = useRef(EMPTY);
  const tail = useRef<Promise<unknown>>(Promise.resolve());

  function publish(next: Workshop<Draft>) {
    current.current = next;
    setWorkshop(next);
  }

  async function load(storage: KeyValueStoragePort) {
    try {
      const raw = await storage.getString(KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Workshop<Draft>;
      if (!Array.isArray(saved.projects) || !Array.isArray(saved.offcuts)) throw new Error();
      publish(saved);
      setUnreadable(false);
    } catch {
      setUnreadable(true);
      setError("load-error");
    }
  }

  function enqueue(operation: () => Promise<void>) {
    const result = tail.current.then(operation);
    tail.current = result.catch(() => undefined);
    return result;
  }

  function commit(storage: KeyValueStoragePort, edit: (previous: Workshop<Draft>) => Workshop<Draft>) {
    return enqueue(async () => {
      if (unreadable) throw new Error("load-error");
      const previous = current.current;
      const next = edit(previous);
      if (next === previous) return;
      try {
        await storage.setString(KEY, JSON.stringify(next));
      } catch {
        throw new Error("save-error");
      }
      publish(next);
    });
  }

  function clear(clearStorage: () => Promise<void>) {
    return enqueue(async () => {
      await clearStorage();
      publish(EMPTY);
      setUnreadable(false);
    });
  }

  return { workshop, load, commit, clear, error, setError, unreadable };
}
