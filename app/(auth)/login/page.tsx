import { Suspense } from "react";

import { LoginPage } from "@/_pages/login";

type LoginSearchParams = Promise<{
  next?: string | string[];
}>;

export default function Page({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <Suspense fallback={<div className="bg-background min-h-svh" />}>
      <LoginFromSearchParams searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginFromSearchParams({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const params = await searchParams;
  return <LoginPage next={params.next} />;
}
