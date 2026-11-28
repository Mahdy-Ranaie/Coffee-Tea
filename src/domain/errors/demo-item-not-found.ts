export class DemoItemNotFoundError extends Error {
  constructor() {
    super("Synthetic demo item was not found.");
    this.name = "DemoItemNotFoundError";
  }
}
