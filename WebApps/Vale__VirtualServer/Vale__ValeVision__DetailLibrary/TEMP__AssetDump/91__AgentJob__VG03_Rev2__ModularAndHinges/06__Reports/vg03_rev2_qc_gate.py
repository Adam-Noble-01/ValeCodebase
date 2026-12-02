#!/usr/bin/env python3
"""
VG03 Rev2 Offline Quality Control Gate (Read-Only JSON & Mesh Audit)
Verifies Gates V1, V2, and V3 against exported JSON files in StagingLibrary.
"""

from __future__ import annotations

import argparse
import datetime
import glob
import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import trimesh

DEFAULT_STAGING = Path(
    r"D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary"
    r"\TEMP__AssetDump\91__AgentJob__VG03_Rev2__ModularAndHinges\StagingLibrary"
)

TOL_MM = 0.05
OVERLAP_TOL_MM = 0.02


class GateResult:
    def __init__(self, gate: str, check_id: str, passed: bool, detail: str) -> None:
        self.gate = gate
        self.check_id = check_id
        self.passed = passed
        self.detail = detail

    @property
    def status(self) -> str:
        return "PASS" if self.passed else "FAIL"


def find_asset_json(staging: Path, vale_id: str) -> Path | None:
    patterns = [
        str(staging / "**" / f"{vale_id}__*__ProductData__.json"),
        str(staging / "**" / f"{vale_id}__*__ComponentData__.json"),
        str(staging / "**" / f"{vale_id}__*__AssemblyData__.json"),
        str(staging / "**" / f"{vale_id}__*Data__.json"),
    ]
    for pat in patterns:
        matches = sorted(glob.glob(pat, recursive=True))
        if matches:
            return Path(matches[0])
    return None


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def build_trimesh(data: dict[str, Any]) -> trimesh.Trimesh | None:
    geom = data.get("DetailAsset__Record__Geometry3d", {})
    verts = geom.get("Geometry__VerticesMm", [])
    faces = geom.get("Geometry__Faces", [])
    if not verts or not faces:
        return None
    tris: list[list[int]] = []
    for face in faces:
        idx = face.get("Face__Indices", [])
        for i in range(0, len(idx) - 2, 3):
            tris.append([idx[i], idx[i + 1], idx[i + 2]])
    if not tris:
        return None
    return trimesh.Trimesh(vertices=np.array(verts, dtype=float), faces=np.array(tris, dtype=int), process=False)


def get_verts_array(data: dict[str, Any]) -> np.ndarray:
    geom = data.get("DetailAsset__Record__Geometry3d", {})
    verts = geom.get("Geometry__VerticesMm", [])
    if not verts:
        return np.zeros((0, 3), dtype=float)
    return np.array(verts, dtype=float)


def get_face_materials(data: dict[str, Any]) -> set[str]:
    geom = data.get("DetailAsset__Record__Geometry3d", {})
    return {str(f.get("Face__Material", "")) for f in geom.get("Geometry__Faces", [])}


def approx_eq(a: float, b: float, tol: float = TOL_MM) -> bool:
    return abs(a - b) <= tol


def vec_approx_eq(a: list[float] | np.ndarray, b: list[float] | np.ndarray, tol: float = TOL_MM) -> bool:
    return len(a) == len(b) and all(abs(float(x) - float(y)) <= tol for x, y in zip(a, b))


def transform_points(pts: np.ndarray, pos: list[float], rot_deg: list[float], scale: list[float]) -> np.ndarray:
    if len(pts) == 0:
        return pts
    out = pts.astype(float).copy()
    sx, sy, sz = (float(scale[0]), float(scale[1]), float(scale[2])) if len(scale) == 3 else (1.0, 1.0, 1.0)
    out[:, 0] *= sx
    out[:, 1] *= sy
    out[:, 2] *= sz

    rx, ry, rz = [math.radians(float(v)) for v in (rot_deg if len(rot_deg) == 3 else [0.0, 0.0, 0.0])]
    if abs(rx) > 1e-9 or abs(ry) > 1e-9 or abs(rz) > 1e-9:
        cx, sx_r = math.cos(rx), math.sin(rx)
        cy, sy_r = math.cos(ry), math.sin(ry)
        cz, sz_r = math.cos(rz), math.sin(rz)
        mx = np.array([[1, 0, 0], [0, cx, -sx_r], [0, sx_r, cx]])
        my = np.array([[cy, 0, sy_r], [0, 1, 0], [-sy_r, 0, cy]])
        mz = np.array([[cz, -sz_r, 0], [sz_r, cz, 0], [0, 0, 1]])
        rot_m = mz @ my @ mx
        out = out @ rot_m.T

    px, py, pz = [float(v) for v in (pos if len(pos) == 3 else [0.0, 0.0, 0.0])]
    out[:, 0] += px
    out[:, 1] += py
    out[:, 2] += pz
    return out


def node_world_aabb(
    node: dict[str, Any],
    nodes_by_uid: dict[str, dict[str, Any]],
    verts_cache: dict[str, np.ndarray],
) -> tuple[np.ndarray, np.ndarray] | None:
    vid = node.get("Node__RefValeId")
    if not vid or vid not in verts_cache:
        return None
    pts = verts_cache[vid]
    if len(pts) == 0:
        return None
    chain: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = node
    while cur is not None:
        chain.append(cur)
        puid = cur.get("Node__ParentUid")
        cur = nodes_by_uid.get(puid) if puid else None
    for item in chain:
        pts = transform_points(
            pts,
            item.get("Node__PositionSuMm", [0.0, 0.0, 0.0]),
            item.get("Node__RotationSuDeg", [0.0, 0.0, 0.0]),
            item.get("Node__Scale", [1.0, 1.0, 1.0]),
        )
    return pts.min(axis=0), pts.max(axis=0)


def aabb_overlap_mm(a: tuple[np.ndarray, np.ndarray], b: tuple[np.ndarray, np.ndarray]) -> list[float]:
    overlaps = []
    for i in range(3):
        ov = min(float(a[1][i]), float(b[1][i])) - max(float(a[0][i]), float(b[0][i]))
        overlaps.append(ov)
    return overlaps


def aabbs_intersect(a: tuple[np.ndarray, np.ndarray], b: tuple[np.ndarray, np.ndarray], tol: float = OVERLAP_TOL_MM) -> tuple[bool, list[float]]:
    ovs = aabb_overlap_mm(a, b)
    return all(ov > tol for ov in ovs), ovs


def check_gate_v1(staging: Path) -> list[GateResult]:
    results: list[GateResult] = []
    required_hinges = ["30_1012", "30_1002", "30_1013", "30_1014", "30_1015", "30_1016"]
    loaded: dict[str, dict[str, Any]] = {}
    for vid in required_hinges:
        p = find_asset_json(staging, vid)
        if p is None:
            results.append(GateResult("V1", f"V1.0_{vid}_exists", False, f"Missing JSON for {vid} in StagingLibrary."))
        else:
            loaded[vid] = load_json(p)

    # Check 30_1013 + 30_1014 vs 30_1012 (12.0 x 58.0 x 100.0 mm, MAT613 Bronze)
    if all(k in loaded for k in ("30_1012", "30_1013", "30_1014")):
        ref = loaded["30_1012"]
        f_leaf = loaded["30_1013"]
        c_leaf = loaded["30_1014"]
        ref_min = ref["DetailAsset__Record__OriginAndBounds"]["Bounds__MinMm"]
        ref_max = ref["DetailAsset__Record__OriginAndBounds"]["Bounds__MaxMm"]

        for vid, d in [("30_1013", f_leaf), ("30_1014", c_leaf)]:
            spec_mat = d.get("DetailAsset__Record__Specification", {}).get("Spec__DefaultFaceMat", "")
            face_mats = get_face_materials(d)
            mesh = build_trimesh(d)
            mat_ok = spec_mat.startswith("MAT613") and bool(face_mats) and all(m.startswith("MAT613") for m in face_mats)
            mesh_ok = mesh is not None and len(mesh.faces) > 0 and float(mesh.area) > 10.0
            results.append(
                GateResult(
                    "V1",
                    f"V1.1_{vid}_material_and_mesh",
                    mat_ok and mesh_ok,
                    f"spec_mat={spec_mat}, face_mats={sorted(face_mats)}, tris={len(mesh.faces) if mesh else 0}, area={round(float(mesh.area), 2) if mesh else 0}",
                )
            )

        v13 = get_verts_array(f_leaf)
        v14 = get_verts_array(c_leaf)
        if len(v13) > 0 and len(v14) > 0:
            comb = np.vstack([v13, v14])
            c_min = comb.min(axis=0).tolist()
            c_max = comb.max(axis=0).tolist()
            dims = [c_max[i] - c_min[i] for i in range(3)]
            env_ok = vec_approx_eq(c_min, ref_min) and vec_approx_eq(c_max, ref_max) and vec_approx_eq(dims, [12.0, 58.0, 100.0])
            results.append(
                GateResult(
                    "V1",
                    "V1.1_30_1013_plus_30_1014_envelope",
                    env_ok,
                    f"combined_min={[round(x, 2) for x in c_min]}, combined_max={[round(x, 2) for x in c_max]}, dims={[round(x, 2) for x in dims]} vs 30_1012 {ref_min}..{ref_max}",
                )
            )
        else:
            results.append(GateResult("V1", "V1.1_30_1013_plus_30_1014_envelope", False, "Empty vertex array in 30_1013 or 30_1014."))
    else:
        results.append(GateResult("V1", "V1.1_30_1013_plus_30_1014_envelope", False, "Cannot verify envelope because 30_1013/30_1014/30_1012 JSON is missing."))

    # Check 30_1015 + 30_1016 vs 30_1002 (100.0 x 58.0 x 12.0 mm, MAT613 Bronze)
    if all(k in loaded for k in ("30_1002", "30_1015", "30_1016")):
        ref = loaded["30_1002"]
        f_leaf = loaded["30_1015"]
        c_leaf = loaded["30_1016"]
        ref_min = ref["DetailAsset__Record__OriginAndBounds"]["Bounds__MinMm"]
        ref_max = ref["DetailAsset__Record__OriginAndBounds"]["Bounds__MaxMm"]

        for vid, d in [("30_1015", f_leaf), ("30_1016", c_leaf)]:
            spec_mat = d.get("DetailAsset__Record__Specification", {}).get("Spec__DefaultFaceMat", "")
            face_mats = get_face_materials(d)
            mesh = build_trimesh(d)
            mat_ok = spec_mat.startswith("MAT613") and bool(face_mats) and all(m.startswith("MAT613") for m in face_mats)
            mesh_ok = mesh is not None and len(mesh.faces) > 0 and float(mesh.area) > 10.0
            results.append(
                GateResult(
                    "V1",
                    f"V1.2_{vid}_material_and_mesh",
                    mat_ok and mesh_ok,
                    f"spec_mat={spec_mat}, face_mats={sorted(face_mats)}, tris={len(mesh.faces) if mesh else 0}, area={round(float(mesh.area), 2) if mesh else 0}",
                )
            )

        v15 = get_verts_array(f_leaf)
        v16 = get_verts_array(c_leaf)
        if len(v15) > 0 and len(v16) > 0:
            comb = np.vstack([v15, v16])
            c_min = comb.min(axis=0).tolist()
            c_max = comb.max(axis=0).tolist()
            dims = [c_max[i] - c_min[i] for i in range(3)]
            env_ok = vec_approx_eq(c_min, ref_min) and vec_approx_eq(c_max, ref_max) and vec_approx_eq(dims, [100.0, 58.0, 12.0])
            results.append(
                GateResult(
                    "V1",
                    "V1.2_30_1015_plus_30_1016_envelope",
                    env_ok,
                    f"combined_min={[round(x, 2) for x in c_min]}, combined_max={[round(x, 2) for x in c_max]}, dims={[round(x, 2) for x in dims]} vs 30_1002 {ref_min}..{ref_max}",
                )
            )
        else:
            results.append(GateResult("V1", "V1.2_30_1015_plus_30_1016_envelope", False, "Empty vertex array in 30_1015 or 30_1016."))
    else:
        results.append(GateResult("V1", "V1.2_30_1015_plus_30_1016_envelope", False, "Cannot verify envelope because 30_1015/30_1016/30_1002 JSON is missing."))

    # Check 21_1001 hinge placement & ROT001 alignment
    p21_1 = find_asset_json(staging, "21_1001")
    if p21_1 is None:
        results.append(GateResult("V1", "V1.3_21_1001_hinge_split", False, "Missing 21_1001 assembly JSON."))
    else:
        a1 = load_json(p21_1)
        nodes = a1.get("DetailAssembly__Record__Nodes", [])
        outer_13 = [n for n in nodes if n.get("Node__ParentUid") == "GRP-01-OUTERFRAME" and n.get("Node__RefValeId") == "30_1013"]
        leaf_14 = [n for n in nodes if n.get("Node__ParentUid") == "GRP-02-SIDEHUNGCASEMENTLE" and n.get("Node__RefValeId") == "30_1014"]
        legacy_12 = [n for n in nodes if n.get("Node__RefValeId") == "30_1012"]
        pos_13 = sorted([n.get("Node__PositionSuMm", []) for n in outer_13], key=lambda p: p[2] if len(p) == 3 else 0)
        pos_14 = sorted([n.get("Node__PositionSuMm", []) for n in leaf_14], key=lambda p: p[2] if len(p) == 3 else 0)
        coords_ok = (
            len(outer_13) == 2
            and len(leaf_14) == 2
            and len(legacy_12) == 0
            and all(approx_eq(p[0], 535.5) and approx_eq(p[1], 3.0) for p in pos_13 + pos_14)
            and vec_approx_eq(pos_13[0], pos_14[0])
            and vec_approx_eq(pos_13[1], pos_14[1])
        )
        joints = a1.get("DetailAssembly__Record__Kinematics", {}).get("Kinematics__Joints", [])
        rot = next((j for j in joints if "ROT001" in j.get("Joint__Label", "") or j.get("Joint__Id") == "JNT-ROT-01"), None)
        rot_ok = False
        rot_detail = "No ROT001 joint found."
        if rot:
            piv = rot.get("Joint__PivotPointSuMm", [])
            axis = rot.get("Joint__AxisSuVector", [])
            tgt = rot.get("Joint__TargetNodeUid", "")
            rot_ok = (
                len(piv) == 3
                and approx_eq(piv[0], 535.5)
                and approx_eq(piv[1], 3.0)
                and vec_approx_eq(axis, [0.0, 0.0, -1.0], 0.001)
                and tgt == "GRP-02-SIDEHUNGCASEMENTLE"
            )
            rot_detail = f"pivot={piv}, axis={axis}, target={tgt}"
        results.append(
            GateResult(
                "V1",
                "V1.3_21_1001_hinge_split_and_rot001",
                coords_ok and rot_ok,
                f"30_1013_in_OuterFrame={len(outer_13)} {pos_13}, 30_1014_in_Leaf={len(leaf_14)} {pos_14}, legacy_30_1012={len(legacy_12)}, {rot_detail}",
            )
        )

    # Check 21_1002 hinge placement & ROT001 alignment
    p21_2 = find_asset_json(staging, "21_1002")
    if p21_2 is None:
        results.append(GateResult("V1", "V1.4_21_1002_hinge_split", False, "Missing 21_1002 assembly JSON."))
    else:
        a2 = load_json(p21_2)
        nodes = a2.get("DetailAssembly__Record__Nodes", [])
        outer_15 = [n for n in nodes if n.get("Node__ParentUid") == "GRP-01-OUTERFRAME" and n.get("Node__RefValeId") == "30_1015"]
        leaf_16 = [n for n in nodes if n.get("Node__ParentUid") == "GRP-02-TOPHUNGCASEMENTLEA" and n.get("Node__RefValeId") == "30_1016"]
        legacy_02 = [n for n in nodes if n.get("Node__RefValeId") == "30_1002"]
        pos_15 = sorted([n.get("Node__PositionSuMm", []) for n in outer_15], key=lambda p: p[0] if len(p) == 3 else 0)
        pos_16 = sorted([n.get("Node__PositionSuMm", []) for n in leaf_16], key=lambda p: p[0] if len(p) == 3 else 0)
        coords_ok = (
            len(outer_15) == 2
            and len(leaf_16) == 2
            and len(legacy_02) == 0
            and all(approx_eq(p[1], 3.0) and approx_eq(p[2], 1579.0) for p in pos_15 + pos_16)
            and vec_approx_eq(pos_15[0], pos_16[0])
            and vec_approx_eq(pos_15[1], pos_16[1])
        )
        joints = a2.get("DetailAssembly__Record__Kinematics", {}).get("Kinematics__Joints", [])
        rot = next((j for j in joints if "ROT001" in j.get("Joint__Label", "") or j.get("Joint__Id") == "JNT-ROT-01"), None)
        rot_ok = False
        rot_detail = "No ROT001 joint found."
        if rot:
            piv = rot.get("Joint__PivotPointSuMm", [])
            axis = rot.get("Joint__AxisSuVector", [])
            tgt = rot.get("Joint__TargetNodeUid", "")
            rot_ok = (
                len(piv) == 3
                and approx_eq(piv[1], 3.0)
                and approx_eq(piv[2], 1579.0)
                and vec_approx_eq(axis, [-1.0, 0.0, 0.0], 0.001)
                and tgt == "GRP-02-TOPHUNGCASEMENTLEA"
            )
            rot_detail = f"pivot={piv}, axis={axis}, target={tgt}"
        results.append(
            GateResult(
                "V1",
                "V1.4_21_1002_hinge_split_and_rot001",
                coords_ok and rot_ok,
                f"30_1015_in_OuterFrame={len(outer_15)} {pos_15}, 30_1016_in_Leaf={len(leaf_16)} {pos_16}, legacy_30_1002={len(legacy_02)}, {rot_detail}",
            )
        )

    return results


def edge_points(e: dict[str, Any]) -> tuple[list[float], list[float]]:
    return e["Edge__StartMm"], e["Edge__EndMm"]


def is_edge_displayed(e: dict[str, Any]) -> bool:
    return bool(e.get("Edge__IsDisplayed", True))


def check_gate_v2(staging: Path) -> list[GateResult]:
    results: list[GateResult] = []

    # 1. Rails: 20_1005, 20_1015, 20_1016 -> zero Edge__IsDisplayed: true at X_local == 0.0 or 861.0 (and actual min_x/max_x) on D = 9.0 or D = 65.0
    for vid in ["20_1005", "20_1015", "20_1016"]:
        p = find_asset_json(staging, vid)
        if p is None:
            results.append(GateResult("V2", f"V2.1_{vid}_rail_end_edges", False, f"Missing JSON for {vid}."))
            continue
        d = load_json(p)
        ob = d.get("DetailAsset__Record__OriginAndBounds", {})
        bmin = ob.get("Bounds__MinMm", [0.0, 0.0, 0.0])
        bmax = ob.get("Bounds__MaxMm", [0.0, 0.0, 0.0])
        edges = d.get("DetailAsset__Record__Geometry3d", {}).get("Geometry__Edges", [])
        x_targets = sorted({0.0, 861.0, round(float(bmin[0]), 3), round(float(bmax[0]), 3)})
        bad_edges = []
        for e in edges:
            if not is_edge_displayed(e):
                continue
            s, en = edge_points(e)
            on_d9 = approx_eq(s[1], 9.0) and approx_eq(en[1], 9.0)
            on_d65 = approx_eq(s[1], 65.0) and approx_eq(en[1], 65.0)
            if not (on_d9 or on_d65):
                continue
            for xt in x_targets:
                if approx_eq(s[0], xt) and approx_eq(en[0], xt):
                    bad_edges.append((xt, s, en))
                    break
        results.append(
            GateResult(
                "V2",
                f"V2.1_{vid}_rail_end_edges",
                len(bad_edges) == 0,
                f"bounds_x=[{bmin[0]}..{bmax[0]}], checked_X={x_targets} on D=9/65, bad_displayed_edges={len(bad_edges)}"
                + (f", sample={bad_edges[:3]}" if bad_edges else ""),
            )
        )

    # 2. Stiles: 20_1004, 20_1014 -> zero Edge__IsDisplayed: true at X_local == 52.0 in Z < 58.0 or Z > 981.07 on D = 9.0 or D = 65.0,
    #    while keeping Z_local = 58.0..981.07 displayed!
    for vid in ["20_1004", "20_1014"]:
        p = find_asset_json(staging, vid)
        if p is None:
            results.append(GateResult("V2", f"V2.2_{vid}_stile_x52_edges", False, f"Missing JSON for {vid}."))
            continue
        d = load_json(p)
        edges = d.get("DetailAsset__Record__Geometry3d", {}).get("Geometry__Edges", [])
        butt_bad = []
        sight_d9_span = 0.0
        sight_d65_span = 0.0
        for e in edges:
            if not is_edge_displayed(e):
                continue
            s, en = edge_points(e)
            if not (approx_eq(s[0], 52.0) and approx_eq(en[0], 52.0)):
                continue
            on_d9 = approx_eq(s[1], 9.0) and approx_eq(en[1], 9.0)
            on_d65 = approx_eq(s[1], 65.0) and approx_eq(en[1], 65.0)
            if not (on_d9 or on_d65):
                continue
            zlo, zhi = min(s[2], en[2]), max(s[2], en[2])
            if zlo < 58.0 - TOL_MM or zhi > 981.07 + TOL_MM:
                butt_bad.append((s, en))
            else:
                if on_d9:
                    sight_d9_span += (zhi - zlo)
                if on_d65:
                    sight_d65_span += (zhi - zlo)
        sight_ok = sight_d9_span > 900.0 and sight_d65_span > 900.0
        passed = len(butt_bad) == 0 and sight_ok
        results.append(
            GateResult(
                "V2",
                f"V2.2_{vid}_stile_x52_edges",
                passed,
                f"butt_zone_bad={len(butt_bad)}, sightline_span_D9={round(sight_d9_span, 2)}mm, sightline_span_D65={round(sight_d65_span, 2)}mm"
                + (f", sample_bad={butt_bad[:3]}" if butt_bad else ""),
            )
        )

    # 3. Vertical Glazebar 20_1017 -> zero Edge__IsDisplayed: true at Z_local == 0.0 or Z_local == 923.07 (and min_z/max_z)
    p17 = find_asset_json(staging, "20_1017")
    if p17 is None:
        results.append(GateResult("V2", "V2.3_20_1017_end_edges", False, "Missing JSON for 20_1017."))
    else:
        d17 = load_json(p17)
        ob = d17.get("DetailAsset__Record__OriginAndBounds", {})
        bmin = ob.get("Bounds__MinMm", [0.0, 0.0, 0.0])
        bmax = ob.get("Bounds__MaxMm", [0.0, 0.0, 0.0])
        edges = d17.get("DetailAsset__Record__Geometry3d", {}).get("Geometry__Edges", [])
        z_targets = sorted({0.0, 923.07, round(float(bmin[2]), 3), round(float(bmax[2]), 3)})
        bad_17 = []
        for e in edges:
            if not is_edge_displayed(e):
                continue
            s, en = edge_points(e)
            for zt in z_targets:
                if approx_eq(s[2], zt) and approx_eq(en[2], zt):
                    bad_17.append((zt, s, en))
                    break
        results.append(
            GateResult(
                "V2",
                "V2.3_20_1017_end_edges",
                len(bad_17) == 0,
                f"bounds_z=[{bmin[2]}..{bmax[2]}], checked_Z={z_targets}, bad_displayed_edges={len(bad_17)}"
                + (f", sample={bad_17[:3]}" if bad_17 else ""),
            )
        )

    # 4. Horizontal Glazebar 20_1010 -> 263.0 mm wide, zero Edge__IsDisplayed: true at X_local == 0.0 or X_local == 263.0 (and min_x/max_x)
    p10 = find_asset_json(staging, "20_1010")
    if p10 is None:
        results.append(GateResult("V2", "V2.4_20_1010_end_edges", False, "Missing JSON for 20_1010."))
    else:
        d10 = load_json(p10)
        ob = d10.get("DetailAsset__Record__OriginAndBounds", {})
        bmin = ob.get("Bounds__MinMm", [0.0, 0.0, 0.0])
        bmax = ob.get("Bounds__MaxMm", [0.0, 0.0, 0.0])
        width_x = float(bmax[0]) - float(bmin[0])
        edges = d10.get("DetailAsset__Record__Geometry3d", {}).get("Geometry__Edges", [])
        x_targets = sorted({0.0, 263.0, round(float(bmin[0]), 3), round(float(bmax[0]), 3)})
        bad_10 = []
        for e in edges:
            if not is_edge_displayed(e):
                continue
            s, en = edge_points(e)
            for xt in x_targets:
                if approx_eq(s[0], xt) and approx_eq(en[0], xt):
                    bad_10.append((xt, s, en))
                    break
        width_ok = approx_eq(width_x, 263.0)
        results.append(
            GateResult(
                "V2",
                "V2.4_20_1010_end_edges",
                width_ok and len(bad_10) == 0,
                f"bounds_x=[{bmin[0]}..{bmax[0]}] (width={round(width_x, 2)}mm, expected 263.0), checked_X={x_targets}, bad_displayed_edges={len(bad_10)}"
                + (f", sample={bad_10[:3]}" if bad_10 else ""),
            )
        )

    return results


def check_gate_v3(staging: Path) -> list[GateResult]:
    results: list[GateResult] = []

    # 1. Verify 20_1005, 20_1015, 20_1016 are unbroken 861.0 mm rails with ZERO hardcoded V-mitre notches at X = 263/552 (or 273/562)
    for vid in ["20_1005", "20_1015", "20_1016"]:
        p = find_asset_json(staging, vid)
        if p is None:
            results.append(GateResult("V3", f"V3.1_{vid}_unbroken_861_rail", False, f"Missing JSON for {vid}."))
            continue
        d = load_json(p)
        verts = get_verts_array(d)
        if len(verts) == 0:
            results.append(GateResult("V3", f"V3.1_{vid}_unbroken_861_rail", False, f"Empty geometry in {vid}."))
            continue
        min_x = float(verts[:, 0].min())
        max_x = float(verts[:, 0].max())
        span_x = max_x - min_x
        mid_notch_xs = sorted({round(float(v[0]), 2) for v in verts if 200.0 <= v[0] <= 650.0})
        passed = approx_eq(span_x, 861.0) and len(mid_notch_xs) == 0
        results.append(
            GateResult(
                "V3",
                f"V3.1_{vid}_unbroken_861_rail",
                passed,
                f"span_x={round(span_x, 2)}mm ([{round(min_x, 2)}..{round(max_x, 2)}]), interior_X_200_to_650={mid_notch_xs}",
            )
        )

    # 2. Verify 20_1018 (ExteriorOvoloFrame10x15) bounds [-10..273, 12..27, -10..913.07] (283.0 x 15.0 x 923.07 mm)
    p18 = find_asset_json(staging, "20_1018")
    if p18 is None:
        results.append(GateResult("V3", "V3.2_20_1018_bounds", False, "Missing JSON for 20_1018 (ExteriorOvoloFrame10x15)."))
    else:
        d18 = load_json(p18)
        verts18 = get_verts_array(d18)
        mesh18 = build_trimesh(d18)
        if len(verts18) == 0 or mesh18 is None:
            results.append(GateResult("V3", "V3.2_20_1018_bounds", False, "Empty geometry in 20_1018."))
        else:
            vmin = verts18.min(axis=0).tolist()
            vmax = verts18.max(axis=0).tolist()
            dims = [vmax[i] - vmin[i] for i in range(3)]
            ob = d18.get("DetailAsset__Record__OriginAndBounds", {})
            bmin = ob.get("Bounds__MinMm", [])
            bmax = ob.get("Bounds__MaxMm", [])
            bounds_ok = (
                vec_approx_eq(vmin, [-10.0, 12.0, -10.0])
                and vec_approx_eq(vmax, [273.0, 27.0, 913.07])
                and vec_approx_eq(dims, [283.0, 15.0, 923.07])
                and vec_approx_eq(bmin, [-10.0, 12.0, -10.0])
                and vec_approx_eq(bmax, [273.0, 27.0, 913.07])
            )
            results.append(
                GateResult(
                    "V3",
                    "V3.2_20_1018_bounds",
                    bounds_ok,
                    f"verts_min={[round(x, 2) for x in vmin]}, verts_max={[round(x, 2) for x in vmax]}, dims={[round(x, 2) for x in dims]}, tris={len(mesh18.faces)}",
                )
            )

    # 3. Verify 20_1018 placed x3 in 21_1001 & 21_1002 with exact sash envelope bounds and ZERO AABB overlap
    comp_ids = ["20_1004", "20_1014", "20_1005", "20_1015", "20_1016", "20_1017", "20_1018"]
    verts_cache: dict[str, np.ndarray] = {}
    for cid in comp_ids:
        cp = find_asset_json(staging, cid)
        if cp is not None:
            verts_cache[cid] = get_verts_array(load_json(cp))

    for asm_id in ["21_1001", "21_1002"]:
        ap = find_asset_json(staging, asm_id)
        if ap is None:
            results.append(GateResult("V3", f"V3.3_{asm_id}_modular_no_overlap", False, f"Missing JSON for {asm_id}."))
            continue
        asm = load_json(ap)
        nodes = asm.get("DetailAssembly__Record__Nodes", [])
        nodes_by_uid = {n["Node__Uid"]: n for n in nodes if "Node__Uid" in n}

        ovolo_nodes = [n for n in nodes if n.get("Node__RefValeId") == "20_1018"]
        other_ids = {"20_1004", "20_1014", "20_1005", "20_1015", "20_1016", "20_1017"}
        other_nodes = [n for n in nodes if n.get("Node__RefValeId") in other_ids]

        issues: list[str] = []
        if len(ovolo_nodes) != 3:
            issues.append(f"20_1018 count={len(ovolo_nodes)} (expected 3)")

        ovolo_aabbs: list[tuple[str, tuple[np.ndarray, np.ndarray]]] = []
        for n in ovolo_nodes:
            bb = node_world_aabb(n, nodes_by_uid, verts_cache)
            if bb is None:
                issues.append(f"Missing geometry for {n.get('Node__Uid')} (20_1018)")
            else:
                ovolo_aabbs.append((n["Node__Uid"], bb))

        # Check world envelopes of stiles, rails, glazebars
        gb_x_ranges: list[tuple[float, float]] = []
        for n in other_nodes:
            vid = n.get("Node__RefValeId", "")
            uid = n.get("Node__Uid", "")
            bb = node_world_aabb(n, nodes_by_uid, verts_cache)
            if bb is None:
                issues.append(f"Missing geometry for {uid} ({vid})")
                continue
            bmin, bmax = bb
            if vid in ("20_1004", "20_1014"):
                # Left stile <= 584.5 OR Right stile >= 1445.5
                if not (bmax[0] <= 584.5 + TOL_MM or bmin[0] >= 1445.5 - TOL_MM):
                    issues.append(f"{uid} ({vid}) world X=[{bmin[0]:.2f}..{bmax[0]:.2f}] breaches [<=584.5 or >=1445.5]")
            elif vid in ("20_1005", "20_1015"):
                if bmin[2] < 1500.0 - TOL_MM:
                    issues.append(f"{uid} ({vid}) world Z_min={bmin[2]:.2f} < 1500.0")
            elif vid == "20_1016":
                if bmax[2] > 576.93 + TOL_MM:
                    issues.append(f"{uid} ({vid}) world Z_max={bmax[2]:.2f} > 576.93")
            elif vid == "20_1017":
                gb_x_ranges.append((round(float(bmin[0]), 2), round(float(bmax[0]), 2)))

            for o_uid, o_bb in ovolo_aabbs:
                hit, ovs = aabbs_intersect(bb, o_bb)
                if hit:
                    issues.append(
                        f"AABB overlap {o_uid} (20_1018) vs {uid} ({vid}): overlap_mm={[round(x, 3) for x in ovs]}"
                    )

        expected_gbs = [(867.5, 873.5), (1156.5, 1162.5)]
        gb_sorted = sorted(gb_x_ranges)
        gb_ok = len(gb_sorted) == 2 and all(
            approx_eq(gb_sorted[i][0], expected_gbs[i][0]) and approx_eq(gb_sorted[i][1], expected_gbs[i][1])
            for i in range(2)
        )
        if not gb_ok:
            issues.append(f"20_1017 world X ranges={gb_sorted}, expected {expected_gbs}")

        results.append(
            GateResult(
                "V3",
                f"V3.3_{asm_id}_modular_no_overlap",
                len(issues) == 0,
                f"20_1018_count={len(ovolo_nodes)}, 20_1017_X={gb_sorted}, issues={issues if issues else 'NONE'}",
            )
        )

    return results


def format_markdown(results: list[GateResult], staging: Path) -> str:
    now = datetime.datetime.now().strftime("%d-%b-%Y %H:%M:%S")
    passed = sum(1 for r in results if r.passed)
    failed = len(results) - passed
    lines = [
        f"## QC Gate Run ({now})",
        f"- StagingLibrary: `{staging}`",
        f"- Summary: `{passed}/{len(results)} PASS`, `{failed} FAIL`",
        "",
        "| Gate | Check | Result | Detail |",
        "|---|---|---|---|",
    ]
    for r in results:
        safe_detail = r.detail.replace("|", "/")
        lines.append(f"| {r.gate} | {r.check_id} | **{r.status}** | {safe_detail} |")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="VG03 Rev2 Offline Quality Control Gate")
    parser.add_argument("--staging", type=Path, default=DEFAULT_STAGING, help="Path to StagingLibrary")
    parser.add_argument("--markdown", action="store_true", help="Print Markdown table output")
    args = parser.parse_args()

    results: list[GateResult] = []
    results.extend(check_gate_v1(args.staging))
    results.extend(check_gate_v2(args.staging))
    results.extend(check_gate_v3(args.staging))

    if args.markdown:
        print(format_markdown(results, args.staging))
    else:
        for r in results:
            print(f"[{r.status}] {r.gate} | {r.check_id}: {r.detail}")
        passed = sum(1 for r in results if r.passed)
        print(f"\nTOTAL: {passed}/{len(results)} PASS, {len(results) - passed} FAIL")

    return 0 if all(r.passed for r in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
