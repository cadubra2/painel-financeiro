import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** O `cn` do shadcn/ui: junta classes e resolve conflito do Tailwind (a última vence). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
