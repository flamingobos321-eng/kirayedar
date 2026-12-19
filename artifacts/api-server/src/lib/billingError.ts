/** Safe, client-facing domain errors; keep independent of database/provider modules. */
export class BillingError extends Error {
  constructor(message: string, readonly status = 409) { super(message); }
}
