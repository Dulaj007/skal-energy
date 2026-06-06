"use client";

import { createContext, useContext } from "react";
import type { Stage } from "@/stage/stage";

/** The 3D picture, or null while it loads and in browsers that cannot draw it. */
export const StageContext = createContext<Stage | null>(null);
export const useStage = () => useContext(StageContext);
