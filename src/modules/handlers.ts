import type { DocKey } from "@/types/defs";
import { accountingHandlers } from "./accounting/posting";
import { equipmentHandlers } from "./equipment/posting";
import type { Handler } from "./handler";
import { inventoryHandlers } from "./inventory/posting";
import { purchasingHandlers } from "./purchasing/posting";

export const HANDLERS: Record<Exclude<DocKey, "EDIT_REQUEST">, Handler> = { ...inventoryHandlers, ...equipmentHandlers, ...purchasingHandlers, ...accountingHandlers };
