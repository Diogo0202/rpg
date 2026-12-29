import { SHADOWLORDS_CREDIT } from "./shadowlords-creation-data.ts";

export type SystemCredit = typeof SHADOWLORDS_CREDIT;

/** Licence credit shown on the sheet view, keyed by template system_key. */
const SYSTEM_CREDITS: Record<string, SystemCredit> = { shadowlords: SHADOWLORDS_CREDIT };

export function systemCredit(systemKey: string | null | undefined): SystemCredit | null {
  return systemKey && Object.prototype.hasOwnProperty.call(SYSTEM_CREDITS, systemKey) ? SYSTEM_CREDITS[systemKey] : null;
}
