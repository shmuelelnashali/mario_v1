import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "./login-form";
import { copy } from "@/shared/copy";

const replace = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace,
    refresh,
  }),
}));

vi.mock("../api/auth-session", () => ({
  loginWithPassword: vi.fn(),
}));

import { loginWithPassword } from "../api/auth-session";

afterEach(() => {
  cleanup();
  replace.mockReset();
  refresh.mockReset();
  vi.mocked(loginWithPassword).mockReset();
});

describe("LoginForm", () => {
  it("submits credentials and navigates on success", async () => {
    const user = userEvent.setup();
    vi.mocked(loginWithPassword).mockResolvedValue({
      data: { ok: true },
      error: undefined,
      response: new Response(null, { status: 200 }),
    } as Awaited<ReturnType<typeof loginWithPassword>>);

    render(<LoginForm nextPath="/docs/api" />);

    await user.type(screen.getByLabelText(copy.auth.email), "ada@example.com");
    await user.type(screen.getByLabelText(copy.auth.password), "secret-pass");
    await user.click(screen.getByRole("button", { name: copy.auth.submit }));

    await waitFor(() => {
      expect(loginWithPassword).toHaveBeenCalledWith({
        email: "ada@example.com",
        password: "secret-pass",
      });
      expect(replace).toHaveBeenCalledWith("/docs/api");
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("shows invalid credentials on 401", async () => {
    const user = userEvent.setup();
    vi.mocked(loginWithPassword).mockResolvedValue({
      data: undefined,
      error: { title: "Unauthorized" },
      response: new Response(null, { status: 401 }),
    } as Awaited<ReturnType<typeof loginWithPassword>>);

    render(<LoginForm />);

    await user.type(screen.getByLabelText(copy.auth.email), "ada@example.com");
    await user.type(screen.getByLabelText(copy.auth.password), "wrong");
    await user.click(screen.getByRole("button", { name: copy.auth.submit }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.auth.invalidCredentials,
    );
    expect(replace).not.toHaveBeenCalled();
  });
});
