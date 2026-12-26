import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "http://localhost:3000";
  const routes = [
    "",
    "/features",
    "/pricing",
    "/about",
    "/contact",
    "/login",
    "/register",
    "/voice",
    "/ai-interview",
    "/dashboard",
    "/privacy",
    "/terms",
  ];
  return routes.map((r) => ({
    url: `${base}${r}`,
    lastModified: new Date(),
  }));
}
