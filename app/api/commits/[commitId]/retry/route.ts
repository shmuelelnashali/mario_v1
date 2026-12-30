import { publishingRouter } from "@/modules/publishing/router";

type Params = { params: Promise<{ commitId: string }> };

export async function POST(
  request: Request,
  context: Params,
): Promise<Response> {
  const { commitId } = await context.params;
  return publishingRouter.retry(request, commitId);
}
