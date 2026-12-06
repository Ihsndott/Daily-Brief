import { useCallback, useEffect, useRef, useState } from "react";

export default function useSavedNewsSense(id, request) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [watchDuplicates, setWatchDuplicates] = useState(false);
  const sequence = useRef(0);

  const read = useCallback(async ({ signal, compare = false } = {}) => {
    const order = ++sequence.current;
    try {
      const result = await request(`/api/admin/newsense/analysis/${id}${compare ? "?compare=1" : ""}`, { signal });
      if (result.articleId === id && !signal?.aborted && sequence.current === order) {
        setData(result);
        setError("");
      }
      return result;
    } catch (failure) {
      if (!signal?.aborted && sequence.current === order) setError(failure.message || "Saved NewsSense results could not be retrieved.");
      throw failure;
    }
  }, [id, request]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void read({ signal: controller.signal }).catch(() => {});
    });
    return () => controller.abort();
  }, [read]);

  useEffect(() => {
    const controller = new AbortController();
    const check = () => void read({ signal: controller.signal, compare: watchDuplicates }).catch(() => {});
    const interval = setInterval(check, 30_000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", check);
      controller.abort();
    };
  }, [read, watchDuplicates]);

  function record(slot, result) {
    if (!result.saved) return;
    ++sequence.current;
    setData(previous => ({ ...previous, [slot]: result,
      ...(slot === "duplicateDetection" && { comparisonRevision: result.comparisonRevision }) }));
  }

  function watchComparison(revision) {
    setWatchDuplicates(true);
    if (revision) setData(previous => ({ ...previous, comparisonRevision: revision }));
  }

  return { data, error, read, record, watchDuplicates: watchComparison };
}

export function analysisSaveMessage(result) {
  if (result.saved) return "Saved Analysis";
  if (result.saveReason === "semantic_unavailable") return "Unsaved analysis. Gemini was unavailable, so the previous saved result was kept.";
  if (result.saveReason === "superseded") return "Unsaved analysis. Another request saved a newer result.";
  if (result.saveReason === "outdated") return "Unsaved analysis. The article or comparison set changed during this check.";
  if (result.saveReason === "storage_limit") return "Unsaved analysis. This result exceeds the storage limit or could not be validated for storage.";
  return "Unsaved analysis. This result could not be saved.";
}
