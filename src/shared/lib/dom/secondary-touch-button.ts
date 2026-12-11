import type { TouchEvent } from "react";

// Browsers can omit the click for a second finger while another holds a control.
// Touch events stay on their starting element, even when the finger slides off it.
const contacts = new WeakMap<HTMLButtonElement, Set<number>>();

function takeReleased(event: TouchEvent<HTMLButtonElement>) {
  const held = contacts.get(event.currentTarget);
  if (!held) return [];
  const released = Array.from(event.changedTouches).filter(touch => held.delete(touch.identifier));
  if (!held.size) contacts.delete(event.currentTarget);
  return released;
}

export const secondaryTouchButton = {
  onTouchStart(event: TouchEvent<HTMLButtonElement>) {
    if (event.touches.length < 2) return;
    const button = event.currentTarget;
    const held = contacts.get(button) ?? new Set<number>();
    for (const touch of Array.from(event.changedTouches)) held.add(touch.identifier);
    contacts.set(button, held);
  },
  onTouchCancel: takeReleased,
  onTouchEnd(event: TouchEvent<HTMLButtonElement>) {
    const released = takeReleased(event);
    if (!released.length) return;
    event.preventDefault(); // Suppress any native follow-up click for this tap.
    const button = event.currentTarget;
    if (released.some(touch => button.contains(button.ownerDocument.elementFromPoint(touch.clientX, touch.clientY)))) {
      button.click();
    }
  },
};
