import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Utility function to merge Tailwind CSS classes safely.
 * Required by all shadcn/ui components and the Sidebar.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
