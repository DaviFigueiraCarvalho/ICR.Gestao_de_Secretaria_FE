import { buildPaginatedListEndpoint } from "./paginated-list-query";

export interface MemberListQuery {
  pageNumber: number;
  pageQuantity: number;
  querySearch?: string;
  federationId?: number;
  churchId?: number;
  cellId?: number;
}

export const buildMemberListEndpoint = ({ pageNumber, pageQuantity, querySearch, ...filters }: MemberListQuery): string => {
  const hasFilter = Object.values(filters).some(value => typeof value === "number");
  const { federationId, churchId, cellId } = filters;
  return buildPaginatedListEndpoint(hasFilter ? "/api/members/filter" : "/api/members", {
    pageNumber,
    pageQuantity,
    querySearch,
    filters: { federationId, churchId, cellId },
  });
};
