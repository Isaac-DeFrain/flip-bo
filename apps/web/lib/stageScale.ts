export const STAGE_BASE_SIZE_PX = 512;

/** Matches `body { padding: 12px 0 }` in globals.css. */
export const STAGE_VIEWPORT_VERTICAL_PAD_PX = 24;

export function stageScaleForViewport(
  width: number,
  height: number,
  baseSize = STAGE_BASE_SIZE_PX,
  verticalPad = STAGE_VIEWPORT_VERTICAL_PAD_PX,
): number {
  const availableHeight = Math.max(0, height - verticalPad);
  if (baseSize <= 0) {
    return 1;
  }
  return Math.min(width / baseSize, availableHeight / baseSize);
}
