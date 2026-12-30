import type { TrapType } from "../types";
import { createCat } from "./cat";
import { createCursor } from "./cursor";
import { createDrop } from "./drop";
import { createHammer } from "./hammer";
import { createSpikes } from "./spikes";
import type { TrapFactory } from "./trap";

export const TRAP_FACTORIES: Record<TrapType, TrapFactory> = {
  HAMMER: createHammer,
  SPIKE: createSpikes,
  CAT: createCat,
  DROP: createDrop,
  CURSOR: createCursor,
};
