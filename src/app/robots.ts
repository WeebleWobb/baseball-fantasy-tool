import type { MetadataRoute } from "next";

// Not publicly released yet: ask every crawler to stay out.
// Replace with the launch rules at public release, together with the
// robots metadata in src/app/layout.tsx.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
