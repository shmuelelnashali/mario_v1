import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";

import { FeatureCard } from "./feature-card";

const text = copy.map.featureCard;

describe("FeatureCard", () => {
  afterEach(() => {
    cleanup();
  });

  it("names the feature, says the filter hides it and lists its columns", () => {
    render(
      <FeatureCard
        marioId="MRO-7"
        properties={{ city: "Haifa", note: null }}
        onClose={vi.fn()}
      />,
    );

    const card = screen.getByRole("dialog", { name: text.title });
    expect(card).toHaveTextContent(`${text.featurePrefix} MRO-7`);
    expect(card).toHaveTextContent(text.hiddenByFilter);
    expect(screen.getByText("city").nextElementSibling).toHaveTextContent(
      "Haifa",
    );
    expect(screen.getByText("note").nextElementSibling).toHaveTextContent("—");
  });

  it("closes from its close button", async () => {
    const onClose = vi.fn();
    render(<FeatureCard marioId="MRO-7" properties={{}} onClose={onClose} />);

    await userEvent.click(screen.getByRole("button", { name: text.close }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
