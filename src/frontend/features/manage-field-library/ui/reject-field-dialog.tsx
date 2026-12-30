"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import {
  rejectFieldFormSchema,
  type RejectFieldFormValues,
} from "../model/reject-field-schema";
import {
  fieldsErrorMessage,
  invalidateFieldsOnStale,
  useRejectFieldDefinition,
  type FieldDefinition,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Textarea } from "@/shared/ui/textarea";

type RejectFieldDialogProps = {
  field: FieldDefinition;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function RejectFieldDialog({
  field,
  open,
  onOpenChange,
}: RejectFieldDialogProps) {
  const queryClient = useQueryClient();
  const rejectMutation = useRejectFieldDefinition(field.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RejectFieldFormValues>({
    resolver: zodResolver(rejectFieldFormSchema),
    defaultValues: { reason: "" },
  });
  const reasonValue = useWatch({ control: form.control, name: "reason" });
  const isReasonEmpty = reasonValue.trim().length === 0;

  async function submit(values: RejectFieldFormValues) {
    setFormError(null);
    try {
      await rejectMutation.mutateAsync({
        body: { reason: values.reason },
        rowVersion: field.row_version,
      });
      onOpenChange(false);
      form.reset({ reason: "" });
    } catch (error) {
      setFormError(fieldsErrorMessage(error));
      invalidateFieldsOnStale(queryClient, error);
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          form.reset({ reason: "" });
          setFormError(null);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.standard.library.reject.title}</DialogTitle>
          <DialogDescription>
            {copy.standard.library.reject.description}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => void form.handleSubmit(submit)(event)}
          >
            <FormField
              control={form.control}
              name="reason"
              render={({ field: formField }) => (
                <FormItem>
                  <FormLabel>{copy.standard.library.reject.reason}</FormLabel>
                  <FormControl>
                    <Textarea {...formField} />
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
            <DialogFooter>
              <Button
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
                type="button"
                variant="outline"
              >
                {copy.common.cancel}
              </Button>
              <Button disabled={isSubmitting || isReasonEmpty} type="submit">
                {isSubmitting
                  ? copy.common.saving
                  : copy.standard.library.reject.submit}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
