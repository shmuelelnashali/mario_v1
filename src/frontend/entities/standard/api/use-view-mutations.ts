"use client";

import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import {
  viewsQueryKey,
  viewVersionsQueryKey,
  viewWriteMutationKey,
} from "./standard-keys";
import {
  deleteCatalogViewVersion,
  generateCatalogViewSql,
  saveCatalogView,
  type CatalogViewVersionListResponse,
  type GenerateCatalogViewSqlBody,
  type SaveCatalogViewBody,
} from "./views-api";

export function useIsCatalogViewWriting(catalogId: string): boolean {
  return useIsMutating({ mutationKey: viewWriteMutationKey(catalogId) }) > 0;
}

export function useGenerateCatalogViewSql(catalogId: string) {
  return useMutation({
    mutationKey: viewWriteMutationKey(catalogId),
    mutationFn: (body: GenerateCatalogViewSqlBody) =>
      generateCatalogViewSql({ catalogId, body }),
  });
}

export function useSaveCatalogView(catalogId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: viewWriteMutationKey(catalogId),
    mutationFn: (body: SaveCatalogViewBody) =>
      saveCatalogView({ catalogId, body }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: viewsQueryKey(catalogId) }),
  });
}

export function useDeleteCatalogViewVersion(catalogId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { viewId: string; versionId: string }) =>
      deleteCatalogViewVersion({ catalogId, ...input }),
    onSuccess: (_result, input) => {
      const versionsKey = viewVersionsQueryKey(catalogId, input.viewId);
      queryClient.setQueryData<CatalogViewVersionListResponse>(
        versionsKey,
        (data) =>
          data && {
            ...data,
            items: data.items.filter(
              (version) => version.id !== input.versionId,
            ),
          },
      );
      // The whole query may be gone, so its history is only marked stale.
      void queryClient.invalidateQueries({
        queryKey: versionsKey,
        refetchType: "none",
      });
      return queryClient.invalidateQueries({
        queryKey: viewsQueryKey(catalogId),
        exact: true,
      });
    },
    // A failed delete often means another user already changed the query.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: viewsQueryKey(catalogId) }),
  });
}
