import "server-only";

/**
 * Why a Commit cannot be published until someone changes something: a missing
 * account, a feature class that does not fit the standard. Not retried.
 */
export class PublishError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublishError";
  }
}
