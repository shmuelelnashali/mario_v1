import { standardsRouter } from "@/modules/standards/router";

type Ctx = { params: Promise<{ fieldId: string }> };

export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { fieldId } = await ctx.params;
  return standardsRouter.resubmitFieldDefinition(request, fieldId);
}
