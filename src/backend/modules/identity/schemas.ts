/**
 * Identity Zod DTOs + action enums — OpenAPI source. No server-only.
 */

import { z } from "zod";

export const GLOBAL_ACTIONS = ["approve_field_standards"] as const;
export type GlobalAction = (typeof GLOBAL_ACTIONS)[number];

export const PARTICULAR_ACTIONS = [
  "upload",
  "view_datasets",
  "update_table",
  "edit_catalog_schema",
  "manage_cubes",
  "publish",
  "manage_permissions",
] as const;
export type ParticularAction = (typeof PARTICULAR_ACTIONS)[number];

/** In MVP every particular action is grantable by a team permission manager. */
export const GRANTABLE_PARTICULAR_ACTIONS: ReadonlySet<ParticularAction> =
  new Set(PARTICULAR_ACTIONS);

export const globalActionSchema = z.enum(GLOBAL_ACTIONS);
export const particularActionSchema = z.enum(PARTICULAR_ACTIONS);

export const loginBodySchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(1024),
});

export const meResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string(),
  is_super_admin: z.boolean(),
  global_permissions: z.array(globalActionSchema),
  memberships: z.array(
    z.object({
      team_id: z.string(),
      title: z.string().nullable(),
      permissions: z.array(particularActionSchema),
    }),
  ),
});

export const userMembershipSchema = z.object({
  team_id: z.string(),
  team_name: z.string(),
  title: z.string().nullable(),
  permissions: z.array(particularActionSchema),
});

export const userListItemSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string(),
  is_super_admin: z.boolean(),
  disabled_at: z.string().datetime().nullable(),
  created_at: z.string().datetime(),
  global_permissions: z.array(globalActionSchema),
  memberships: z.array(userMembershipSchema),
});

export const userListResponseSchema = z.object({
  items: z.array(userListItemSchema),
  next_cursor: z.string().nullable(),
});

const userSortSchema = z.enum(["created_at", "email", "display_name"]);
const sortOrderSchema = z.enum(["asc", "desc"]);

/** Query string: repeated keys via URLSearchParams.getAll. */
export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  team_id: z.array(z.string().min(1)).optional(),
  particular_action: z.array(particularActionSchema).optional(),
  global_action: z.array(globalActionSchema).optional(),
  is_super_admin: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  disabled: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  sort: userSortSchema.optional().default("created_at"),
  order: sortOrderSchema.optional().default("asc"),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  cursor: z.string().min(1).optional(),
});

export const createUserBodySchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(1024),
  display_name: z.string().min(1).max(200),
  is_super_admin: z.boolean().optional().default(false),
  team_id: z.string().min(1).optional(),
  title: z.string().min(1).max(200).nullable().optional(),
  particular_actions: z.array(particularActionSchema).optional(),
});

export const patchUserBodySchema = z
  .object({
    display_name: z.string().min(1).max(200).optional(),
    disabled: z.boolean().optional(),
    password: z.string().min(8).max(1024).optional(),
    is_super_admin: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.display_name !== undefined ||
      value.disabled !== undefined ||
      value.password !== undefined ||
      value.is_super_admin !== undefined,
    { message: "At least one field is required" },
  );

export const globalPermissionBodySchema = z.object({
  action: globalActionSchema,
});

export const createTeamBodySchema = z.object({
  name: z.string().min(1).max(200),
});

export const patchTeamBodySchema = z.object({
  name: z.string().min(1).max(200),
});

export const putTeamMemberBodySchema = z.object({
  title: z.string().min(1).max(200).nullable().optional(),
});

export const teamMemberPermissionBodySchema = z.object({
  action: particularActionSchema,
});

export const teamSchema = z.object({
  id: z.string(),
  name: z.string(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export const teamListResponseSchema = z.object({
  items: z.array(teamSchema),
});

export const teamMemberDtoSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  display_name: z.string(),
  title: z.string().nullable(),
  permissions: z.array(particularActionSchema),
});

export const teamMemberListResponseSchema = z.object({
  items: z.array(teamMemberDtoSchema),
});

export const teamCatalogDtoSchema = z.object({
  catalog_id: z.string(),
  name: z.string(),
});

export const teamCatalogListResponseSchema = z.object({
  items: z.array(teamCatalogDtoSchema),
});

export type LoginBody = z.infer<typeof loginBodySchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
export type CreateUserBody = z.infer<typeof createUserBodySchema>;
export type PatchUserBody = z.infer<typeof patchUserBodySchema>;
export type CreateTeamBody = z.infer<typeof createTeamBodySchema>;
export type PatchTeamBody = z.infer<typeof patchTeamBodySchema>;
export type UserListItem = z.infer<typeof userListItemSchema>;
export type UserMembership = z.infer<typeof userMembershipSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type TeamDto = z.infer<typeof teamSchema>;
export type TeamMemberDto = z.infer<typeof teamMemberDtoSchema>;
export type TeamCatalogDto = z.infer<typeof teamCatalogDtoSchema>;
