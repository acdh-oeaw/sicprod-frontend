import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation } from "d3-force";

import type { GraphLayoutRequest } from "#/app/types/graph.ts";

type LayoutNode = GraphLayoutRequest["nodes"][number];

self.addEventListener("message", ({ data }: MessageEvent<GraphLayoutRequest>) => {
	const { nodes, links, nodeDistance, nodeRelSize, ticks } = data;
	const simulation = forceSimulation(nodes)
		.stop()
		.force(
			"link",
			forceLink<LayoutNode, GraphLayoutRequest["links"][number]>(links).id((node) => {
				return node.id;
			}),
		)
		.force(
			"charge",
			forceManyBody<LayoutNode>().strength((node) => {
				return -node.val * nodeDistance;
			}),
		)
		.force("center", forceCenter())
		.force(
			"collide",
			forceCollide<LayoutNode>((node) => {
				return Math.sqrt(node.val) * nodeRelSize * 1.1;
			}),
		);
	simulation.tick(ticks);

	self.postMessage(
		nodes.map(({ x, y }) => {
			return { x, y };
		}),
	);
});
