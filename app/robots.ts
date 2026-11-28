import type { MetadataRoute } from "next";

/** Nada aqui é para buscador. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
