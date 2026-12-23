/** A small tap you can feel. */
export function buzz(pattern: number | number[] = 8) {
  if (navigator.vibrate) {
    navigator.vibrate(pattern);
    return;
  }
  // iPhones have no vibration API, but flipping a native switch gives a tick.
  const label = document.createElement("label");
  label.ariaHidden = "true";
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.append(input);
  document.head.append(label);
  label.click();
  label.remove();
}
