import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "./app-shell";
import { copy } from "@/shared/copy";
import { DropdownMenuItem } from "@/shared/ui/dropdown-menu";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { server } from "../../../../../tests/msw/server";

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/features/auth", () => ({
  LogoutMenuItem: () => <DropdownMenuItem>{copy.auth.logout}</DropdownMenuItem>,
}));

afterEach(() => {
  cleanup();
  navigation.pathname = "/";
});

const meRequests = vi.fn();

/** The signed-in user, holding these permissions in one team. */
function signInWith(permissions: string[]) {
  meRequests.mockClear();
  server.use(
    http.get("/api/auth/me", () => {
      meRequests();
      return HttpResponse.json({
        id: "USR-1",
        email: "ada@example.com",
        display_name: "Ada",
        is_super_admin: false,
        global_permissions: [],
        memberships: [{ team_id: "TEAM-1", title: null, permissions }],
      });
    }),
  );
}

function renderShell() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // A fresh element each time, so a rerender picks up a changed pathname.
  const buildTree = () => (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppShell user={{ displayName: "Ada", email: "ada@example.com" }}>
          <p>Shell content</p>
        </AppShell>
      </TooltipProvider>
    </QueryClientProvider>
  );
  const view = render(buildTree());
  return { rerenderShell: () => view.rerender(buildTree()) };
}

async function leaveTablesNav() {
  await userEvent
    .setup()
    .click(
      screen.getByRole("button", { name: copy.shell.catalogTablesNav.back }),
    );
}

function getSidebarTrigger(): HTMLElement {
  const sidebar = screen.getByRole("complementary", {
    name: copy.shell.mobileSidebarTitle,
  });
  const trigger = sidebar.querySelector<HTMLElement>(
    '[data-slot="sidebar-trigger"]',
  );
  if (!trigger) {
    throw new Error("sidebar trigger not found");
  }
  return trigger;
}

function getCatalogsToggle(): HTMLElement {
  return screen.getByRole("button", { name: copy.shell.catalogsNav.toggle });
}

describe("AppShell", () => {
  it("renders navigation, sidebar, and main content", () => {
    renderShell();

    expect(
      screen.getByRole("navigation", { name: copy.shell.navigation }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", {
        name: copy.shell.mobileSidebarTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toContainElement(
      screen.getByText("Shell content"),
    );
    expect(
      screen.getByRole("link", { name: copy.shell.nav.home }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("button", { name: copy.shell.nav.upload }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getAllByRole("button", { name: copy.shell.toggleSidebar }).length,
    ).toBeGreaterThan(0);
  });

  it("shows the approvals page only to a team lead", async () => {
    signInWith(["update_table"]);
    renderShell();
    // The admin list is filtered by the same answer, so wait for it.
    await waitFor(() => {
      expect(meRequests).toHaveBeenCalled();
    });
    expect(
      screen.queryByRole("link", { name: copy.shell.nav.approvals }),
    ).not.toBeInTheDocument();
    cleanup();

    signInWith(["publish"]);
    renderShell();
    expect(
      await screen.findByRole("link", { name: copy.shell.nav.approvals }),
    ).toHaveAttribute("href", "/approvals");
  });

  it("lists top-level navigation items in the agreed order", async () => {
    signInWith(["publish"]);
    renderShell();
    await screen.findByRole("link", { name: copy.shell.nav.approvals });

    const nav = screen.getByRole("navigation", { name: copy.shell.navigation });
    expect(screen.queryByText(copy.shell.navigation)).not.toBeInTheDocument();
    const labels = Array.from(
      nav.querySelectorAll('[data-sidebar="menu-button"]'),
    ).map((element) => element.textContent);

    expect(labels).toEqual([
      copy.shell.nav.home,
      copy.shell.nav.upload,
      copy.shell.nav.files,
      copy.shell.nav.catalogs,
      copy.shell.nav.approvals,
      copy.shell.nav.admin,
    ]);
  });

  it("links the files item to the datasets page", () => {
    renderShell();

    expect(
      screen.getByRole("link", { name: copy.shell.nav.files }),
    ).toHaveAttribute("href", "/datasets");
  });

  it("shows the user menu in the page header, not in the sidebar", () => {
    renderShell();

    const sidebar = screen.getByRole("complementary", {
      name: copy.shell.mobileSidebarTitle,
    });
    const userMenuButton = screen.getByRole("button", {
      name: new RegExp(`Ada.*${copy.shell.userMenu}`),
    });

    expect(screen.getByRole("main")).toContainElement(userMenuButton);
    expect(sidebar).not.toContainElement(userMenuButton);
    expect(within(userMenuButton).getByText("Ada")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.theme.toggle }),
    ).not.toBeInTheDocument();
  });

  it("puts the theme toggle in the user menu on the same row as logout", async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`Ada.*${copy.shell.userMenu}`),
      }),
    );

    const logout = await screen.findByRole("menuitem", {
      name: copy.auth.logout,
    });
    const themeToggle = screen.getByRole("menuitem", {
      name: copy.theme.toggle,
    });
    const logoutRow = logout.parentElement?.parentElement;
    expect(logoutRow).toBe(themeToggle.parentElement);
    // Logout comes first in DOM order, so in RTL the toggle sits on the left.
    expect(
      logout.compareDocumentPosition(themeToggle) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("reveals the user email only after the user menu is opened", async () => {
    const user = userEvent.setup();
    renderShell();

    expect(screen.queryByText("ada@example.com")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`Ada.*${copy.shell.userMenu}`),
      }),
    );

    expect(await screen.findByText("ada@example.com")).toBeInTheDocument();
  });

  it("toggles the sidebar from inside it and flips the trigger icon", async () => {
    const user = userEvent.setup();
    renderShell();

    const trigger = getSidebarTrigger();
    expect(trigger.querySelector("svg")).toHaveClass("lucide-panel-left-close");

    await user.click(trigger);

    expect(trigger.querySelector("svg")).toHaveClass("lucide-panel-left-open");
  });

  it("shows the coming-soon hint on a placeholder item while collapsed", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(getSidebarTrigger());

    await user.hover(
      screen.getByRole("button", { name: copy.shell.nav.upload }),
    );

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      `${copy.shell.nav.upload} · ${copy.shell.comingSoon}`,
    );
  });

  it("keeps logout hidden until the user menu is opened", async () => {
    const user = userEvent.setup();
    renderShell();

    expect(
      screen.queryByRole("menuitem", { name: copy.auth.logout }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`Ada.*${copy.shell.userMenu}`),
      }),
    );

    expect(
      await screen.findByRole("menuitem", { name: copy.auth.logout }),
    ).toBeInTheDocument();
  });

  it("expands the admin item into its three sub-items, the library being a link", async () => {
    const user = userEvent.setup();
    renderShell();

    const admin = screen.getByRole("button", { name: copy.shell.nav.admin });
    expect(admin).toHaveClass("text-base");
    expect(admin).toHaveAttribute("data-active", "false");
    expect(admin).toHaveAttribute("aria-expanded", "false");

    expect(
      screen.queryByRole("link", { name: copy.shell.nav.adminFieldLibrary }),
    ).not.toBeInTheDocument();

    await user.click(admin);

    expect(admin).toHaveAttribute("aria-expanded", "true");
    expect(admin).toHaveAttribute("data-active", "true");
    expect(
      screen.getByRole("link", { name: copy.shell.nav.adminFieldLibrary }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: copy.shell.nav.adminUsersAndPermissions,
      }),
    ).toHaveAttribute("href", "/admin/users");
    expect(
      screen.getByRole("button", { name: copy.shell.nav.adminReportsAndBi }),
    ).toBeInTheDocument();
  });

  it("keeps the admin section open and marks the field library when it is the current page", () => {
    navigation.pathname = "/admin/field-library";
    renderShell();

    const admin = screen.getByRole("button", { name: copy.shell.nav.admin });
    expect(admin).toHaveAttribute("data-active", "true");
    expect(admin).toHaveAttribute("aria-expanded", "true");

    // The breadcrumb's current page shares the name; only the nav entry has an href.
    const navLink = screen
      .getAllByRole("link", { name: copy.shell.nav.adminFieldLibrary })
      .find((link) => link.hasAttribute("href"));

    expect(navLink).toHaveAttribute("href", "/admin/field-library");
    expect(navLink).toHaveAttribute("aria-current", "page");
    expect(navLink).toHaveAttribute("data-active", "true");
    expect(navLink?.className).toContain("data-active:font-medium");
    expect(navLink?.className).toContain("data-[size=md]:text-base");
  });

  it("collapses a section on the current child route while keeping the parent marked active", async () => {
    const user = userEvent.setup();
    navigation.pathname = "/admin/users";
    renderShell();

    const admin = screen.getByRole("button", { name: copy.shell.nav.admin });
    expect(admin).toHaveAttribute("aria-expanded", "true");
    expect(admin).toHaveAttribute("data-active", "true");

    const navUsersLink = screen
      .getAllByRole("link", {
        name: copy.shell.nav.adminUsersAndPermissions,
      })
      .find((link) => link.hasAttribute("href"));
    expect(navUsersLink).toHaveAttribute("href", "/admin/users");
    expect(navUsersLink).toHaveAttribute("aria-current", "page");

    await user.click(admin);

    expect(admin).toHaveAttribute("aria-expanded", "false");
    expect(admin).toHaveAttribute("data-active", "true");
    expect(
      screen
        .queryAllByRole("link", {
          name: copy.shell.nav.adminUsersAndPermissions,
        })
        .find((link) => link.hasAttribute("href")),
    ).toBeUndefined();
  });

  it("expands the sidebar and opens the list when a catalog is clicked while collapsed", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(getSidebarTrigger());
    const sidebarRoot = document.querySelector('[data-slot="sidebar"]');
    expect(sidebarRoot).toHaveAttribute("data-state", "collapsed");

    await user.click(
      screen.getByRole("button", { name: copy.shell.nav.admin }),
    );

    expect(sidebarRoot).toHaveAttribute("data-state", "expanded");
    expect(
      screen.getByRole("link", { name: copy.shell.nav.adminFieldLibrary }),
    ).toBeInTheDocument();
  });

  it("links the catalogs item to its page even when there are no catalogs", () => {
    server.use(
      http.get("/api/catalogs", () => HttpResponse.json({ items: [] })),
    );
    renderShell();

    expect(
      screen.getByRole("link", { name: copy.shell.nav.catalogs }),
    ).toHaveAttribute("href", "/catalogs");
  });

  it("marks the catalogs page as current and opens the list on it", () => {
    navigation.pathname = "/catalogs";
    renderShell();

    const nav = screen.getByRole("navigation", { name: copy.shell.navigation });
    expect(
      within(nav).getByRole("link", { name: copy.shell.nav.catalogs }),
    ).toHaveAttribute("aria-current", "page");
    expect(getCatalogsToggle()).toHaveAttribute("aria-expanded", "true");
  });

  it("lists the catalogs from the API as links when the catalogs item is expanded", async () => {
    const user = userEvent.setup();
    renderShell();

    const catalogs = screen.getByRole("link", {
      name: copy.shell.nav.catalogs,
    });
    const toggle = getCatalogsToggle();
    expect(catalogs).toHaveClass("text-base");
    expect(catalogs).toHaveAttribute("data-active", "false");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(catalogs).toHaveAttribute("data-active", "true");
    expect(
      await screen.findByRole("link", { name: "Catalog One" }),
    ).toHaveAttribute("href", "/catalogs/CAT-TEST-1");
    expect(screen.getByRole("link", { name: "Catalog Two" })).toHaveAttribute(
      "href",
      "/catalogs/CAT-TEST-2",
    );
  });

  it("marks the current catalog and keeps the list open when the URL is inside a catalog", async () => {
    navigation.pathname = "/catalogs/CAT-TEST-2/tables";
    renderShell();
    await leaveTablesNav();

    const nav = screen.getByRole("navigation", { name: copy.shell.navigation });
    const catalogs = within(nav).getByRole("link", {
      name: copy.shell.nav.catalogs,
    });
    expect(catalogs).toHaveAttribute("data-active", "true");
    expect(catalogs).not.toHaveAttribute("aria-current");
    expect(getCatalogsToggle()).toHaveAttribute("aria-expanded", "true");
    const currentCatalog = await within(nav).findByRole("link", {
      name: "Catalog Two",
    });
    expect(currentCatalog).toHaveAttribute("aria-current", "page");
    expect(currentCatalog).toHaveAttribute("data-active", "true");
    expect(currentCatalog.className).toContain("data-active:font-medium");
    expect(currentCatalog.className).toContain("data-[size=md]:text-base");
    expect(
      within(nav).getByRole("link", { name: "Catalog One" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("keeps home as the current page while an expanded section is also marked active", async () => {
    const user = userEvent.setup();
    renderShell();

    const toggle = getCatalogsToggle();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("link", { name: copy.shell.nav.catalogs }),
    ).toHaveAttribute("data-active", "true");

    expect(
      screen.getByRole("link", { name: copy.shell.nav.home }),
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: copy.shell.nav.home })).toHaveClass(
      "text-base",
    );
  });

  it("shows an empty message when there are no catalogs", async () => {
    server.use(
      http.get("/api/catalogs", () => HttpResponse.json({ items: [] })),
    );
    const user = userEvent.setup();
    renderShell();

    await user.click(getCatalogsToggle());

    expect(
      await screen.findByText(copy.shell.catalogsNav.empty),
    ).toBeInTheDocument();
  });

  it("shows an error with a retry that reloads the catalogs", async () => {
    server.use(
      http.get("/api/catalogs", () => new HttpResponse(null, { status: 500 }), {
        once: true,
      }),
    );
    const user = userEvent.setup();
    renderShell();

    await user.click(getCatalogsToggle());
    expect(
      await screen.findByText(copy.shell.catalogsNav.error),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: copy.shell.catalogsNav.retry }),
    );

    expect(
      await screen.findByRole("link", { name: "Catalog One" }),
    ).toBeInTheDocument();
  });

  it("replaces the main nav with the catalog's tables inside a catalog", async () => {
    navigation.pathname = "/catalogs/CAT-TEST-1";
    renderShell();

    expect(
      screen.queryByRole("navigation", { name: copy.shell.navigation }),
    ).not.toBeInTheDocument();
    const tablesNav = screen.getByRole("navigation", {
      name: copy.catalogs.tabs.tables,
    });
    expect(await within(tablesNav).findByText("Roads")).toBeInTheDocument();
    expect(within(tablesNav).getByText("Buildings")).toBeInTheDocument();
    const sidebar = screen.getByRole("complementary", {
      name: copy.shell.mobileSidebarTitle,
    });
    expect(await within(sidebar).findByText("Catalog One")).toBeInTheDocument();
  });

  it("restores the main nav on back without leaving the catalog page", async () => {
    navigation.pathname = "/catalogs/CAT-TEST-1";
    renderShell();

    await leaveTablesNav();

    const nav = screen.getByRole("navigation", { name: copy.shell.navigation });
    expect(
      within(nav).getByRole("link", { name: copy.shell.nav.catalogs }),
    ).not.toHaveAttribute("aria-current");
    expect(
      screen.queryByRole("navigation", { name: copy.catalogs.tabs.tables }),
    ).not.toBeInTheDocument();
  });

  it("drills down again when the same catalog is picked after back", async () => {
    const user = userEvent.setup();
    navigation.pathname = "/catalogs/CAT-TEST-1";
    renderShell();
    await leaveTablesNav();

    const nav = screen.getByRole("navigation", { name: copy.shell.navigation });
    await user.click(
      await within(nav).findByRole("link", { name: "Catalog One" }),
    );

    expect(
      screen.getByRole("navigation", { name: copy.catalogs.tabs.tables }),
    ).toBeInTheDocument();
  });

  it("forgets back once the catalog is left", async () => {
    navigation.pathname = "/catalogs/CAT-TEST-1";
    const { rerenderShell } = renderShell();
    await leaveTablesNav();

    navigation.pathname = "/catalogs";
    rerenderShell();
    navigation.pathname = "/catalogs/CAT-TEST-1";
    rerenderShell();

    expect(
      screen.getByRole("navigation", { name: copy.catalogs.tabs.tables }),
    ).toBeInTheDocument();
  });

  it("shows an empty message when the catalog has no tables", async () => {
    server.use(
      http.get("/api/catalogs/:catalogId/tables", () =>
        HttpResponse.json({ items: [] }),
      ),
    );
    navigation.pathname = "/catalogs/CAT-TEST-2";
    renderShell();

    expect(
      await screen.findByText(copy.shell.catalogTablesNav.empty),
    ).toBeInTheDocument();
  });

  it("shows an error with a retry that reloads the catalog tables", async () => {
    server.use(
      http.get(
        "/api/catalogs/:catalogId/tables",
        () => new HttpResponse(null, { status: 500 }),
        { once: true },
      ),
    );
    const user = userEvent.setup();
    navigation.pathname = "/catalogs/CAT-TEST-1";
    renderShell();
    expect(
      await screen.findByText(copy.shell.catalogTablesNav.error),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: copy.shell.catalogTablesNav.retry }),
    );

    expect(await screen.findByText("Roads")).toBeInTheDocument();
  });

  it("shows no breadcrumb outside the catalogs section", () => {
    renderShell();

    expect(
      screen.queryByRole("navigation", { name: copy.shell.breadcrumb }),
    ).not.toBeInTheDocument();
  });

  it("shows the hierarchy of the current page as a breadcrumb with links back", async () => {
    navigation.pathname = "/catalogs/CAT-TEST-1/tables";
    renderShell();

    const breadcrumb = screen.getByRole("navigation", {
      name: copy.shell.breadcrumb,
    });

    expect(
      within(breadcrumb).getByRole("link", { name: copy.shell.nav.catalogs }),
    ).toHaveAttribute("href", "/catalogs");
    expect(
      await within(breadcrumb).findByRole("link", { name: "Catalog One" }),
    ).toHaveAttribute("href", "/catalogs/CAT-TEST-1");
    expect(
      within(breadcrumb).getByText(copy.catalogs.tabs.tables),
    ).toHaveAttribute("aria-current", "page");
  });

  it("marks the catalog itself as the current page on its default tab", async () => {
    navigation.pathname = "/catalogs/CAT-TEST-1";
    renderShell();

    const breadcrumb = screen.getByRole("navigation", {
      name: copy.shell.breadcrumb,
    });

    const current = await within(breadcrumb).findByText("Catalog One");

    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).not.toHaveAttribute("href");
  });
});
