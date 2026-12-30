import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LogoutMenuItem } from "./logout-menu-item";
import { copy } from "@/shared/copy";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

const replace = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace,
    refresh,
  }),
}));

vi.mock("../api/auth-session", () => ({
  logoutCurrentSession: vi.fn(),
}));

import { logoutCurrentSession } from "../api/auth-session";

afterEach(() => {
  cleanup();
  replace.mockReset();
  refresh.mockReset();
  vi.mocked(logoutCurrentSession).mockReset();
});

function renderOpenMenu() {
  render(
    <DropdownMenu open>
      <DropdownMenuTrigger>menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <LogoutMenuItem />
      </DropdownMenuContent>
    </DropdownMenu>,
  );
}

describe("LogoutMenuItem", () => {
  it("logs out and navigates to login", async () => {
    const user = userEvent.setup();
    vi.mocked(logoutCurrentSession).mockResolvedValue({
      data: { ok: true },
      error: undefined,
      response: new Response(null, { status: 200 }),
    } as Awaited<ReturnType<typeof logoutCurrentSession>>);

    renderOpenMenu();
    await user.click(screen.getByRole("menuitem", { name: copy.auth.logout }));

    await waitFor(() => {
      expect(logoutCurrentSession).toHaveBeenCalled();
      expect(replace).toHaveBeenCalledWith("/login");
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("stays put and turns the item into a retry when logout fails", async () => {
    const user = userEvent.setup();
    vi.mocked(logoutCurrentSession).mockResolvedValue({
      data: undefined,
      error: { title: "Unauthorized" },
      response: new Response(null, { status: 401 }),
    } as Awaited<ReturnType<typeof logoutCurrentSession>>);

    renderOpenMenu();
    await user.click(screen.getByRole("menuitem", { name: copy.auth.logout }));

    expect(
      await screen.findByRole("menuitem", { name: copy.auth.logoutFailed }),
    ).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the failure in the item when the logout request throws", async () => {
    const user = userEvent.setup();
    vi.mocked(logoutCurrentSession).mockRejectedValue(new Error("network"));

    renderOpenMenu();
    await user.click(screen.getByRole("menuitem", { name: copy.auth.logout }));

    expect(
      await screen.findByRole("menuitem", { name: copy.auth.logoutFailed }),
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
