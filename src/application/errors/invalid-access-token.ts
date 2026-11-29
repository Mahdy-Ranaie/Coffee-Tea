/** Public verification failure that avoids exposing detailed token rejection reasons. */
export class InvalidAccessTokenError extends Error {
  constructor() {
    super("Invalid access token.");
    this.name = "InvalidAccessTokenError";
  }
}
