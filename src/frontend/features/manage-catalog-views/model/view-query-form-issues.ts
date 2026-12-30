import type { UseFormReturn } from "react-hook-form";

import type { ViewQueryFormValues } from "./view-query-schema";

export function applyViewQueryFormIssues(
  form: UseFormReturn<ViewQueryFormValues>,
  issues: readonly { path: PropertyKey[]; message: string }[],
  options: { shouldFocus?: boolean } = {},
) {
  form.clearErrors();
  issues.forEach((issue, index) => {
    const path = issue.path[0];
    if (typeof path === "string") {
      form.setError(
        path as keyof ViewQueryFormValues,
        { message: issue.message },
        { shouldFocus: options.shouldFocus === true && index === 0 },
      );
    }
  });
}
