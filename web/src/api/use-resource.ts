import { useEffect, useState } from "react";
import { api, errorMessage } from "./client";

type Result<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; message: string };

export function useResource<T>(path: string) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<{ path: string; revision: number; result: Result<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    void api<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResponse({ path, revision, result: { status: "ready", data } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResponse({ path, revision, result: { status: "error", message: errorMessage(error) } });
        }
      },
    );
    return () => controller.abort();
  }, [path, revision]);

  const state: Result<T> = response?.path === path && response.revision === revision
    ? response.result
    : { status: "loading" };
  return { state, reload: () => setRevision((value) => value + 1) };
}
