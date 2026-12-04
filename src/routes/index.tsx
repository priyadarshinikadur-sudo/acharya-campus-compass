import { createFileRoute } from "@tanstack/react-router";
import { CampusNavigationApp } from "@/components/CampusNavigationApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AIT AR Campus Navigation — Adichunchanagiri Institute of Technology" },
      {
        name: "description",
        content:
          "Interactive 3D campus blueprint, Dijkstra shortest-path walking routes, live AR camera arrows, wrong-path rerouting, and visual landmark recognition for AIT Chikkamagaluru.",
      },
      { property: "og:title", content: "AIT AR Campus Navigation — Chikkamagaluru" },
      {
        property: "og:description",
        content:
          "Navigate Adichunchanagiri Institute of Technology (AIT) in 3D and live AR using the official campus master plan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <CampusNavigationApp />;
}
