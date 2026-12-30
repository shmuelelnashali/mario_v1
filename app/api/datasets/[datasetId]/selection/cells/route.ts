/**
 * POST: write one value into a column of every selected row (a tracked Run).
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { rulesRouter } from "@/modules/rules/router";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ datasetId: string }> },
): Promise<Response> {
  const { datasetId } = await ctx.params;
  return rulesRouter.startSelectionEdit(request, datasetId);
}
