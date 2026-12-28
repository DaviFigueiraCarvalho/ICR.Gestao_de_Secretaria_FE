import { describe, expect, it, vi } from "vitest";
import { matchesSearch, mergeById, searchLocalPage, searchPage } from "./search";

describe("search", () => {
  it("ignores accents, case and surrounding spaces", () => {
    expect(matchesSearch(" joao ", "João da Silva")).toBe(true);
    expect(matchesSearch("CONCEIÇÃO", "Maria Conceicao")).toBe(true);
    expect(matchesSearch("pedro", "João", null, undefined)).toBe(false);
    expect(matchesSearch("", null)).toBe(true);
  });

  it("filters and pages local options", () => {
    const items = Array.from({ length: 25 }, (_, id) => ({ id, name: `Célula ${id}` }));
    expect(searchLocalPage(items, 3, "celula")).toHaveLength(5);
  });

  it("uses the search parameter each endpoint expects", async () => {
    const fetchApi = vi.fn().mockResolvedValue(null);
    expect(await searchPage(fetchApi, "/api/members", 1, "ana")).toEqual([]);
    await searchPage(fetchApi, "/api/federations", 1, "sul");
    expect(fetchApi.mock.calls.map(call => call[0])).toEqual([
      "/api/members?pageNumber=1&pageQuantity=10&querySearch=ana",
      "/api/federations?pageNumber=1&pageQuantity=10&search=sul",
    ]);
  });

  it("merges by id keeping the newest version", () => {
    expect(mergeById([{ id: 1, v: "a" }], [{ id: 1, v: "b" }, { id: 2, v: "c" }])).toEqual([
      { id: 1, v: "b" },
      { id: 2, v: "c" },
    ]);
  });
});
