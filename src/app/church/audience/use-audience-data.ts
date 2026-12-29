"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScriptureNavigationEdge } from "@/domain/scripture/navigation";
import type {
  ScriptureSearch,
  ScriptureSearchItem,
} from "@/domain/scripture/search";
import { parseJsonResponse } from "../client-api";

const CHECK_INTERVAL_MS = 30_000;
const RETRY_INTERVAL_MS = 5_000;
const CHECK_TIMEOUT_MS = 10_000;

export type AudienceStatus = "loading" | "ready" | "reconnecting" | "error";
export type AudienceDirection = "previous" | "next";

export function useAudienceData(selection: ScriptureSearch) {
  const [current, setCurrent] = useState<ScriptureSearchItem | null>(null);
  const [status, setStatus] = useState<AudienceStatus>("loading");
  const [message, setMessage] = useState("");
  const currentRef = useRef<ScriptureSearchItem | null>(null);
  const access = useRef<"active" | "reconnecting" | "stopped">("active");
  const navigationQueue = useRef(Promise.resolve());
  const navigationEpoch = useRef(0);

  const failClosed = useCallback(() => {
    access.current = "stopped";
    currentRef.current = null;
    setCurrent(null);
    setStatus("error");
    setMessage("セッションを確認できないため、表示を終了しました。");
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const query = new URLSearchParams({
          book: selection.book,
          chapter: String(selection.chapter),
          endVerse: String(selection.endVerse),
          language: selection.language,
          startVerse: String(selection.startVerse),
        });
        const response = await fetch(`/api/scripture/search?${query}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!active) return;
        if (response.status === 401 || response.status === 403) {
          failClosed();
          return;
        }
        const result = await parseJsonResponse<{
          items: ScriptureSearchItem[];
        }>(response, "search unavailable");
        const first = result.items[0];
        if (!first) throw new Error("search empty");
        if (!active || access.current !== "active") return;
        currentRef.current = first;
        setCurrent(first);
        setStatus("ready");
      } catch {
        if (!active || access.current !== "active") return;
        setStatus("error");
        setMessage("投影する御言葉を読み込めませんでした。");
      }
    });
    return () => {
      active = false;
    };
  }, [failClosed, selection]);

  useEffect(() => {
    let active = true;
    let checking = false;
    const stopped = () => access.current === "stopped";
    let timer: number;
    function scheduleCheck() {
      timer = window.setTimeout(
        verifySession,
        access.current === "reconnecting"
          ? RETRY_INTERVAL_MS
          : CHECK_INTERVAL_MS,
      );
    }
    async function verifySession() {
      if (checking || stopped()) return;
      checking = true;
      window.clearTimeout(timer);
      let code: number;
      try {
        const response = await fetch("/api/church/session", {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        });
        code = response.status;
      } catch {
        code = 0;
      }
      checking = false;
      if (!active || stopped()) return;
      if (code === 204) {
        if (access.current === "reconnecting") {
          access.current = "active";
          setStatus("ready");
        }
      } else if (
        currentRef.current &&
        (code === 0 || code === 408 || code === 429 || code >= 500)
      ) {
        // Freeze only the displayed verse. Pending and queued moves belong to
        // the previous authorization window, even after a successful retry.
        access.current = "reconnecting";
        navigationEpoch.current++;
        navigationQueue.current = Promise.resolve();
        setStatus("reconnecting");
      } else {
        failClosed();
        return;
      }
      scheduleCheck();
    }
    function verifyWhenVisible() {
      if (document.visibilityState === "visible") void verifySession();
    }
    scheduleCheck();
    window.addEventListener("online", verifySession);
    document.addEventListener("visibilitychange", verifyWhenVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", verifySession);
      document.removeEventListener("visibilitychange", verifyWhenVisible);
    };
  }, [failClosed]);

  const navigate = useCallback(
    (direction: AudienceDirection) => {
      const epoch = navigationEpoch.current;
      const canApply = () =>
        access.current === "active" && epoch === navigationEpoch.current;
      navigationQueue.current = navigationQueue.current.then(async () => {
        const item = currentRef.current;
        if (!item || !canApply()) return;
        try {
          const query = new URLSearchParams({
            book: item.location.book,
            chapter: String(item.location.chapter),
            direction,
            language: selection.language,
            verse: String(item.location.verse),
          });
          const response = await fetch(`/api/scripture/navigate?${query}`, {
            cache: "no-store",
            headers: { Accept: "application/json" },
          });
          if (response.status === 401 || response.status === 403) {
            failClosed();
            return;
          }
          const result = await parseJsonResponse<{
            edge: ScriptureNavigationEdge | null;
            item: ScriptureSearchItem | null;
          }>(response, "navigation unavailable");
          if (!result.item || !canApply()) return;
          currentRef.current = result.item;
          setCurrent(result.item);
          setMessage("");
        } catch {
          if (canApply()) setMessage("前後の御言葉へ移動できませんでした。");
        }
      });
    },
    [failClosed, selection.language],
  );

  return {
    current,
    failClosed,
    isAuthorized: useCallback(() => access.current === "active", []),
    message,
    navigate,
    status,
  };
}
