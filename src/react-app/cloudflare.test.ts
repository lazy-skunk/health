// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { api } from "./cloudflare";
import { signOut, watchSession } from "./features/auth/session";

const alice = { id: "alice", user_metadata: {} };
const bob = { id: "bob", user_metadata: {} };
const changed = vi.fn();
const fetcher = vi.fn();
let stop: () => void;

beforeEach(async () => {
  vi.stubGlobal("fetch", fetcher.mockResolvedValueOnce(Response.json({ user: alice })));
  stop = watchSession(changed);
  await vi.waitFor(() => expect(changed).toHaveBeenCalledWith({ status: "ready", user: alice }));
  fetcher.mockClear();
  changed.mockClear();
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  localStorage.clear();
});

describe("Worker session client", () => {
  it("refreshes an account mismatch without retrying the rejected write", async () => {
    fetcher
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ user: bob }));
    await expect(api("records", { method: "PUT" })).rejects.toThrow("409");
    expect(changed.mock.calls).toEqual([
      [{ status: "ready", user: null }],
      [{ status: "ready", user: bob }],
    ]);
    expect(fetcher.mock.calls[1][0]).toBe("/api/session");
  });

  it("ignores a session response that arrives after logout", async () => {
    let resolve!: (response: Response) => void;
    const delayed = new Promise<Response>((done) => {
      resolve = done;
    });
    fetcher.mockReturnValueOnce(delayed).mockResolvedValueOnce(Response.json({ ok: true }));
    window.dispatchEvent(new Event("focus"));
    const key = "health-progress-tracker.auth.changed";
    const before = localStorage.getItem(key);
    await signOut();
    const notice = localStorage.getItem(key);
    expect(notice).toBeTruthy();
    expect(notice).not.toBe(before);
    expect(notice).not.toContain("alice");
    await act(async () => {
      resolve(Response.json({ user: alice }));
    });
    expect(changed.mock.calls).toEqual([[{ status: "ready", user: null }]]);
  });

  it.each([401, 409])("ignores a delayed %i for the previous account", async (status) => {
    let complete!: (response: Response) => void;
    const delayed = new Promise<Response>((resolve) => {
      complete = resolve;
    });
    fetcher.mockReturnValueOnce(delayed).mockResolvedValueOnce(Response.json({ user: bob }));
    const pending = api("records", { headers: { "X-Expected-User": "alice" } });
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(changed).toHaveBeenCalledWith({ status: "ready", user: bob }));
    complete(new Response(null, { status }));
    await expect(pending).rejects.toMatchObject({ status });
    expect(changed.mock.calls).toEqual([[{ status: "ready", user: bob }]]);
  });
});
