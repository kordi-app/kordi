import { createContext } from "react";
import type { IUniform, Vector3 } from "three";

/** One world-scoped uniform: landing x/z, and 0=hidden, 1=sea, 2=stream. */
export const CastPreviewContext = createContext<IUniform<Vector3> | null>(null);
