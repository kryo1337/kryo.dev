import type { Metadata } from "next";
import { WORLD_URL } from "@/components/world/bake";
import { LAYERS_URL } from "@/components/world/render/layers";
import WorldClient from "@/components/world/WorldClient";

export const metadata: Metadata = {
  title: "world",
  description: "Walk around a minecraft hub and explore my projects",
  alternates: {
    canonical: "/world",
  },
  openGraph: {
    type: "website",
    url: "/world",
    title: "world | kryo.dev",
    description: "Walk around a minecraft hub and explore my projects",
  },
};

const PRELOADS = process.env.NODE_ENV === "production" ? [WORLD_URL, LAYERS_URL] : [];

export default function WorldPage() {
  return <WorldClient preloads={PRELOADS} />;
}
