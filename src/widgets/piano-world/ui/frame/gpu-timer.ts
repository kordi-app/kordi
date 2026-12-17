type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

/** At most one outstanding WebGL2 query. Never wait for the GPU or reuse
 * invalid timings after a clock reset. No extension means no GPU value. */
export function gpuTimer(context: WebGLRenderingContext | WebGL2RenderingContext) {
  if (!("createQuery" in context)) return null;
  const gl = context;
  const ext: TimerExtension | null = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!ext) return null;
  const target = ext.TIME_ELAPSED_EXT;
  let query: WebGLQuery | null = null;
  let running = false;
  let next = 0;
  let latest: number | null = null;
  function end() {
    if (!running) return;
    gl.endQuery(target);
    running = false;
  }
  function dispose() {
    end();
    if (query) gl.deleteQuery(query);
    query = null;
    latest = null;
  }
  return {
    begin(now: number) {
      if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
        const ns = disjoint ? 0 : gl.getQueryParameter(query, gl.QUERY_RESULT);
        latest = Number.isFinite(ns) && ns > 0 ? ns / 1e6 : null;
        gl.deleteQuery(query);
        query = null;
      }
      if (!query && now >= next) {
        next = now + 250;
        if (!gl.getQuery(target, gl.CURRENT_QUERY)) {
          query = gl.createQuery();
          if (query) {
            gl.beginQuery(target, query);
            running = true;
          }
        }
      }
      return latest;
    },
    end, dispose,
  };
}
