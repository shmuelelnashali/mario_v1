import { z } from "zod";

import { copy } from "@/shared/copy";
import type {
  CreateUserBody,
  GlobalAction,
  ParticularAction,
} from "@/shared/api/generated";

const createCopy = copy.adminUsers.create;

export const PARTICULAR_ACTIONS = Object.keys(
  copy.adminUsers.particularActions,
) as ParticularAction[];

export const GLOBAL_ACTIONS = Object.keys(
  copy.adminUsers.globalActions,
) as GlobalAction[];

const baseCreateUserFields = {
  email: z.string().trim().email(createCopy.emailRequired).max(320),
  password: z.string().min(8, createCopy.passwordRequired).max(1024),
  display_name: z
    .string()
    .trim()
    .min(1, createCopy.displayNameRequired)
    .max(200),
  team_id: z.string().optional(),
  title: z.string().trim().max(200),
  is_super_admin: z.boolean(),
  particular_actions: z.array(z.string()),
  global_actions: z.array(z.string()),
};

const optionalTeamSchema = z.object(baseCreateUserFields);

const requiredTeamSchema = optionalTeamSchema.superRefine((values, context) => {
  if (!values.team_id) {
    context.addIssue({
      code: "custom",
      path: ["team_id"],
      message: createCopy.teamRequired,
    });
  }
});

export function createUserFormSchema(input: { requireTeam: boolean }) {
  return input.requireTeam ? requiredTeamSchema : optionalTeamSchema;
}

export type CreateUserFormValues = z.infer<typeof optionalTeamSchema>;

function asParticularActions(values: string[]): ParticularAction[] {
  const allowed = new Set<string>(PARTICULAR_ACTIONS);
  return values.filter((value): value is ParticularAction =>
    allowed.has(value),
  );
}

function asGlobalActions(values: string[]): GlobalAction[] {
  const allowed = new Set<string>(GLOBAL_ACTIONS);
  return values.filter((value): value is GlobalAction => allowed.has(value));
}

export function toCreateUserBody(
  values: CreateUserFormValues,
  input: { allowSuperAdmin: boolean },
): CreateUserBody {
  const body: CreateUserBody = {
    email: values.email,
    password: values.password,
    display_name: values.display_name,
    is_super_admin: input.allowSuperAdmin ? values.is_super_admin : false,
  };
  if (values.team_id) {
    body.team_id = values.team_id;
  }
  if (values.title.trim() !== "") {
    body.title = values.title.trim();
  }
  const particular = asParticularActions(values.particular_actions);
  if (values.team_id && particular.length > 0) {
    body.particular_actions = particular;
  }
  return body;
}

export function selectedGlobalActions(
  values: CreateUserFormValues,
): GlobalAction[] {
  return asGlobalActions(values.global_actions);
}
