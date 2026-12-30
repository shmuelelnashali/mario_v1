import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "next-themes";
import { afterEach, describe, expect, it } from "vitest";

import { ThemeToggleMenuItem } from "./theme-toggle-menu-item";
import { copy } from "@/shared/copy";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { TooltipProvider } from "@/shared/ui/tooltip";

afterEach(() => {
  cleanup();
  document.documentElement.className = "";
  window.localStorage.clear();
});

function renderOpenMenu(defaultTheme: "light" | "dark") {
  render(
    <ThemeProvider
      attribute="class"
      defaultTheme={defaultTheme}
      enableSystem={false}
    >
      <TooltipProvider>
        <DropdownMenu open>
          <DropdownMenuTrigger>menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <ThemeToggleMenuItem />
          </DropdownMenuContent>
        </DropdownMenu>
      </TooltipProvider>
    </ThemeProvider>,
  );
}

describe("ThemeToggleMenuItem", () => {
  it("switches from light to dark when selected", async () => {
    const user = userEvent.setup();
    renderOpenMenu("light");

    await user.click(screen.getByRole("menuitem", { name: copy.theme.toggle }));

    expect(document.documentElement).toHaveClass("dark");
  });

  it("switches from dark back to light when selected", async () => {
    const user = userEvent.setup();
    renderOpenMenu("dark");

    await user.click(screen.getByRole("menuitem", { name: copy.theme.toggle }));

    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("keeps the menu open after toggling so the change is visible", async () => {
    const user = userEvent.setup();
    renderOpenMenu("light");

    await user.click(screen.getByRole("menuitem", { name: copy.theme.toggle }));

    expect(
      screen.getByRole("menuitem", { name: copy.theme.toggle }),
    ).toBeInTheDocument();
  });

  it("shows a floating label on hover", async () => {
    const user = userEvent.setup();
    renderOpenMenu("light");

    await user.hover(screen.getByRole("menuitem", { name: copy.theme.toggle }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      copy.theme.toggle,
    );
  });
});
