export type RectLike = Pick<DOMRectReadOnly, 'left' | 'top' | 'right' | 'bottom'>;

/** Squared distance from (x, y) to the nearest point on `rect` (0 when inside). */
export function distanceSquaredToRect(x: number, y: number, rect: RectLike): number {
  const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
  const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
  return dx * dx + dy * dy;
}

/** Index of the element whose bounding box is closest to the pointer. */
export function closestIndexToPoint(
  x: number,
  y: number,
  elements: readonly (HTMLElement | null)[],
): number | null {
  let bestIndex: number | null = null;
  let bestDist = Infinity;

  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    if (!element) {
      continue;
    }

    const dist = distanceSquaredToRect(x, y, element.getBoundingClientRect());
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = index;
    }
  }

  return bestIndex;
}
