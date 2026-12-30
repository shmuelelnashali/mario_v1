import { ingestionRouter } from "@/modules/uploads/router";

export async function GET(request: Request): Promise<Response> {
  return ingestionRouter.listUploads(request);
}

export async function POST(request: Request): Promise<Response> {
  return ingestionRouter.createUpload(request);
}
