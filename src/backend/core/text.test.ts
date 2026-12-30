import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { asText, textOrNull } from "./text";

describe("textOrNull / asText", () => {
  it.each([
    { value: "a", text: "a" },
    { value: "", text: "" },
    { value: 3, text: "3" },
    { value: false, text: "false" },
    { value: BigInt(10), text: "10" },
  ])("writes $value out as $text", ({ value, text }) => {
    expect(textOrNull(value)).toBe(text);
    expect(asText(value)).toBe(text);
  });

  it.each([null, undefined, { a: 1 }, [1], Symbol("s")])(
    "gives no text for %s",
    (value) => {
      expect(textOrNull(value)).toBeNull();
      expect(asText(value)).toBe("");
    },
  );
});
