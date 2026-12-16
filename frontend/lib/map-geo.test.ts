import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  boundsFromGeometry,
  boundsFromFeatureCollection,
  communeCodeFromFeature,
  departmentCodeFromFeature,
  departmentBlueColor,
  enrichDepartmentsGeoJson,
  filterCommunesGeoJson,
  findCommuneBounds,
  findDepartmentBounds,
  loadCommunesGeoJson,
  UNRANKED_COLOR,
} from "./map-geo";

describe("boundsFromGeometry", () => {
  it("computes bounds for a polygon", () => {
    const bounds = boundsFromGeometry({
      type: "Polygon",
      coordinates: [
        [
          [1, 46],
          [3, 46],
          [3, 48],
          [1, 48],
          [1, 46],
        ],
      ],
    });
    expect(bounds).toEqual([
      [1, 46],
      [3, 48],
    ]);
  });
});

describe("boundsFromFeatureCollection", () => {
  it("unions bounds across features", () => {
    const bounds = boundsFromFeatureCollection({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { code: "75" },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [2, 48],
                [3, 48],
                [3, 49],
                [2, 49],
                [2, 48],
              ],
            ],
          },
        },
        {
          type: "Feature",
          properties: { code: "971" },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [-62, 15],
                [-61, 15],
                [-61, 16],
                [-62, 16],
                [-62, 15],
              ],
            ],
          },
        },
      ],
    });
    expect(bounds).toEqual([
      [-62, 15],
      [3, 49],
    ]);
  });
});

describe("findDepartmentBounds", () => {
  it("finds bounds by department code", () => {
    const bounds = findDepartmentBounds(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { code: "75" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [2, 48],
                  [2.5, 48],
                  [2.5, 48.5],
                  [2, 48.5],
                  [2, 48],
                ],
              ],
            },
          },
        ],
      },
      "75",
    );
    expect(bounds?.[0]).toEqual([2, 48]);
  });
});

describe("filterCommunesGeoJson", () => {
  it("keeps only communes present in the API set", () => {
    const filtered = filterCommunesGeoJson(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { code: "75101", nom: "Paris" },
            geometry: {},
          },
          {
            type: "Feature",
            properties: { code: "99999", nom: "Other" },
            geometry: {},
          },
        ],
      },
      new Set(["75101"]),
      "75101",
    );
    expect(filtered.features).toHaveLength(1);
    expect(filtered.features[0].properties.hp_selected).toBe(1);
    expect(filtered.features[0].properties.hp_fill_color).toBe(
      departmentBlueColor("75101"),
    );
  });
});

describe("communeCodeFromFeature", () => {
  it("reads commune code from feature properties", () => {
    expect(communeCodeFromFeature({ code: "75101", nom: "Paris" })).toBe(
      "75101",
    );
    expect(communeCodeFromFeature({ code_commune: "01094" })).toBe("01094");
    expect(communeCodeFromFeature({ code: "2A004" })).toBe("2A004");
    expect(communeCodeFromFeature({ code: "97105" })).toBe("97105");
  });
});

describe("findCommuneBounds", () => {
  it("finds bounds by commune code", () => {
    const bounds = findCommuneBounds(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { code: "75101" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [2.3, 48.8],
                  [2.4, 48.8],
                  [2.4, 48.9],
                  [2.3, 48.9],
                  [2.3, 48.8],
                ],
              ],
            },
          },
        ],
      },
      "75101",
    );
    expect(bounds?.[0]).toEqual([2.3, 48.8]);
  });

  it("covers every arrondissement when the whole city is selected", () => {
    const square = (code: string, lon: number) => ({
      type: "Feature" as const,
      properties: { code },
      geometry: {
        type: "Polygon" as const,
        coordinates: [[[lon, 48], [lon + 1, 48], [lon + 1, 49], [lon, 49], [lon, 48]]],
      },
    });
    const data = {
      type: "FeatureCollection" as const,
      features: [square("75101", 2), square("75120", 3), square("92050", 8)],
    };
    expect(findCommuneBounds(data, "75056")).toEqual([[2, 48], [4, 49]]);
  });
});

describe("departmentCodeFromFeature", () => {
  it("reads code from feature properties", () => {
    expect(departmentCodeFromFeature({ code: "75", nom: "Paris" })).toBe("75");
    expect(departmentCodeFromFeature({ code_departement: "01" })).toBe("01");
    expect(departmentCodeFromFeature({ code: "2A" })).toBe("2A");
    expect(departmentCodeFromFeature({ code: "971" })).toBe("971");
    expect(departmentCodeFromFeature({ code: 971 })).toBe("971");
  });
});

describe("departmentBlueColor", () => {
  it("returns stable blue hex colors per department code", () => {
    const paris = departmentBlueColor("75");
    const ain = departmentBlueColor("01");
    expect(paris).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ain).toMatch(/^#[0-9a-f]{6}$/i);
    expect(paris).toBe(departmentBlueColor("75"));
    expect(paris).not.toBe(ain);
  });

  it("uses lighter blues in light map theme", () => {
    const dark = departmentBlueColor("75", "dark");
    const light = departmentBlueColor("75", "light");
    expect(dark).not.toBe(light);
  });
});

describe("enrichDepartmentsGeoJson", () => {
  it("marks selected department", () => {
    const enriched = enrichDepartmentsGeoJson(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { code: "75" },
            geometry: {},
          },
          {
            type: "Feature",
            properties: { code: "01" },
            geometry: {},
          },
        ],
      },
      "75",
    );
    expect(enriched.features[0].properties.hp_selected).toBe(1);
    expect(enriched.features[1].properties.hp_selected).toBe(0);
    expect(enriched.features[0].properties.hp_fill_color).toBe(
      departmentBlueColor("75"),
    );
    expect(enriched.features[1].properties.hp_fill_color).toBe(
      departmentBlueColor("01"),
    );
  });
});

describe("outline downloads", () => {
  const collection = (...codes: string[]) => ({
    type: "FeatureCollection" as const,
    features: codes.map((code) => ({ type: "Feature" as const, properties: { code }, geometry: {} })),
  });
  const codesOf = (data: { features: { properties: Record<string, unknown> }[] }) =>
    data.features.map((f) => f.properties.code);
  const stubFetch = (reply: (url: string) => unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({ ok: true, json: async () => reply(url) })),
    );

  afterEach(() => vi.unstubAllGlobals());

  it("ships the 101 departments, overseas included", () => {
    const codes = codesOf(
      JSON.parse(readFileSync("public/geo/departements.json", "utf-8")),
    );
    expect(codes).toHaveLength(101);
    expect(codes).toEqual(expect.arrayContaining(["2A", "57", "971", "976"]));
  });

  it("replaces Lyon by its arrondissements", async () => {
    stubFetch((url) =>
      url.includes("arrondissement-municipal")
        ? collection("69381", "69382")
        : collection("69001", "69123"),
    );
    expect(codesOf(await loadCommunesGeoJson("69"))).toEqual(["69001", "69381", "69382"]);
  });

  it("retries after a failed download", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503 })));
    await expect(loadCommunesGeoJson("01")).rejects.toThrow("HTTP 503");
    stubFetch(() => collection("01001"));
    expect(codesOf(await loadCommunesGeoJson("01"))).toEqual(["01001"]);
  });

  it("greys out communes that are not ranked", () => {
    const filtered = filterCommunesGeoJson(
      collection("67482"),
      new Set(["67482"]),
      undefined,
      "light",
      new Set(["67482"]),
    );
    expect(filtered.features[0].properties.hp_fill_color).toBe(UNRANKED_COLOR.light);
  });
});
