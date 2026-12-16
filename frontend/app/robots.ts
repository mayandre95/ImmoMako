import type { MetadataRoute } from "next";

/** The terms of use of DVF (French sales data) forbid indexing by search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
