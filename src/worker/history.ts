// UTC+14 is the latest calendar date a user's local clock can show.
export function latestLocalDate() {
  return new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function expectedRevision(request: Request) {
  const value = request.headers.get("If-Match") ?? "0";
  if (
    !/^(0|[1-9][0-9]*)$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) >= Number.MAX_SAFE_INTEGER
  )
    throw new Error("Invalid revision");
  return Number(value);
}
