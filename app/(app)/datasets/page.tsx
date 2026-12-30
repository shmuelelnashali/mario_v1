import { DatasetsPage } from "@/_pages/datasets/index.server";

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return <DatasetsPage searchParams={searchParams} />;
}
