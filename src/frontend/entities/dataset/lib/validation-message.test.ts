import { describe, expect, it } from "vitest";

import type { ValidationIssue } from "../model/validation";

import { issueDetail, issueMessage } from "./validation-message";

const issue = (overrides: Partial<ValidationIssue>): ValidationIssue => ({
  field: "floors",
  rule_id: "VLR-1",
  check: "range",
  severity: "error",
  reason: "too_big",
  ...overrides,
});

describe("issueMessage", () => {
  it.each<[Partial<ValidationIssue>, string]>([
    [
      { check: "required", reason: "empty" },
      "✗ שדה חובה – «קומות» לא יכול להיות ריק",
    ],
    [
      { check: "required", reason: "empty", value: "NONE" },
      "✗ שדה חובה – «קומות» מכיל «NONE», שנחשב ערך ריק",
    ],
    [
      { reason: "too_big", value: "55", limit: 40 },
      "✗ ערך גדול מדי – «קומות» הוא 55, והמקסימום הוא 40",
    ],
    [
      { reason: "too_small", value: "0", limit: 1 },
      "✗ ערך קטן מדי – «קומות» הוא 0, והמינימום הוא 1",
    ],
    [
      { reason: "not_number", value: "שלוש" },
      "✗ לא מספר – «קומות» מכיל «שלוש», ונדרש מספר",
    ],
    [
      {
        check: "length",
        reason: "too_long",
        value: "abcdef",
        limit: 5,
        severity: "warning",
      },
      "⚠ טקסט ארוך מדי – «קומות» באורך 6 תווים, ומותרים עד 5",
    ],
    [
      { check: "length", reason: "too_short", value: "a", limit: 2 },
      "✗ טקסט קצר מדי – «קומות» באורך 1 תווים, ונדרשים לפחות 2",
    ],
    [
      { check: "regex", reason: "no_match", value: "AB-1", limit: "AB-1234" },
      "✗ פורמט לא תקין – «קומות» הוא «AB-1», והפורמט הנדרש: «AB-1234»",
    ],
    [
      { check: "forbidden", reason: "forbidden", value: "לא ידוע" },
      "✗ ערך לא מותר – «קומות» מכיל «לא ידוע», שאסור בשדה הזה",
    ],
    [
      { check: "unique", reason: "duplicate", value: "1234", count: 3 },
      "✗ ערך כפול – «קומות» — «1234» מופיע ב־3 שורות",
    ],
    [
      { check: "type", reason: "bad_type", value: "שלוש", limit: "short" },
      "✗ ערך לא מתאים לטיפוס – «קומות» מכיל «שלוש», ונדרש מספר שלם קצר",
    ],
    [
      {
        check: "type",
        reason: "bad_geometry",
        value: "POLYGON((1",
        limit: "wkt",
      },
      "✗ גאומטריה לא תקינה – «קומות» אינו גאומטריה תקינה (לא נקרא, או למשל מצולע שחוצה את עצמו)",
    ],
    [
      { check: "allowed", reason: "not_allowed", value: "מגורים2" },
      "✗ ערך לא ברשימה – «קומות» מכיל «מגורים2», שאינו ברשימה (או לא מתחת לערך שנבחר מעליו)",
    ],
    [
      {
        check: "route",
        severity: "warning",
        reason: "route_mismatch",
        value: "קווים",
        limit: "כבישים",
      },
      "⚠ כלל שיוך מצביע על תת מאגר אחר – לפי כלל השיוך «קווים» השורה שייכת ל«כבישים»",
    ],
    [
      {
        check: "route",
        severity: "warning",
        reason: "route_mismatch",
        limit: "כבישים",
      },
      "⚠ כלל שיוך מצביע על תת מאגר אחר – לפי כלל השיוך השורה שייכת ל«כבישים»",
    ],
  ])("builds the message for %j", (overrides, expected) => {
    expect(issueMessage(issue(overrides), "קומות")).toBe(expected);
  });

  it("uses the link's own message instead of the default", () => {
    expect(issueDetail(issue({ message: "מקסימום 40 קומות" }), "קומות")).toBe(
      "מקסימום 40 קומות",
    );
  });
});
