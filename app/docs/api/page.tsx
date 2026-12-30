import { Suspense } from "react";

import { ApiDocsPage } from "@/_pages/api-docs";

export default function Page() {
  return (
    <Suspense fallback={<div className="bg-background min-h-svh" />}>
      <ApiDocsPage />
    </Suspense>
  );
}
