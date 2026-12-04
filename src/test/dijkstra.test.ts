import { describe, expect, it } from "vitest";
import {
  computeShortestRoute,
  findAdjacentOffRouteNode,
  isNodeOffRoute,
} from "@/lib/dijkstra";
import {
  CONSENSUS_REQUIRED_FRAMES,
  LandmarkRecognitionSession,
  type ReferencePhoto,
  type VisualDescriptor,
} from "@/lib/visual-recognition";
import { INITIAL_AIT_REFERENCE_PHOTOS } from "@/data/ait-reference-photos";

describe("AIT Campus Dijkstra Shortest-Path Navigation", () => {
  it("computes the shortest walking path from AIT Main Entrance Gate to Administrative Block", () => {
    const route = computeShortestRoute("n-main-gate", "n-admin-block");
    expect(route).not.toBeNull();
    if (!route) return;

    expect(route.nodeIds[0]).toBe("n-main-gate");
    expect(route.nodeIds[route.nodeIds.length - 1]).toBe("n-admin-block");
    expect(route.nodeIds).toContain("n-roundabout");
    expect(route.steps.length).toBeGreaterThanOrEqual(4);
    expect(route.totalMeters).toBeGreaterThan(150);
    expect(route.totalMeters).toBeLessThan(500);
  });

  it("routes across multiple AIT campus pairs accurately", () => {
    const pairs: Array<[string, string]> = [
      ["n-back-gate", "n-library"],
      ["n-d-block", "n-senior-hostel"],
      ["n-main-gate", "n-canteen"],
      ["n-a-block", "n-amphitheatre"],
    ];

    for (const [start, end] of pairs) {
      const route = computeShortestRoute(start, end);
      expect(route).not.toBeNull();
      expect(route?.nodeIds[0]).toBe(start);
      expect(route?.nodeIds[route.nodeIds.length - 1]).toBe(end);
      expect(route?.steps.length).toBeGreaterThan(0);
    }
  });

  it("detects wrong-path deviations and recalculates a valid Dijkstra return route", () => {
    const initial = computeShortestRoute("n-main-gate", "n-admin-block");
    expect(initial).not.toBeNull();
    if (!initial) return;

    const offNode = findAdjacentOffRouteNode("n-west-lawn-jct", initial);
    expect(offNode).not.toBeNull();
    if (!offNode) return;

    expect(isNodeOffRoute(offNode.id, initial)).toBe(true);

    const rerouted = computeShortestRoute(offNode.id, "n-admin-block");
    expect(rerouted).not.toBeNull();
    expect(rerouted?.nodeIds[0]).toBe(offNode.id);
    expect(rerouted?.nodeIds[rerouted.nodeIds.length - 1]).toBe("n-admin-block");
  });
});

describe("AIT Multi-Feature Visual Landmark Recognition", () => {
  const makeDescriptor = (seed: number): VisualDescriptor => ({
    colorGrid: Array.from({ length: 36 }, (_, i) => Number((((i + seed * 7) % 10) / 10).toFixed(3))),
    edgeOrientation: Array.from({ length: 8 }, (_, i) => (i === seed % 8 ? 0.95 : 0.1)),
    structureGrid: Array.from({ length: 16 }, (_, i) => ((i + seed) % 2 === 0 ? 0.3 : -0.3)),
  });

  const refs: ReferencePhoto[] = [
    {
      id: "r1",
      locationId: "main-entrance",
      locationName: "AIT Main Entrance Gate",
      caption: "Front arch",
      thumbnailDataUrl: "",
      descriptor: makeDescriptor(1),
      addedAt: "2026-12-04T00:00:00Z",
    },
    {
      id: "r2",
      locationId: "admin-block",
      locationName: "Administrative Block",
      caption: "Main portico",
      thumbnailDataUrl: "",
      descriptor: makeDescriptor(5),
      addedAt: "2026-12-04T00:00:00Z",
    },
  ];

  it("never confirms a location on a single frame and requires multi-frame consensus", () => {
    const session = new LandmarkRecognitionSession();
    const frame = makeDescriptor(1);

    const r1 = session.evaluateFrame(frame, refs);
    expect(r1.status).toBe("scanning");
    expect(r1.locationId).toBeNull();

    const r2 = session.evaluateFrame(frame, refs);
    expect(r2.status).toBe("scanning");
    expect(r2.locationId).toBeNull();

    const r3 = session.evaluateFrame(frame, refs);
    expect(r3.consensusFrames).toBe(CONSENSUS_REQUIRED_FRAMES);
    expect(r3.status).toBe("confirmed");
    expect(r3.locationId).toBe("main-entrance");
  });

  it("distinguishes all 5 uploaded AIT campus reference landmarks without false matches", () => {
    expect(INITIAL_AIT_REFERENCE_PHOTOS).toHaveLength(5);
    for (const target of INITIAL_AIT_REFERENCE_PHOTOS) {
      const session = new LandmarkRecognitionSession();
      let last = session.evaluateFrame(target.descriptor, INITIAL_AIT_REFERENCE_PHOTOS);
      last = session.evaluateFrame(target.descriptor, INITIAL_AIT_REFERENCE_PHOTOS);
      last = session.evaluateFrame(target.descriptor, INITIAL_AIT_REFERENCE_PHOTOS);
      expect(last.status).toBe("confirmed");
      expect(last.locationId).toBe(target.locationId);
      expect(last.confidence).toBeGreaterThan(0.95);
    }
  });
});