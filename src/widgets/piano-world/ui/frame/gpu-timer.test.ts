import { expect, it, vi } from "vitest";
import { gpuTimer } from "./gpu-timer";

function context() {
  const gl = {
    CURRENT_QUERY: 1, QUERY_RESULT_AVAILABLE: 2, QUERY_RESULT: 3,
    getExtension: () => ({ TIME_ELAPSED_EXT: 4, GPU_DISJOINT_EXT: 5 }),
    getQuery: vi.fn((): object | null => null),
    getParameter: vi.fn(() => false),
    getQueryParameter: vi.fn((_: object, id: number): boolean | number => id === 2 ? true : 3150000),
    beginQuery: vi.fn(), endQuery: vi.fn(), deleteQuery: vi.fn(), createQuery: vi.fn(() => ({})),
  };
  return { gl, timer: gpuTimer(gl as unknown as WebGL2RenderingContext)! };
}

it("does not block for results or start nested timer queries", () => {
  const { timer, gl } = context();
  expect(timer.begin(0)).toBeNull();
  timer.end();
  gl.getQueryParameter.mockReturnValueOnce(false);
  expect(timer.begin(16)).toBeNull();
  expect(gl.getQueryParameter).toHaveBeenCalledOnce();
  expect(timer.begin(32)).toBeCloseTo(3.15);
  expect(gl.beginQuery).toHaveBeenCalledOnce();
  expect(gl.deleteQuery).toHaveBeenCalledOnce();
  gl.getQuery.mockReturnValueOnce({});
  timer.begin(260);
  expect(gl.beginQuery).toHaveBeenCalledOnce();
  timer.dispose();
});

it("drops disjoint results and cleans up an active query on close", () => {
  const { timer, gl } = context();
  timer.begin(0);
  timer.end();
  gl.getParameter.mockReturnValueOnce(true);
  expect(timer.begin(16)).toBeNull();
  timer.begin(250);
  timer.dispose();
  expect(gl.endQuery).toHaveBeenCalledTimes(2);
  expect(gl.deleteQuery).toHaveBeenCalledTimes(2);
  expect(gpuTimer({} as WebGLRenderingContext)).toBeNull();
});
