import { standardsRouter } from "@/modules/standards/router";

type Ctx = { params: Promise<{ fieldId: string }> };

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { fieldId } = await ctx.params;
  return standardsRouter.getFieldDefinition(request, fieldId);
}

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const { fieldId } = await ctx.params;
  return standardsRouter.patchFieldDefinition(request, fieldId);
}
