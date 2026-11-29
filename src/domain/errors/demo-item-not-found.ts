/** Signals that the expected editable demo item is missing or no longer matches its identity. */
export class DemoItemNotFoundError extends Error {
  constructor() {
    super("Synthetic demo item was not found.");
    this.name = "DemoItemNotFoundError";
  }
}
