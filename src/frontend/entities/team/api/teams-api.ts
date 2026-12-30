import { configureApiClient } from "@/shared/api/client";
import {
  teamsCreate,
  teamsDelete,
  teamsDeleteCatalog,
  teamsDeleteMember,
  teamsDeleteMemberPermission,
  teamsList,
  teamsListCatalogs,
  teamsListMembers,
  teamsPatch,
  teamsPutCatalog,
  teamsPutMember,
  teamsPutMemberPermission,
  type CreateTeamBody,
  type ParticularAction,
  type PatchTeamBody,
  type PutTeamMemberBody,
  type Team,
  type TeamCatalogListResponse,
  type TeamListResponse,
  type TeamMemberListResponse,
} from "@/shared/api/generated";
import {
  zOkResponse,
  zTeam,
  zTeamCatalogListResponse,
  zTeamListResponse,
  zTeamMemberListResponse,
} from "@/shared/api/generated/zod.gen";

import { toTeamsApiErrorFromResult } from "./teams-api-error";

export type { CreateTeamBody, ParticularAction, PatchTeamBody, Team };
export type TeamList = TeamListResponse;
export type TeamMemberList = TeamMemberListResponse;
export type TeamCatalogList = TeamCatalogListResponse;
export type TeamMember = TeamMemberListResponse["items"][number];
export type TeamCatalog = TeamCatalogListResponse["items"][number];

type SdkResult<T> = {
  data?: T;
  error?: unknown;
  response: Response;
};

function unwrap<T>(result: SdkResult<T>, parse: (data: unknown) => T): T {
  if (result.error || result.data === undefined) {
    throw toTeamsApiErrorFromResult({
      error: result.error,
      response: result.response,
    });
  }
  return parse(result.data);
}

export async function fetchTeams(): Promise<TeamList> {
  configureApiClient();
  const result = await teamsList();
  return unwrap(result, (data) => zTeamListResponse.parse(data));
}

export async function fetchTeamMembers(
  teamId: string,
): Promise<TeamMemberList> {
  configureApiClient();
  const result = await teamsListMembers({ path: { teamId } });
  return unwrap(result, (data) => zTeamMemberListResponse.parse(data));
}

export async function fetchTeamCatalogs(
  teamId: string,
): Promise<TeamCatalogList> {
  configureApiClient();
  const result = await teamsListCatalogs({ path: { teamId } });
  return unwrap(result, (data) => zTeamCatalogListResponse.parse(data));
}

export async function putTeamMember(input: {
  teamId: string;
  userId: string;
  body?: PutTeamMemberBody;
}): Promise<void> {
  configureApiClient();
  const result = await teamsPutMember({
    path: { teamId: input.teamId, userId: input.userId },
    body: input.body ?? {},
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function putTeamMemberPermission(input: {
  teamId: string;
  userId: string;
  action: ParticularAction;
}): Promise<void> {
  configureApiClient();
  const result = await teamsPutMemberPermission({
    path: {
      teamId: input.teamId,
      userId: input.userId,
    },
    body: { action: input.action },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function deleteTeamMemberPermission(input: {
  teamId: string;
  userId: string;
  action: ParticularAction;
}): Promise<void> {
  configureApiClient();
  const result = await teamsDeleteMemberPermission({
    path: {
      teamId: input.teamId,
      userId: input.userId,
      action: input.action,
    },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function deleteTeamMember(input: {
  teamId: string;
  userId: string;
}): Promise<void> {
  configureApiClient();
  const result = await teamsDeleteMember({
    path: { teamId: input.teamId, userId: input.userId },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function createTeam(body: CreateTeamBody): Promise<Team> {
  configureApiClient();
  const result = await teamsCreate({ body });
  return unwrap(result, (data) => zTeam.parse(data));
}

export async function patchTeam(input: {
  teamId: string;
  body: PatchTeamBody;
}): Promise<Team> {
  configureApiClient();
  const result = await teamsPatch({
    path: { teamId: input.teamId },
    body: input.body,
  });
  return unwrap(result, (data) => zTeam.parse(data));
}

export async function deleteTeam(teamId: string): Promise<void> {
  configureApiClient();
  const result = await teamsDelete({ path: { teamId } });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function putTeamCatalog(input: {
  teamId: string;
  catalogId: string;
}): Promise<void> {
  configureApiClient();
  const result = await teamsPutCatalog({
    path: { teamId: input.teamId, catalogId: input.catalogId },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}

export async function deleteTeamCatalog(input: {
  teamId: string;
  catalogId: string;
}): Promise<void> {
  configureApiClient();
  const result = await teamsDeleteCatalog({
    path: { teamId: input.teamId, catalogId: input.catalogId },
  });
  unwrap(result, (data) => zOkResponse.parse(data));
}
