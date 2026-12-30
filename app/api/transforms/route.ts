import { processingRouter } from "@/modules/processing/router";

export async function GET(request: Request): Promise<Response> {
  return processingRouter.listTransforms(request);
}
