import type { TrapType } from "../types";
import { createHammer } from "./hammer";
import { createSpikes } from "./spikes";
import type { TrapFactory } from "./trap";

export const TRAP_FACTORIES: Record<TrapType, TrapFactory> = {
  HAMMER: createHammer,
  SPIKE: createSpikes,
};
