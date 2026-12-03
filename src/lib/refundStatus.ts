/** Fields the refund flow sets on orders, bookings and partnerships. */
export interface RefundableRow {
  status: string;
  refund_requested_at?: string | null;
  refunded_at?: string | null;
}

/**
 * The status to show for a marketplace record. A record whose payment was
 * returned reads "refunded" (or "refund pending" until Paystack confirms it)
 * instead of a bare "cancelled" or "declined".
 */
export function displayStatus(row: RefundableRow): string {
  if (row.refunded_at) return "refunded";
  if (row.refund_requested_at) return "refund pending";
  return row.status;
}
