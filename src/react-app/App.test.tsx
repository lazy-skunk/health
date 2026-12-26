// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { BrowserRouter } from "react-router";
import { afterEach, expect, it, vi } from "vite-plus/test";

const fetcher = vi.fn();
function session(id: string | null) {
  return Response.json({ user: id ? { id, user_metadata: {} } : null });
}
vi.mock("./features/body-composition/BodyCompositionView", () => ({
  BodyCompositionView: ({ user }: { user: { id: string } }) => <div>Records for {user.id}</div>,
}));
import { App } from "./App";
function renderApp() {
  vi.stubGlobal("fetch", fetcher);
  window.history.replaceState(null, "", "/body");
  return render(
    <BrowserRouter>
      <StrictMode>
        <App />
      </StrictMode>
    </BrowserRouter>,
  );
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

it("clears displayed records when returning to an expired session", async () => {
  fetcher.mockResolvedValueOnce(session("alice"));
  renderApp();
  await screen.findByText("Records for alice");
  fetcher.mockResolvedValueOnce(session(null));

  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });

  await waitFor(() => expect(screen.queryByText(/Records for/)).toBeNull());
});

it("ignores a slow refresh from before an account switch", async () => {
  let resolve!: (response: Response) => void;
  const delayed = new Promise<Response>((done) => {
    resolve = done;
  });
  fetcher
    .mockResolvedValueOnce(session("alice"))
    .mockReturnValueOnce(delayed)
    .mockResolvedValueOnce(session("bob"));
  renderApp();
  await screen.findByText("Records for alice");
  window.dispatchEvent(new Event("focus"));
  window.dispatchEvent(
    new StorageEvent("storage", { key: "health-progress-tracker.auth.changed" }),
  );
  await screen.findByText("Records for bob");
  expect(screen.queryByText("Records for alice")).toBeNull();
  await act(async () => {
    resolve(session("alice"));
  });
  expect(screen.queryByText("Records for alice")).toBeNull();
  expect(screen.getByText("Records for bob")).toBeTruthy();
});
