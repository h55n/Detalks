/** One error type for the whole client, so a demo call and a real API call
 * can fail the same way. Kept in its own module because both the real client
 * and the demo client need it without importing each other. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
