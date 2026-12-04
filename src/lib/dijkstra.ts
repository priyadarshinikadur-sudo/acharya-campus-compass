import {
  CAMPUS_EDGES,
  CAMPUS_NODES,
  METERS_PER_UNIT,
  getNodeById,
  type CampusNode,
} from "@/data/ait-campus";

export type TurnDirection =
  | "start"
  | "straight"
  | "slight-left"
  | "left"
  | "slight-right"
  | "right"
  | "u-turn"
  | "arrive";

export interface RouteStep {
  index: number;
  fromNodeId: string;
  toNodeId: string;
  fromLabel: string;
  toLabel: string;
  turn: TurnDirection;
  turnAngleDeg: number;
  bearingDeg: number;
  distanceUnits: number;
  distanceMeters: number;
  instruction: string;
}

export interface CampusRoute {
  startNodeId: string;
  endNodeId: string;
  nodeIds: string[];
  nodes: CampusNode[];
  steps: RouteStep[];
  totalUnits: number;
  totalMeters: number;
  estimatedWalkMinutes: number;
}

function euclidean(a: CampusNode, b: CampusNode): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/**
 * Bearing in degrees [0, 360) where 0° points toward blueprint North-East compass arrow.
 * Blueprint North arrow points roughly +X / -Z (~75° clockwise from -Z),
 * while standard map bearings use atan2(dx, -dz).
 */
export function segmentBearingDeg(from: CampusNode, to: CampusNode): number {
  const rad = Math.atan2(to.x - from.x, -(to.z - from.z));
  const deg = (rad * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Signed shortest turn angle in (-180, 180]: negative = left, positive = right. */
export function signedTurnAngle(prevBearing: number, nextBearing: number): number {
  let diff = ((nextBearing - prevBearing + 540) % 360) - 180;
  if (diff === -180) diff = 180;
  return Number(diff.toFixed(1));
}

export function classifyTurn(angleDeg: number): TurnDirection {
  const abs = Math.abs(angleDeg);
  if (abs < 20) return "straight";
  if (abs < 50) return angleDeg < 0 ? "slight-left" : "slight-right";
  if (abs < 145) return angleDeg < 0 ? "left" : "right";
  return "u-turn";
}

function formatInstruction(turn: TurnDirection, targetLabel: string, meters: number): string {
  const dist = `~${Math.max(5, Math.round(meters))} m`;
  switch (turn) {
    case "start":
      return `Head toward ${targetLabel} (${dist})`;
    case "straight":
      return `Continue straight toward ${targetLabel} (${dist})`;
    case "slight-left":
      return `Keep slightly left toward ${targetLabel} (${dist})`;
    case "left":
      return `Turn left toward ${targetLabel} (${dist})`;
    case "slight-right":
      return `Keep slightly right toward ${targetLabel} (${dist})`;
    case "right":
      return `Turn right toward ${targetLabel} (${dist})`;
    case "u-turn":
      return `Turn around toward ${targetLabel} (${dist})`;
    case "arrive":
      return `Arrive at ${targetLabel}`;
  }
}

/** Build adjacency list weighted by Euclidean blueprint distance. */
export function buildAdjacency(): Map<string, Array<{ to: string; weight: number }>> {
  const adj = new Map<string, Array<{ to: string; weight: number }>>();
  for (const node of CAMPUS_NODES) {
    adj.set(node.id, []);
  }
  for (const edge of CAMPUS_EDGES) {
    const a = getNodeById(edge.from);
    const b = getNodeById(edge.to);
    if (!a || !b) continue;
    const weight = euclidean(a, b);
    adj.get(edge.from)?.push({ to: edge.to, weight });
    adj.get(edge.to)?.push({ to: edge.from, weight });
  }
  return adj;
}

/**
 * Dijkstra's shortest-path algorithm over the authentic AIT campus pathway graph.
 */
export function computeShortestRoute(startNodeId: string, endNodeId: string): CampusRoute | null {
  const startNode = getNodeById(startNodeId);
  const endNode = getNodeById(endNodeId);
  if (!startNode || !endNode) return null;

  if (startNodeId === endNodeId) {
    return {
      startNodeId,
      endNodeId,
      nodeIds: [startNodeId],
      nodes: [startNode],
      steps: [
        {
          index: 0,
          fromNodeId: startNodeId,
          toNodeId: endNodeId,
          fromLabel: startNode.label,
          toLabel: endNode.label,
          turn: "arrive",
          turnAngleDeg: 0,
          bearingDeg: 0,
          distanceUnits: 0,
          distanceMeters: 0,
          instruction: `You are already at ${endNode.label}`,
        },
      ],
      totalUnits: 0,
      totalMeters: 0,
      estimatedWalkMinutes: 0,
    };
  }

  const adj = buildAdjacency();
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>();

  for (const node of CAMPUS_NODES) {
    dist.set(node.id, Infinity);
    prev.set(node.id, null);
    unvisited.add(node.id);
  }
  dist.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let current: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < best) {
        best = d;
        current = id;
      }
    }

    if (!current || best === Infinity) break;
    if (current === endNodeId) break;
    unvisited.delete(current);

    const neighbors = adj.get(current) ?? [];
    for (const neighbor of neighbors) {
      if (!unvisited.has(neighbor.to)) continue;
      const alt = best + neighbor.weight;
      if (alt < (dist.get(neighbor.to) ?? Infinity)) {
        dist.set(neighbor.to, alt);
        prev.set(neighbor.to, current);
      }
    }
  }

  const finalDist = dist.get(endNodeId);
  if (finalDist === undefined || !Number.isFinite(finalDist)) return null;

  const nodeIds: string[] = [];
  let cursor: string | null = endNodeId;
  while (cursor) {
    nodeIds.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }

  const nodes = nodeIds
    .map((id) => getNodeById(id))
    .filter((n): n is CampusNode => n !== undefined);

  const steps: RouteStep[] = [];
  let prevBearing: number | null = null;

  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    if (!a || !b) continue;
    const bearing = segmentBearingDeg(a, b);
    const segUnits = euclidean(a, b);
    const segMeters = segUnits * METERS_PER_UNIT;
    const turnAngle = prevBearing === null ? 0 : signedTurnAngle(prevBearing, bearing);
    const turn: TurnDirection = prevBearing === null ? "start" : classifyTurn(turnAngle);
    steps.push({
      index: i,
      fromNodeId: a.id,
      toNodeId: b.id,
      fromLabel: a.label,
      toLabel: b.label,
      turn,
      turnAngleDeg: turnAngle,
      bearingDeg: Number(bearing.toFixed(1)),
      distanceUnits: Number(segUnits.toFixed(2)),
      distanceMeters: Math.round(segMeters),
      instruction: formatInstruction(turn, b.label, segMeters),
    });
    prevBearing = bearing;
  }

  const totalMeters = Math.round(finalDist * METERS_PER_UNIT);
  // Average campus walking speed ~75 m/min (1.25 m/s)
  const estimatedWalkMinutes = Math.max(1, Math.round(totalMeters / 75));

  return {
    startNodeId,
    endNodeId,
    nodeIds,
    nodes,
    steps,
    totalUnits: Number(finalDist.toFixed(2)),
    totalMeters,
    estimatedWalkMinutes,
  };
}

/** Check whether the student's detected node is off the active planned route. */
export function isNodeOffRoute(detectedNodeId: string, route: CampusRoute): boolean {
  return !route.nodeIds.includes(detectedNodeId);
}

/**
 * Pick a real adjacent off-route campus node from the current position so the user
 * can test wrong-turn detection and live Dijkstra rerouting cleanly.
 */
export function findAdjacentOffRouteNode(
  currentNodeId: string,
  route: CampusRoute,
): CampusNode | null {
  const adj = buildAdjacency();
  const routeSet = new Set(route.nodeIds);
  const directNeighbors = adj.get(currentNodeId) ?? [];
  for (const n of directNeighbors) {
    if (!routeSet.has(n.to)) {
      return getNodeById(n.to) ?? null;
    }
  }
  // Fallback: check one hop away from any visited/upcoming route node
  for (const id of route.nodeIds) {
    const neighbors = adj.get(id) ?? [];
    for (const n of neighbors) {
      if (!routeSet.has(n.to)) {
        return getNodeById(n.to) ?? null;
      }
    }
  }
  return null;
}

/** Compute remaining walking meters from a given route index onward. */
export function computeRemainingMeters(route: CampusRoute, currentStepIndex: number): number {
  let sum = 0;
  for (let i = Math.max(0, currentStepIndex); i < route.steps.length; i++) {
    sum += route.steps[i]?.distanceMeters ?? 0;
  }
  return sum;
}