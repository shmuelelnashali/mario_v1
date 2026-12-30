import "server-only";

export type ProblemDetails = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  trace_id?: string;
  errors?: ReadonlyArray<{ path: string; message: string }>;
};

export function problemTypeFor(code: string): string {
  const kebab = code.replaceAll("_", "-");
  return `https://mario.local/problems/${kebab}`;
}

export function problemResponse(
  problem: ProblemDetails,
  init?: ResponseInit,
): Response {
  return Response.json(problem, {
    ...init,
    status: problem.status,
    headers: {
      "content-type": "application/problem+json",
      ...(init?.headers ?? {}),
    },
  });
}
