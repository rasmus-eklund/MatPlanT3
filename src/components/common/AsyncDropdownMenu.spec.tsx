import { cleanupFrontendGlobals, installFrontendGlobals } from "~/test/setup-frontend";

import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { useState } from "react";

const toast = {
  error: mock(() => undefined),
  success: mock(() => undefined),
};

void mock.module("sonner", () => ({ toast }));

const { AsyncDropdownMenu, AsyncDropdownMenuItem } = await import("./AsyncDropdownMenu");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");

const DeferredAction = () => {
  const [resolve, setResolve] = useState<(() => void) | null>(null);

  return (
    <>
      <AsyncDropdownMenu>
        <AsyncDropdownMenuItem
          action={() => new Promise<void>((complete) => setResolve(() => complete))}
          successMessage="Klart"
        >
          Spara
        </AsyncDropdownMenuItem>
      </AsyncDropdownMenu>
      <button type="button" onClick={() => resolve?.()}>
        Slutför
      </button>
    </>
  );
};

describe("AsyncDropdownMenu", () => {
  beforeEach(() => {
    installFrontendGlobals();
  });

  afterEach(() => {
    cleanup();
    cleanupFrontendGlobals();
    toast.error.mockClear();
    toast.success.mockClear();
  });

  test("closes the menu and marks its trigger busy until an action succeeds", async () => {
    render(<DeferredAction />);

    fireEvent.click(screen.getByRole("button", { name: "Fler alternativ" }));
    fireEvent.click(await screen.findByText("Spara"));

    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Fler alternativ" }).disabled,
    ).toBe(true);
    expect(screen.getByRole("status", { name: "Loading" })).toBeDefined();
    expect(screen.queryByText("Spara")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Slutför" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Klart"));
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Fler alternativ" }).disabled,
    ).toBe(false);
  });

  test("shows an error and re-enables the trigger when an action fails", async () => {
    render(
      <AsyncDropdownMenu>
        <AsyncDropdownMenuItem action={async () => Promise.reject(new Error("failed"))}>
          Spara
        </AsyncDropdownMenuItem>
      </AsyncDropdownMenu>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Fler alternativ" }));
    fireEvent.click(await screen.findByText("Spara"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Något gick fel"));
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Fler alternativ" }).disabled,
    ).toBe(false);
  });
});
