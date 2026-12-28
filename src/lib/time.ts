/** Sisa milidetik menuju `target` (jam server), dihitung dengan jam monoton client. */
export function remainingMs(target: string, serverNow: string, receivedAt: number, now: number): number {
  return Math.max(0, Date.parse(target) - Date.parse(serverNow) - (now - receivedAt))
}
