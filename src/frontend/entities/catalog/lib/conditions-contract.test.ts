import { describe, expect, expectTypeOf, it } from "vitest";

import type { FieldRule } from "@/shared/api/generated";
import { zFieldRule } from "@/shared/api/generated/zod.gen";
import {
  CONDITION_OPS,
  MAX_CONDITIONS,
  type ConditionsV1,
} from "@/shared/lib/conditions";

/** Guards the hand-mirrored shared ConditionsV1 against the generated OpenAPI contract. */
describe("ConditionsV1 matches the generated rules contract", () => {
  const conditionsSchema = zFieldRule.shape.conditions;

  it("offers exactly the operators the API accepts", () => {
    expect([...CONDITION_OPS]).toEqual([
      ...conditionsSchema.element.shape.op.options,
    ]);
  });

  it("uses the same maximum number of atoms", () => {
    const atoms = (length: number) =>
      Array.from({ length }, () => ({ on: "a", op: "is_empty" as const }));
    expect(conditionsSchema.safeParse(atoms(MAX_CONDITIONS)).success).toBe(
      true,
    );
    expect(conditionsSchema.safeParse(atoms(MAX_CONDITIONS + 1)).success).toBe(
      false,
    );
  });

  it("is assignable to and from the generated conditions type", () => {
    expectTypeOf<ConditionsV1>().toEqualTypeOf<FieldRule["conditions"]>();
  });
});
