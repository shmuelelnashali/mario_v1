import type { UserListItem } from "@/entities/user";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";

const adminCopy = copy.adminUsers;

type UsersMembershipsCellProps = {
  row: UserListItem;
  showGlobals: boolean;
};

export function UsersMembershipsCell({
  row,
  showGlobals,
}: UsersMembershipsCellProps) {
  if (row.memberships.length === 0 && row.global_permissions.length === 0) {
    return (
      <span className="text-muted-foreground">{adminCopy.noMemberships}</span>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 py-1">
      {showGlobals && row.global_permissions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-muted-foreground text-xs">
            {adminCopy.globalLabel}:
          </span>
          {row.global_permissions.map((action) => (
            <Badge key={action} variant="outline">
              {adminCopy.globalActions[action]}
            </Badge>
          ))}
        </div>
      ) : null}
      {row.memberships.map((membership) => (
        <div
          key={membership.team_id}
          className="flex flex-wrap items-center gap-1"
        >
          <span className="text-xs font-medium">{membership.team_name}</span>
          {membership.title ? (
            <span className="text-muted-foreground text-xs">
              ({membership.title})
            </span>
          ) : null}
          {membership.permissions.map((action) => (
            <Badge key={`${membership.team_id}-${action}`} variant="secondary">
              {adminCopy.particularActions[action]}
            </Badge>
          ))}
        </div>
      ))}
    </div>
  );
}
