import { useEffect, useState } from "react";
import { FrameMetrics } from "../frame/frame-metrics";

export function useWorldMetrics() {
  const [metrics] = useState(() => new FrameMetrics());
  const [performanceOpen, setOpen] = useState(() => new URLSearchParams(window.location.search).get("perf") === "1");
  useEffect(() => {
    metrics.restore();
    // Coalesce local writes and keep them outside the render loop.
    const flush = () => metrics.flush();
    const id = window.setInterval(flush, 5000);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [metrics]);
  return { metrics, performanceOpen, togglePerformance: () => setOpen((value) => !value) };
}
