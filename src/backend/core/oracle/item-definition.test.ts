import { describe, expect, it } from "vitest";

import { parseItemDefinition } from "./item-definition";

describe("parseItemDefinition", () => {
  it("finds nothing special in a plain definition", () => {
    const xml =
      "<D><EditorTrackingEnabled>false</EditorTrackingEnabled><SubtypeFieldName></SubtypeFieldName><RelationshipClassNames xsi:type='Names'></RelationshipClassNames><AttributeRules/></D>";

    expect(parseItemDefinition(xml)).toEqual({
      behavior: {
        hasDomains: false,
        hasSubtypes: false,
        hasRelationships: false,
        hasAttributeRules: false,
      },
      tracking: null,
    });
  });

  it("finds each behavior", () => {
    const xml =
      "<D><Domain><DomainName>Kinds</DomainName></Domain><SubtypeFieldName>KIND</SubtypeFieldName><RelationshipClassNames><Name>R</Name></RelationshipClassNames><AttributeRules xsi:type='A'><AttributeRule/></AttributeRules></D>";

    expect(parseItemDefinition(xml).behavior).toEqual({
      hasDomains: true,
      hasSubtypes: true,
      hasRelationships: true,
      hasAttributeRules: true,
    });
  });

  it("reads editor tracking, in UTC unless it says otherwise", () => {
    const xml =
      "<D><EditorTrackingEnabled>true</EditorTrackingEnabled><CreatorFieldName></CreatorFieldName><EditedAtFieldName>last_update</EditedAtFieldName></D>";

    expect(parseItemDefinition(xml).tracking).toEqual({
      isUtc: true,
      createdAt: null,
      editedAt: "LAST_UPDATE",
      creator: null,
      editor: null,
    });
    expect(
      parseItemDefinition(
        xml.replace("</D>", "<IsTimeInUTC>false</IsTimeInUTC></D>"),
      ).tracking?.isUtc,
    ).toBe(false);
  });
});
