import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  adjectives,
  animals,
  colors,
  uniqueNamesGenerator,
} from "unique-names-generator";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A game's name and address, like "lazy-green-otter". */
export function newSlug() {
  return uniqueNamesGenerator({
    dictionaries: [adjectives, colors, animals],
    separator: "-",
    style: "lowerCase",
  });
}

/** Whether people here swipe and tap, or point and click. */
export const isTouch = () => window.matchMedia("(pointer: coarse)").matches;
