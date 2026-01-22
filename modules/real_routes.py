import os
import argparse
import json
from datetime import datetime

import matplotlib.pyplot as plt
import networkx as nx
import numpy as np
import osmnx as ox
from sklearn.cluster import KMeans


def _decimate(points, max_points=500):
    """Thin a list of [lat, lon] points to avoid clutter while staying on-road."""
    if len(points) <= max_points:
        return points
    stride = max(1, len(points) // max_points)
    return points[::stride] + ([points[-1]] if points[-1] != points[::stride][-1] else [])


def generate_routes(
    place_name: str,
    num_vehicles: int,
    dist_buffer: int = 2000,
    output_dir: str = "outputs",
    max_display_points: int = 500,
):
    """Build patrol routes for a place, with polygon->point buffer fallback."""

    os.makedirs(output_dir, exist_ok=True)
    print("Downloading road network...")
    try:
        G = ox.graph_from_place(place_name, network_type="drive")
        geocode_source = "polygon"
    except TypeError:
        print("⚠️  Place did not resolve to a polygon. Falling back to point buffer geocode...")
        try:
            lat, lon = ox.geocode(place_name)
            G = ox.graph_from_point((lat, lon), dist=dist_buffer, network_type="drive")
            geocode_source = "point_buffer"
            print(f"Fetched network using point buffer around {place_name} (radius {dist_buffer}m).")
        except Exception as e:
            raise RuntimeError(
                f"Geocoding failed for '{place_name}'. Try a broader area or provide a bounding box."
            ) from e

    print("Projecting graph for clustering...")
    G_proj = ox.project_graph(G)
    nodes, edges = ox.graph_to_gdfs(G)
    _, edges_proj = ox.graph_to_gdfs(G_proj)

    edges_proj["mid_x"] = edges_proj.geometry.centroid.x
    edges_proj["mid_y"] = edges_proj.geometry.centroid.y
    points = np.column_stack((edges_proj["mid_x"], edges_proj["mid_y"]))

    print("Clustering into zones...")
    kmeans = KMeans(n_clusters=num_vehicles, random_state=0)
    edges_proj["zone"] = kmeans.fit_predict(points)
    edges["zone"] = edges_proj["zone"]

    colors = ["red", "blue", "green", "orange", "purple", "yellow", "cyan"]

    routes = {}
    waypoints_by_vehicle = {}
    display_waypoints_by_vehicle = {}

    for zone_id in range(num_vehicles):
        print(f"Generating FAST route for Zone {zone_id + 1}...")

        zone_edges = edges[edges["zone"] == zone_id]
        u_nodes = zone_edges.index.get_level_values(0)
        v_nodes = zone_edges.index.get_level_values(1)
        zone_nodes = set(u_nodes).union(set(v_nodes))

        G_zone = G.subgraph(zone_nodes).copy()
        components = list(nx.connected_components(G_zone.to_undirected()))

        full_route = []

        for comp in components:
            subG = G_zone.subgraph(comp)
            start = list(subG.nodes)[0]
            traversal = list(nx.dfs_preorder_nodes(subG, start))

            if not full_route:
                full_route.extend(traversal)
            else:
                try:
                    bridge = ox.shortest_path(G, full_route[-1], traversal[0], weight="length")
                    full_route.extend(bridge[1:])
                except Exception:
                    pass  # disconnected component; just append traversal
                full_route.extend(traversal)

        routes[zone_id] = full_route

        waypoints = []
        for n in full_route:
            lat = G.nodes[n]["y"]
            lon = G.nodes[n]["x"]
            waypoints.append([lat, lon])
        waypoints_by_vehicle[zone_id + 1] = waypoints
        display_waypoints_by_vehicle[zone_id + 1] = _decimate(waypoints, max_points=max_display_points)

    run_id = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    run_dir = os.path.join(output_dir, run_id)
    os.makedirs(run_dir, exist_ok=True)

    fig, ax = ox.plot_graph(G, node_size=0, edge_color="lightgray", edge_linewidth=0.5, show=False, close=False)
    for zone_id in range(num_vehicles):
        route_nodes = routes[zone_id]
        xs = [G.nodes[n]["x"] for n in route_nodes]
        ys = [G.nodes[n]["y"] for n in route_nodes]
        ax.plot(xs, ys, color=colors[zone_id % len(colors)], linewidth=2)
    ax.set_title("Full Patrol Overview")
    overview_path = os.path.join(run_dir, "full_patrol_overview.png")
    plt.savefig(overview_path, dpi=300)
    plt.close()

    vehicle_images = {}
    for zone_id in range(num_vehicles):
        waypoints = waypoints_by_vehicle[zone_id + 1]

        json_path = os.path.join(run_dir, f"vehicle_{zone_id+1}_waypoints.json")
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(waypoints, f, indent=2)

        fig, ax = ox.plot_graph(G, node_size=0, edge_color="lightgray", edge_linewidth=0.5, show=False, close=False)
        xs = [lon for lat, lon in waypoints]
        ys = [lat for lat, lon in waypoints]
        ax.plot(xs, ys, color=colors[zone_id % len(colors)], linewidth=2)
        ax.scatter(xs, ys, color=colors[zone_id % len(colors)], s=5)
        ax.set_title(f"Vehicle {zone_id+1} Patrol Route")
        img_path = os.path.join(run_dir, f"vehicle_{zone_id+1}_route.png")
        plt.savefig(img_path, dpi=300)
        plt.close()

        vehicle_images[zone_id + 1] = {"image": img_path, "waypoints": json_path}

    all_points = [pt for pts in waypoints_by_vehicle.values() for pt in pts]
    center_lat = float(np.mean([p[0] for p in all_points])) if all_points else 0.0
    center_lon = float(np.mean([p[1] for p in all_points])) if all_points else 0.0

    return {
        "run_id": run_id,
        "geocode_source": geocode_source,
        "overview_path": overview_path,
        "vehicle_images": vehicle_images,
        "waypoints": waypoints_by_vehicle,
        "display_waypoints": display_waypoints_by_vehicle,
        "center": {"lat": center_lat, "lon": center_lon},
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--place", type=str, required=True, help="Place name")
    parser.add_argument("--vehicles", type=int, required=True, help="Number of patrol vehicles")
    parser.add_argument("--radius", type=int, default=2000, help="Fallback buffer radius (m) if no polygon found")
    args = parser.parse_args()

    result = generate_routes(args.place, args.vehicles, dist_buffer=args.radius)

    print("\n✅ DONE")
    print("📁 Check the 'outputs' folder:")
    print(f"• {result['overview_path']}")
    print("• vehicle_X_route.png")
    print("• vehicle_X_waypoints.json")


if __name__ == "__main__":
    main()

