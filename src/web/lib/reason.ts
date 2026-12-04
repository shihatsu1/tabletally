export function reasoned(reason: string | null): { 'aria-disabled'?: 'true'; 'data-reason'?: string } {
  return reason ? { 'aria-disabled': 'true', 'data-reason': reason } : {};
}
