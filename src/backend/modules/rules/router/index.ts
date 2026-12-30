import "server-only";

import { datasetRunHandlers } from "./datasets";
import { fieldRuleHandlers } from "./field-rules";
import { ruleHandlers } from "./rules";
import { runHandlers } from "./runs";
import { tableRouteHandlers } from "./table-routes";

export const rulesRouter = {
  ...ruleHandlers,
  ...fieldRuleHandlers,
  ...tableRouteHandlers,
  ...runHandlers,
  ...datasetRunHandlers,
};
