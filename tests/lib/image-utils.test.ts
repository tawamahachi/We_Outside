import { describe, expect, it } from "vitest";
import {
  extractStoragePathFromPublicUrl,
  normalizeTransformOptions,
} from "../../lib/image-utils";

describe("image-utils", () => {
  it("returns undefined when no transform values are provided", () => {
    expect(normalizeTransformOptions()).toBeUndefined();
    expect(normalizeTransformOptions({ width: 0, height: 0 })).toBeUndefined();
  });

  it("rounds transform values and preserves resize intent", () => {
    expect(
      normalizeTransformOptions({
        width: 399.7,
        height: 220.2,
        quality: 81.4,
        resize: "cover",
      }),
    ).toEqual({
      width: 400,
      height: 220,
      quality: 81,
      resize: "cover",
    });
  });

  it("extracts the bucket-relative path from a public Supabase URL", () => {
    const publicUrl =
      "https://abccompany.supabase.co/storage/v1/object/public/restaurant-photos/restaurants%2Fhero%20shot.jpg?width=1200";

    expect(
      extractStoragePathFromPublicUrl(publicUrl, "restaurant-photos"),
    ).toBe("restaurants/hero shot.jpg");
  });

  it("returns null for unrelated URLs", () => {
    expect(
      extractStoragePathFromPublicUrl(
        "https://example.com/images/hero.jpg",
        "restaurant-photos",
      ),
    ).toBeNull();
  });
});
