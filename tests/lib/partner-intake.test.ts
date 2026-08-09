import { describe, expect, it } from "vitest";

import {
  MAX_PARTNER_PHOTOS,
  toPartnerSlug,
  validatePartnerPayload,
} from "../../lib/partner-intake";

/**
 * validatePartnerPayload is the trust boundary for the one endpoint in the app
 * an anonymous stranger can write to. The form calls it too, but only this copy
 * matters — the function runs on the service role, so anything that gets past
 * here writes to the database with no RLS above it.
 */

const valid = {
  name: "The Fat Cat",
  description: "Rooftop grill.",
  priceRange: "$$",
  cuisines: ["grill"],
  vibes: ["rooftop"],
  activities: [],
  category: "Restaurant",
  address: "12 Sam Nujoma St, Harare",
  latitude: -17.82,
  longitude: 31.05,
  phone: "077 000 0000",
  website: "fatcat.co.zw",
  contactName: "Rudo",
  contactPhone: "077 000 0000",
  photos: [{ path: "partner-intake/abc/1.jpg", kind: "hero" }],
};

function expectOk(raw: unknown) {
  const result = validatePartnerPayload(raw);
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.payload;
}

function expectError(raw: unknown): string {
  const result = validatePartnerPayload(raw);
  if (result.ok) throw new Error("expected a validation error");
  return result.error;
}

describe("validatePartnerPayload", () => {
  it("accepts and normalises a complete submission", () => {
    const payload = expectOk(valid);
    expect(payload.name).toBe("The Fat Cat");
    expect(payload.latitude).toBe(-17.82);
    expect(payload.photos).toHaveLength(1);
  });

  it("rejects a missing or one-character name", () => {
    expectError({ ...valid, name: "" });
    expectError({ ...valid, name: "x" });
  });

  it("rejects a name with no slug-able characters", () => {
    // Would produce slug "" and collide with every other such venue.
    expectError({ ...valid, name: "!!! ???" });
  });

  it("trims whitespace and accepts numeric-string coordinates from TextInput", () => {
    const payload = expectOk({
      ...valid,
      name: "  Cafe Nush  ",
      latitude: "-17.82",
      longitude: "31.05",
    });
    expect(payload.name).toBe("Cafe Nush");
    expect(payload.latitude).toBe(-17.82);
    expect(payload.longitude).toBe(31.05);
  });

  it("allows an unset pin but not half of one", () => {
    expect(expectOk({ ...valid, latitude: null, longitude: null }).latitude).toBeNull();
    expectError({ ...valid, latitude: -17.82, longitude: null });
    expectError({ ...valid, latitude: null, longitude: 31.05 });
  });

  it("rejects a pin outside Zimbabwe, including swapped lat/lng", () => {
    expectError({ ...valid, latitude: 51.5, longitude: -0.12 });
    // The classic: lat and lng the wrong way round.
    expectError({ ...valid, latitude: 31.05, longitude: -17.82 });
  });

  it("rejects an unknown price range", () => {
    expectError({ ...valid, priceRange: "cheap" });
    // Blank is fine — the field is optional.
    expect(expectOk({ ...valid, priceRange: "" }).priceRange).toBe("");
  });

  it("rejects a photo path outside the partner-intake prefix", () => {
    // A hand-rolled request pointing us at another venue's storage objects.
    expectError({
      ...valid,
      photos: [{ path: "some-other-venue/hero.jpg", kind: "hero" }],
    });
  });

  it("drops malformed photo entries instead of failing the whole submission", () => {
    const payload = expectOk({
      ...valid,
      photos: [
        { path: "partner-intake/abc/1.jpg", kind: "hero" },
        { path: "partner-intake/abc/2.jpg", kind: "not-a-kind" },
        { path: "", kind: "menu" },
        "nonsense",
      ],
    });
    expect(payload.photos).toEqual([{ path: "partner-intake/abc/1.jpg", kind: "hero" }]);
  });

  it("caps the photo count", () => {
    const photos = Array.from({ length: MAX_PARTNER_PHOTOS + 1 }, (_, i) => ({
      path: `partner-intake/abc/${i}.jpg`,
      kind: "menu",
    }));
    expectError({ ...valid, photos });
  });

  it("truncates long free text rather than rejecting it", () => {
    const payload = expectOk({ ...valid, description: "a".repeat(5000) });
    expect(payload.description).toHaveLength(1000);
  });

  it("ignores non-object input", () => {
    expectError(null);
    expectError("hello");
    expectError(42);
  });

  it("defaults absent optional fields instead of throwing", () => {
    const payload = expectOk({ name: "Bare Minimum" });
    expect(payload.cuisines).toEqual([]);
    expect(payload.photos).toEqual([]);
    expect(payload.latitude).toBeNull();
  });
});

describe("toPartnerSlug", () => {
  it("matches the slug shape AddVenueWizard enforces", () => {
    expect(toPartnerSlug("The Fat Cat")).toBe("the-fat-cat");
    expect(toPartnerSlug("  Café  &  Bar!! ")).toBe("caf-bar");
    expect(toPartnerSlug("!!!")).toBe("");
  });
});
