<script setup lang="ts">
import * as d3 from "d3-force";
import ForceGraph from "force-graph";

import type { GraphData, GraphLayoutRequest, GraphLink, GraphNode } from "#/app/types/graph.ts";

const props = defineProps<{
	graph: GraphData;
	nodeDistance: number;
	preserveLayout?: boolean;
}>();
/** Used for nodes without a color, e.g. of an unknown entity type. */
const fallbackNodeColor = "#a3a3a3";

const forcegraph = shallowRef<ForceGraph<GraphNode, GraphLink>>();
const networkContainer = ref<HTMLElement>();
const localePath = useLocalePath();
const router = useRouter();

function getNodeId(endpoint: GraphLink["source"]) {
	return typeof endpoint === "object" ? endpoint.id : endpoint?.toString();
}

function indexLinks(links: Array<GraphLink>) {
	const linksByNode = new Map<string, Set<GraphLink>>();
	for (const link of links) {
		for (const endpoint of [link.source, link.target]) {
			const id = getNodeId(endpoint);
			if (id === undefined) continue;
			const incidentLinks = linksByNode.get(id) ?? new Set<GraphLink>();
			incidentLinks.add(link);
			linksByNode.set(id, incidentLinks);
		}
	}
	return linksByNode;
}

let linksByNode = indexLinks(props.graph.links);
let layoutWorker: Worker | undefined;
let fittedLayout = false;

function seedPositions(
	next: GraphData,
	previous: GraphData,
	nextLinksByNode: ReturnType<typeof indexLinks>,
) {
	const previousNodes = new Map(
		previous.nodes.map((node) => {
			return [node.id, node];
		}),
	);

	for (const [index, node] of next.nodes.entries()) {
		const existing = previousNodes.get(node.id);
		if (existing) {
			node.x = existing.x;
			node.y = existing.y;
			continue;
		}

		let x = 0;
		let y = 0;
		let count = 0;
		for (const link of nextLinksByNode.get(node.id) ?? []) {
			const source = getNodeId(link.source);
			const neighborId = source === node.id ? getNodeId(link.target) : source;
			const neighbor = neighborId === undefined ? undefined : previousNodes.get(neighborId);
			if (neighbor?.x !== undefined && neighbor.y !== undefined) {
				x += neighbor.x;
				y += neighbor.y;
				count++;
			}
		}
		if (count > 0) {
			// Offset nodes with the same neighbors so they start at distinct positions.
			const angle = index * Math.PI * (3 - Math.sqrt(5));
			const radius = 4 * Math.sqrt(node.val);
			node.x = x / count + Math.cos(angle) * radius;
			node.y = y / count + Math.sin(angle) * radius;
		}
	}
}

function layoutNetwork(graph: ForceGraph<GraphNode, GraphLink>) {
	layoutWorker?.terminate();
	layoutWorker = undefined;

	const data = props.graph;
	const nextLinksByNode = indexLinks(data.links);
	const previous = graph.graphData();
	if (previous.nodes !== data.nodes) {
		seedPositions(data, previous, nextLinksByNode);
	}

	function render() {
		linksByNode = nextLinksByNode;
		highlightNode(graph);
		graph.graphData({ ...data });
	}

	if (data.nodes.length === 0) {
		render();
		return;
	}

	const worker = new Worker(new URL("../lib/graph-layout.worker.ts", import.meta.url), {
		type: "module",
	});
	layoutWorker = worker;
	worker.onmessage = ({ data: positions }: MessageEvent<Array<Pick<GraphNode, "x" | "y">>>) => {
		if (layoutWorker !== worker) return;
		worker.terminate();
		layoutWorker = undefined;
		for (const [index, node] of data.nodes.entries()) {
			const position = positions[index];
			if (position) {
				node.x = position.x;
				node.y = position.y;
			}
		}
		render();
	};
	worker.onerror = () => {
		if (layoutWorker !== worker) return;
		worker.terminate();
		layoutWorker = undefined;
		render();
	};

	const request: GraphLayoutRequest = {
		nodes: data.nodes.map(({ id, val, x, y }) => {
			return { id, val, x, y };
		}),
		links: data.links.flatMap((link) => {
			const source = getNodeId(link.source);
			const target = getNodeId(link.target);
			return source === undefined || target === undefined ? [] : [{ source, target }];
		}),
		nodeDistance: props.nodeDistance,
		nodeRelSize: graph.nodeRelSize(),
		ticks: fittedLayout ? 24 : 100,
	};
	worker.postMessage(request);
}

function highlightNode(graph: ForceGraph<GraphNode, GraphLink>, node?: GraphNode | null) {
	const highlightedLinks = node ? linksByNode.get(node.id) : undefined;
	const highlightedNodes = new Set<string>();
	for (const link of highlightedLinks ?? []) {
		const source = getNodeId(link.source);
		const target = getNodeId(link.target);
		if (source !== undefined) highlightedNodes.add(source);
		if (target !== undefined) highlightedNodes.add(target);
	}

	// Setting the color accessors requests a redraw even after the simulation has stopped.
	graph
		.linkColor((link) => {
			return highlightedLinks?.has(link) ? "#aaaaaa" : "#cccccc30";
		})
		.nodeColor((entry) => {
			const color = entry.color ?? fallbackNodeColor;
			return highlightedNodes.size === 0
				? `${color}d0`
				: highlightedNodes.has(entry.id)
					? color
					: `${color}55`;
		});
}

function initSigma() {
	if (!import.meta.client) {
		return;
	}

	if (!networkContainer.value) {
		return;
	}

	const height = networkContainer.value.clientHeight - 1;
	const width = networkContainer.value.clientWidth - 1;
	const myGraph = new ForceGraph<GraphNode, GraphLink>(networkContainer.value);
	forcegraph.value = myGraph
		.cooldownTicks(0)
		.height(height)
		.width(width)
		.onNodeClick((node) => {
			const path = localePath(`/detail/${node.class}/${node.id}`);
			void router.push(path);
		})
		.onNodeHover((node) => {
			highlightNode(myGraph, node);
		});
	highlightNode(myGraph);
	if (props.preserveLayout) {
		myGraph.onEngineStop(() => {
			if (!fittedLayout && myGraph.graphData().nodes.length > 0) {
				fittedLayout = true;
				myGraph.zoomToFit(0);
			}
		});
		layoutNetwork(myGraph);
		return;
	}

	myGraph.graphData(props.graph).warmupTicks(100);
	forcegraph.value.d3Force(
		"collide",
		d3.forceCollide<GraphNode>((node) => {
			return Math.sqrt(node.val) * myGraph.nodeRelSize() * 1.1;
		}),
	);
	forcegraph.value.d3Force(
		"charge",
		d3.forceManyBody<GraphNode>().strength((node) => {
			return -node.val * props.nodeDistance;
		}),
	);
	forcegraph.value.onEngineStop(() => {
		forcegraph.value?.zoomToFit(400);
		forcegraph.value?.cooldownTicks(100);
		// oxlint-disable-next-line eslint/no-empty-function
		forcegraph.value?.onEngineStop(() => {});
	});
}
onMounted(() => {
	void nextTick(initSigma);
});
onBeforeUnmount(() => {
	layoutWorker?.terminate();
	layoutWorker = undefined;
	forcegraph.value?._destructor();
});
watch(
	[
		() => {
			return props.graph;
		},
		() => {
			return props.nodeDistance;
		},
	],
	([data, distance], [previousData, previousDistance]) => {
		const graph = forcegraph.value;
		if (!graph) return;
		if (props.preserveLayout) {
			layoutNetwork(graph);
			return;
		}
		if (data !== previousData) {
			linksByNode = indexLinks(data.links);
			highlightNode(graph);
			graph.graphData(data);
		}
		if (distance !== previousDistance) {
			graph.d3Force(
				"charge",
				d3.forceManyBody<GraphNode>().strength((node) => {
					return -node.val * distance;
				}),
			);
		}
		graph.d3ReheatSimulation();
	},
);
</script>

<template>
	<div id="networkContainer" ref="networkContainer" class="size-full overflow-hidden" />
</template>
