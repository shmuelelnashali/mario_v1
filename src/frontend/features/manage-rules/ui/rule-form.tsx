"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type Control } from "react-hook-form";

import {
  DATA_TYPE_OPTIONS,
  hasPickableTypes,
  ruleFormSchema,
  type RuleFormValues,
} from "../model/rule-schema";
import {
  rulesErrorMessage,
  useCreateRule,
  usePatchRule,
  useTransforms,
  type Rule,
} from "@/entities/standard";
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
import { NativeSelect } from "@/shared/ui/native-select";
import { Textarea } from "@/shared/ui/textarea";

const rulesCopy = copy.rules;

type RuleFormProps = {
  /** Library tab the rule belongs to; fixed once the rule exists. */
  action: Rule["action"];
  rule?: Rule;
  onSaved: (ruleId: string) => void;
  onCancel: () => void;
};

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function emptyValues(action: Rule["action"]): RuleFormValues {
  return {
    name: "",
    description: "",
    action,
    type: action === "fill" ? "transform" : "required",
    applicable_types: ["text"],
    transform_key: "",
    min: "",
    max: "",
    pattern: "",
  };
}

function toValues(action: Rule["action"], rule?: Rule): RuleFormValues {
  if (!rule) return emptyValues(action);
  return {
    name: rule.name,
    description: rule.description ?? "",
    action,
    type: rule.type,
    applicable_types: rule.applicable_types,
    transform_key: rule.transform_key ?? "",
    min: text(rule.default_params.min),
    max: text(rule.default_params.max),
    pattern: text(rule.default_params.pattern),
  };
}

function toDefaultParams(values: RuleFormValues): Record<string, unknown> {
  if (values.type === "range") {
    return {
      ...(values.min === "" ? {} : { min: Number(values.min) }),
      ...(values.max === "" ? {} : { max: Number(values.max) }),
    };
  }
  if (values.type === "regex" && values.pattern !== "") {
    return { pattern: values.pattern };
  }
  return {};
}

function toBody(values: RuleFormValues) {
  return {
    name: values.name,
    description: values.description.trim() === "" ? null : values.description,
    default_params: toDefaultParams(values),
    ...(values.type === "transform"
      ? { transform_key: values.transform_key }
      : {}),
    ...(hasPickableTypes(values)
      ? { applicable_types: values.applicable_types }
      : {}),
  };
}

export function RuleForm({ action, rule, onSaved, onCancel }: RuleFormProps) {
  const create = useCreateRule();
  const patch = usePatchRule();
  const form = useForm<RuleFormValues>({
    resolver: zodResolver(ruleFormSchema),
    defaultValues: toValues(action, rule),
  });
  const type = useWatch({ control: form.control, name: "type" });
  const isPending = create.isPending || patch.isPending;

  async function onSubmit(values: RuleFormValues) {
    try {
      const body = toBody(values);
      const saved = rule
        ? await patch.mutateAsync({
            ruleId: rule.id,
            body,
            rowVersion: rule.row_version,
          })
        : await create.mutateAsync({
            ...body,
            action: values.action,
            type: values.type,
          });
      onSaved(saved.id);
    } catch (error) {
      form.setError("root", { message: rulesErrorMessage(error) });
    }
  }

  return (
    <Form {...form}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
      >
        <TextField control={form.control} label={rulesCopy.name} name="name" />
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{rulesCopy.description}</FormLabel>
              <FormControl>
                <Textarea {...field} rows={2} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {action === "check" ? (
          <TypeField control={form.control} isLocked={rule !== undefined} />
        ) : null}
        {type === "transform" ? (
          <TransformField control={form.control} />
        ) : null}
        <DefaultsFields control={form.control} type={type} />
        <ApplicableTypesField
          control={form.control}
          action={action}
          type={type}
        />
        {form.formState.errors.root ? (
          <p className="text-destructive text-sm" role="alert">
            {form.formState.errors.root.message}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button disabled={isPending} type="submit">
            {isPending ? rulesCopy.saving : rulesCopy.save}
          </Button>
          <Button onClick={onCancel} type="button" variant="outline">
            {copy.common.cancel}
          </Button>
        </div>
      </form>
    </Form>
  );
}

type FieldProps = { control: Control<RuleFormValues> };

function TextField({
  control,
  name,
  label,
  isLtr,
}: FieldProps & {
  name: "name" | "pattern" | "min" | "max";
  label: string;
  isLtr?: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              {...field}
              dir={isLtr ? "ltr" : undefined}
              type={name === "min" || name === "max" ? "number" : "text"}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TypeField({ control, isLocked }: FieldProps & { isLocked: boolean }) {
  return (
    <FormField
      control={control}
      name="type"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{rulesCopy.type}</FormLabel>
          <FormControl>
            <NativeSelect {...field} disabled={isLocked}>
              {(
                Object.keys(rulesCopy.types) as Array<
                  keyof typeof rulesCopy.types
                >
              ).map((option) => (
                <option key={option} value={option}>
                  {rulesCopy.types[option]}
                </option>
              ))}
            </NativeSelect>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TransformField({ control }: FieldProps) {
  const transforms = useTransforms();
  return (
    <FormField
      control={control}
      name="transform_key"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{rulesCopy.transform}</FormLabel>
          <FormControl>
            <NativeSelect {...field}>
              <option value="">—</option>
              {(transforms.data ?? []).map((item) => (
                <option disabled={!item.runs} key={item.key} value={item.key}>
                  {item.label}
                  {item.runs ? "" : ` (${rulesCopy.transformOffline})`}
                </option>
              ))}
            </NativeSelect>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function DefaultsFields({
  control,
  type,
}: FieldProps & { type: RuleFormValues["type"] }) {
  if (type === "range") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          control={control}
          label={copy.rules.link.paramsMin}
          name="min"
        />
        <TextField
          control={control}
          label={copy.rules.link.paramsMax}
          name="max"
        />
      </div>
    );
  }
  if (type === "regex") {
    return (
      <TextField
        control={control}
        isLtr
        label={copy.rules.link.paramsPattern}
        name="pattern"
      />
    );
  }
  return null;
}

function ApplicableTypesField({
  control,
  action,
  type,
}: FieldProps & {
  action: RuleFormValues["action"];
  type: RuleFormValues["type"];
}) {
  if (!hasPickableTypes({ action, type })) {
    return (
      <p className="text-muted-foreground text-xs">
        {rulesCopy.applicableTypesDerived}
      </p>
    );
  }
  return (
    <FormField
      control={control}
      name="applicable_types"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{rulesCopy.applicableTypes}</FormLabel>
          <div className="flex flex-wrap gap-2">
            {DATA_TYPE_OPTIONS.map((option) => {
              const isChecked = field.value.includes(option);
              return (
                <label className="flex items-center gap-1 text-sm" key={option}>
                  <input
                    checked={isChecked}
                    onChange={() =>
                      field.onChange(
                        isChecked
                          ? field.value.filter((item) => item !== option)
                          : [...field.value, option],
                      )
                    }
                    type="checkbox"
                  />
                  <span dir="ltr">{option}</span>
                </label>
              );
            })}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
