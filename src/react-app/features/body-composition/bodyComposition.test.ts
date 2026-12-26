import { describe, expect, it } from "vite-plus/test";

import { computeStatistics } from "./bodyComposition";

describe("monthly statistics", () => {
  it("averages each month and computes calendar month changes", () => {
    // Arrange
    const records = [
      { date: "2025-02-01", weight: 63 },
      { date: "2025-01-01", weight: 60, body_fat: 20 },
      { date: "2025-01-02", weight: 60 },
      { date: "2025-04-01", weight: 62 },
    ];

    // Act
    const rows = computeStatistics(records, "monthly", "2025-04-30");

    // Assert
    expect(rows).toEqual([
      { date: "2025-01", weight: 60, body_fat: 20, weight_change_rate: null },
      { date: "2025-02", weight: 63, body_fat: null, weight_change_rate: 5 },
      { date: "2025-03", weight: null, body_fat: null, weight_change_rate: null },
      { date: "2025-04", weight: 62, body_fat: null, weight_change_rate: null },
    ]);
  });
});

describe("weekly statistics", () => {
  it("groups Sunday through Saturday across years and excludes future measurements", () => {
    // Arrange
    const records = [
      { date: "2025-01-05", weight: 57 },
      { date: "2025-01-04", weight: 60 },
      { date: "2024-12-29", weight: 60 },
      { date: "2025-01-08", weight: 999 },
    ];

    // Act
    const rows = computeStatistics(records, "weekly", "2025-01-07");

    // Assert
    expect(rows).toEqual([
      {
        date: "2024-12-29",
        end_date: "2025-01-04",
        weight: 60,
        body_fat: null,
        weight_change_rate: null,
        partial: false,
      },
      {
        date: "2025-01-05",
        end_date: "2025-01-11",
        weight: 57,
        body_fat: null,
        weight_change_rate: -5,
        partial: true,
      },
    ]);
  });
});

describe("yearly statistics", () => {
  it("averages recorded days across calendar years, handles leap day, and flags this year", () => {
    // Arrange
    const records = [
      { date: "2025-01-01", weight: 57 },
      { date: "2024-12-31", weight: 62 },
      { date: "2024-02-29", weight: 58 },
      { date: "2026-01-01", weight: 90 },
    ];

    // Act
    const rows = computeStatistics(records, "yearly", "2025-06-01");

    // Assert
    expect(rows).toEqual([
      {
        date: "2024",
        weight: 60,
        body_fat: null,
        weight_change_rate: null,
        partial: false,
      },
      {
        date: "2025",
        weight: 57,
        body_fat: null,
        weight_change_rate: -5,
        partial: true,
      },
    ]);
  });
  it("leaves gaps and their comparisons empty", () => {
    // Arrange
    const records = [
      { date: "2023-01-01", weight: 60 },
      { date: "2025-01-01", weight: 57 },
    ];
    const today = "2025-06-01";

    // Act
    const empty = computeStatistics([], "yearly", today);
    const rows = computeStatistics(records, "yearly", today);

    // Assert
    expect(empty).toEqual([]);
    expect(rows[1]).toMatchObject({
      date: "2024",
      weight: null,
      weight_change_rate: null,
    });
    expect(rows[2].weight_change_rate).toBeNull();
  });
});

it("compares daily weights only across consecutive calendar days", () => {
  const rows = computeStatistics(
    [
      { date: "2025-01-03", weight: 68 },
      { date: "2025-01-01", weight: 70 },
      { date: "2024-12-31", weight: 70.5 },
    ],
    "daily",
    "2025-01-03",
    3,
  );
  expect(rows.map((row) => row.weight_change_rate)).toEqual([-0.71, null]);
});
