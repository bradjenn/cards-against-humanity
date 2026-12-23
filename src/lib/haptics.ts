/** A small tap you can feel. Does nothing on iPhones, which don't allow it. */
export function buzz(pattern: number | number[] = 8) {
  navigator.vibrate?.(pattern);
}
