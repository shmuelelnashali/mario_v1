import "server-only";

/** Geodatabase behavior a plain SQL insert would bypass. */
export type DatasetBehavior = {
  hasDomains: boolean;
  hasSubtypes: boolean;
  hasRelationships: boolean;
  hasAttributeRules: boolean;
};

/** Editor tracking columns (upper case), for the writer to fill itself. */
export type EditorTracking = {
  isUtc: boolean;
  createdAt: string | null;
  editedAt: string | null;
  creator: string | null;
  editor: string | null;
};

export type ItemDefinition = {
  behavior: DatasetBehavior;
  tracking: EditorTracking | null;
};

function tagText(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`).exec(xml);
  const text = match?.[1]?.trim();
  return text ? text : null;
}

function columnTag(xml: string, tag: string): string | null {
  return tagText(xml, tag)?.toUpperCase() ?? null;
}

/** Whether a list element holds anything at all. */
function hasChildren(xml: string, tag: string): boolean {
  return new RegExp(`<${tag}(?:\\s[^>]*)?>\\s*<(?!/${tag}>)`).test(xml);
}

function trackingOf(xml: string): EditorTracking | null {
  if (tagText(xml, "EditorTrackingEnabled") !== "true") return null;
  return {
    isUtc: tagText(xml, "IsTimeInUTC") !== "false",
    createdAt: columnTag(xml, "CreatedAtFieldName"),
    editedAt: columnTag(xml, "EditedAtFieldName"),
    creator: columnTag(xml, "CreatorFieldName"),
    editor: columnTag(xml, "EditorFieldName"),
  };
}

/** What the geodatabase's XML definition of a dataset says that we act on. */
export function parseItemDefinition(xml: string): ItemDefinition {
  return {
    behavior: {
      hasDomains: tagText(xml, "DomainName") !== null,
      hasSubtypes:
        tagText(xml, "SubtypeFieldName") !== null ||
        tagText(xml, "SubtypeCode") !== null,
      hasRelationships: hasChildren(xml, "RelationshipClassNames"),
      hasAttributeRules: hasChildren(xml, "AttributeRules"),
    },
    tracking: trackingOf(xml),
  };
}
