// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
function renderApp(path = "/body") {
  vi.stubGlobal("fetch", fetcher);
  window.history.replaceState(null, "", path);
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
  window.dispatchEvent(new StorageEvent("storage", { key: "health.auth.changed" }));
  await screen.findByText("Records for bob");
  expect(screen.queryByText("Records for alice")).toBeNull();
  await act(async () => {
    resolve(session("alice"));
  });
  expect(screen.queryByText("Records for alice")).toBeNull();
  expect(screen.getByText("Records for bob")).toBeTruthy();
});

it("opens the nutrition optimizer for a signed-in user", async () => {
  fetcher
    .mockResolvedValueOnce(session("alice"))
    .mockImplementation(() =>
      Response.json({ foods: [], nutrientIdentifiers: ["ENERC_KCAL", "PROT-", "FAT-", "CHOCDF-"] }),
    );
  renderApp("/nutrition");
  expect(await screen.findByLabelText("食品を検索")).toBeTruthy();
  const body = screen.getByRole("link", { name: "体組成の記録" });
  const nutrition = screen.getByRole("link", { name: "栄養素の最適化" });
  expect(nutrition.getAttribute("aria-current")).toBe("page");
  fireEvent.click(body);
  await screen.findByText("Records for alice");
  expect(body.getAttribute("aria-current")).toBe("page");
  expect(nutrition.hasAttribute("aria-current")).toBe(false);
  fireEvent.click(nutrition);
  await screen.findByLabelText("食品を検索");
});
it("does not fetch the catalog when signed out", async () => {
  fetcher.mockResolvedValueOnce(session(null));
  renderApp("/nutrition");
  await screen.findByText(/体重と体脂肪率を記録するには/);
  expect(screen.queryByLabelText("食品を検索")).toBeNull();
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
});
