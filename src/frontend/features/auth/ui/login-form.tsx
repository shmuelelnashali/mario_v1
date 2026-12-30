"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { loginWithPassword } from "../api/auth-session";
import { loginFormSchema, type LoginFormValues } from "../model/login-schema";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";

type LoginFormProps = {
  nextPath?: string;
};

function loginErrorMessage(status: number | undefined): string {
  if (status === 401) {
    return copy.auth.invalidCredentials;
  }
  if (status === 429) {
    return copy.auth.rateLimited;
  }
  return copy.auth.genericError;
}

export function LoginForm({ nextPath = "/" }: LoginFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);
    const result = await loginWithPassword(values);

    if (result.error) {
      setFormError(loginErrorMessage(result.response.status));
      return;
    }

    router.replace(nextPath);
    router.refresh();
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Form {...form}>
      <form
        className="flex w-full flex-col gap-5"
        noValidate
        onSubmit={(event) => {
          void form.handleSubmit(onSubmit)(event);
        }}
      >
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.auth.email}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  autoComplete="username"
                  dir="ltr"
                  inputMode="email"
                  type="email"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.auth.password}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  autoComplete="current-password"
                  dir="ltr"
                  type="password"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {formError ? (
          <p className="text-destructive text-sm" role="alert">
            {formError}
          </p>
        ) : null}

        <Button className="w-full" disabled={isSubmitting} type="submit">
          {isSubmitting ? copy.auth.submitting : copy.auth.submit}
        </Button>
      </form>
    </Form>
  );
}
