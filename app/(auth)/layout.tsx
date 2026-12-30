import type { ReactNode } from "react";

type AuthLayoutProps = {
  children: ReactNode;
};

/** Auth routes — no app shell; session chrome lives under (app). */
export default function AuthLayout({ children }: AuthLayoutProps) {
  return children;
}
