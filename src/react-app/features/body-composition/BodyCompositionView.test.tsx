// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";

import { BodyCompositionView } from "./BodyCompositionView";

vi.mock("./BodyCompositionDashboard", () => ({ BodyCompositionDashboard: () => null }));

const user = { id: "alice", user_metadata: {} };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps edits on conflict and uses the refreshed revision on the next save", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const row = { date: "2025-01-01", weight: 60, body_fat: 19.5, revision: 3 };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json([row]))
    .mockResolvedValueOnce(new Response(null, { status: 412 }))
    .mockResolvedValueOnce(Response.json([{ ...row, weight: 61, revision: 4 }]))
    .mockResolvedValueOnce(Response.json({ ...row, weight: 65, revision: 5 }));
  vi.stubGlobal("fetch", fetcher);
  render(<BodyCompositionView user={user} locale="en" />);
  const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
  const weight = screen.getByLabelText<HTMLInputElement>("Weight (kg)");
  await waitFor(() => expect(save.disabled).toBe(false));
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: row.date } });
  fireEvent.change(weight, { target: { value: "64" } });
  fireEvent.change(screen.getByLabelText(/Body fat/), { target: { value: "" } });
  fireEvent.click(save);

  await screen.findByText(/This record was updated/);
  expect(weight.value).toBe("64");
  const writes = () => fetcher.mock.calls.filter(([, init]) => init.method === "PUT");
  expect(writes()).toHaveLength(1);
  const [, write] = writes()[0];
  expect(write.headers.get("X-Expected-User")).toBe(user.id);
  expect(write.headers.get("If-Match")).toBe("3");
  expect(JSON.parse(write.body)).toEqual({ date: row.date, weight: 64, body_fat: null });

  fireEvent.click(screen.getByRole("button", { name: "Replace input with the latest record" }));
  await waitFor(() => expect(weight.value).toBe("61"));
  fireEvent.change(weight, { target: { value: "65" } });
  fireEvent.click(save);
  await screen.findByText(/saved successfully/);
  expect(writes()[1][1].headers.get("If-Match")).toBe("4");
});
