import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";
import { Blob as NodeBlob, File as NodeFile } from "node:buffer";
import { afterAll, afterEach, beforeAll, vi } from "vitest";

import { resetFieldDefinitionsFixture } from "./msw/handlers";
import { server } from "./msw/server";

// Parallel coverage runs slow jsdom; keep findBy*/waitFor aligned with ui testTimeout.
configure({ asyncUtilTimeout: 10_000 });
// jsdom replaces File/Blob with implementations that deadlock undici Request
// body reads (blob/arrayBuffer) on Node 22 — CI image. Keep Node's File/Blob.
Object.defineProperty(globalThis, "File", {
  value: NodeFile,
  configurable: true,
  writable: true,
});
Object.defineProperty(globalThis, "Blob", {
  value: NodeBlob,
  configurable: true,
  writable: true,
});
Object.defineProperty(window, "File", {
  value: NodeFile,
  configurable: true,
  writable: true,
});
Object.defineProperty(window, "Blob", {
  value: NodeBlob,
  configurable: true,
  writable: true,
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// jsdom lacks these browser APIs; Radix Popper / menus call them when open.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverStub;
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  server.resetHandlers();
  resetFieldDefinitionsFixture();
});

afterAll(() => {
  server.close();
});
