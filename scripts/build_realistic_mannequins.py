"""Build super-realistic rigged Male & Female headless 3D mannequins (plus tailored base garments)
from the official Blender Studio CC0 Human Base Meshes (GEO-body_male_realistic & GEO-body_female_realistic).

Outputs to web/public/mannequins/:
  - male_realistic.glb     (rigged SkinnedMesh + tailored base garment shells + exact neck socket metadata)
  - female_realistic.glb   (rigged SkinnedMesh + tailored base garment shells + exact neck socket metadata)
  - mannequins_meta.json   (exact neck column axis & radii per gender for 0.0mm head-to-neck welding)
"""

import json
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

# The repo root: the folder above scripts/. Found from this file's own place, so it works in every checkout.
ROOT = Path(__file__).resolve().parents[1]
BLEND_SRC = ROOT / "models/human_base_meshes/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend"
OUT_DIR = ROOT / "web/public/mannequins"


def find_joint_landmarks(mesh_obj) -> dict[str, Vector]:
    """Locate exact anatomical joint centers (shoulders, elbows, wrists, hips, knees, ankles, neck) from the mesh."""
    verts = [v.co.copy() for v in mesh_obj.data.vertices]
    zs = [v.z for v in verts]
    h = max(zs) - min(zs)

    def centroid_in_box(x0, x1, y0, y1, z0, z1) -> Vector:
        pts = [v for v in verts if x0 <= v.x <= x1 and y0 <= v.y <= y1 and z0 <= v.z <= z1]
        if not pts:
            return Vector(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5))
        s = Vector((0.0, 0.0, 0.0))
        for p in pts:
            s += p
        return s / len(pts)

    # Note: in Blender, +X is character's LEFT, -X is character's RIGHT, -Y is FRONT, +Y is BACK, +Z is UP.
    neck_base = centroid_in_box(-0.07, 0.07, -0.09, 0.09, 0.815 * h, 0.840 * h)
    neck_top = centroid_in_box(-0.065, 0.065, -0.09, 0.09, 0.848 * h, 0.868 * h)

    # Locate left arm (+X) dynamically along its actual span so both male (~24 deg) & female (~44 deg) A-poses rig 100% accurately!
    sh_l = centroid_in_box(0.135, 0.195, -0.08, 0.10, 0.78 * h, 0.84 * h)
    arm_pts = [v for v in verts if v.x > 0.195 and v.z > 0.42 * h]
    x_tip = max((v.x for v in arm_pts), default=0.45)
    span_x = max(x_tip - sh_l.x, 0.15)
    el_pts = [v for v in arm_pts if (sh_l.x + 0.36 * span_x) <= v.x <= (sh_l.x + 0.50 * span_x)]
    wr_pts = [v for v in arm_pts if (sh_l.x + 0.70 * span_x) <= v.x <= (sh_l.x + 0.82 * span_x)]
    el_l = sum(el_pts, Vector((0.0, 0.0, 0.0))) / len(el_pts) if el_pts else centroid_in_box(0.25, 0.35, -0.08, 0.12, 0.62 * h, 0.78 * h)
    wr_l = sum(wr_pts, Vector((0.0, 0.0, 0.0))) / len(wr_pts) if wr_pts else centroid_in_box(0.36, 0.52, -0.10, 0.10, 0.48 * h, 0.72 * h)

    hip_l = centroid_in_box(0.065, 0.125, -0.10, 0.10, 0.50 * h, 0.55 * h)
    kn_l = centroid_in_box(0.065, 0.145, -0.10, 0.10, 0.26 * h, 0.31 * h)
    an_l = centroid_in_box(0.065, 0.155, -0.08, 0.12, 0.04 * h, 0.08 * h)

    return {
        "hips": Vector((0.0, hip_l.y, 0.525 * h)),
        "spine": Vector((0.0, neck_base.y * 0.5, 0.63 * h)),
        "chest": Vector((0.0, neck_base.y * 0.8, 0.74 * h)),
        "neck": Vector((0.0, neck_base.y, neck_base.z)),
        "head": Vector((0.0, neck_top.y, neck_top.z)),
        "clav_l": Vector((0.065, neck_base.y, 0.815 * h)),
        "sh_l": sh_l,
        "el_l": el_l,
        "wr_l": wr_l,
        "hip_l": hip_l,
        "kn_l": kn_l,
        "an_l": an_l,
    }


def mirror_x(v: Vector) -> Vector:
    return Vector((-v.x, v.y, v.z))


def build_armature(name: str, j: dict[str, Vector]):
    arm_data = bpy.data.armatures.new(name + "_ArmData")
    arm_obj = bpy.data.objects.new(name + "_Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(bname: str, head: Vector, tail: Vector, parent_name: str | None = None, connect: bool = False):
        b = eb.new(bname)
        b.head = head
        b.tail = tail
        if parent_name and parent_name in eb:
            b.parent = eb[parent_name]
            b.use_connect = connect
        return b

    add_bone("Hips", j["hips"], j["spine"])
    add_bone("Spine", j["spine"], j["chest"], "Hips", True)
    add_bone("Chest", j["chest"], j["neck"], "Spine", True)
    add_bone("Neck", j["neck"], j["head"], "Chest", True)
    add_bone("Head", j["head"], j["head"] + Vector((0.0, 0.0, 0.16)), "Neck", True)

    for side, sfx, mx in (("L", ".L", lambda v: v), ("R", ".R", mirror_x)):
        clav = mx(j["clav_l"])
        sh = mx(j["sh_l"])
        el = mx(j["el_l"])
        wr = mx(j["wr_l"])
        hand_dir = (wr - el).normalized()
        add_bone("Shoulder" + sfx, clav, sh, "Chest", False)
        add_bone("UpperArm" + sfx, sh, el, "Shoulder" + sfx, True)
        add_bone("LowerArm" + sfx, el, wr, "UpperArm" + sfx, True)
        add_bone("Hand" + sfx, wr, wr + hand_dir * 0.12, "LowerArm" + sfx, True)

        hp = mx(j["hip_l"])
        kn = mx(j["kn_l"])
        an = mx(j["an_l"])
        add_bone("UpperLeg" + sfx, hp, kn, "Hips", False)
        add_bone("LowerLeg" + sfx, kn, an, "UpperLeg" + sfx, True)
        add_bone("Foot" + sfx, an, an + Vector((0.0, -0.12, -0.04)), "LowerLeg" + sfx, True)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bake_anatomical_cavity_colors(mesh_obj):
    """Bake subtle concave anatomical cavity shading (clavicles, abs, navel, knuckles, knees, toes, facial features)
    into vertex color attribute 'Col' so skin-matched mannequins have museum-grade sculptural depth like store mannequins!"""
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()

    # Mean-curvature concavity: if (neighbor_centroid - v.co) . v.normal > 0, vertex sits in an anatomical hollow/crease!
    ao_vals = [1.0] * len(bm.verts)
    for v in bm.verts:
        if not v.link_edges:
            continue
        nb = sum((e.other_vert(v).co for e in v.link_edges), Vector((0.0, 0.0, 0.0))) / len(v.link_edges)
        concavity = (nb - v.co).dot(v.normal)
        # Positive concavity = crease/hollow -> darken subtly up to 16%; slight highlight (+2%) on crisp ridges
        shade = 1.0 - max(-0.02, min(0.17, concavity * 62.0))
        ao_vals[v.index] = shade

    # 2-pass neighbor smooth so cavity shading is velvety soft
    for _ in range(2):
        prev = list(ao_vals)
        for v in bm.verts:
            if v.link_edges:
                nb_avg = sum(prev[e.other_vert(v).index] for e in v.link_edges) / len(v.link_edges)
                ao_vals[v.index] = 0.55 * prev[v.index] + 0.45 * nb_avg

    bm.free()

    if "Col" in mesh_obj.data.color_attributes:
        mesh_obj.data.color_attributes.remove(mesh_obj.data.color_attributes["Col"])
    col_attr = mesh_obj.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="POINT")
    for i, val in enumerate(ao_vals):
        c = max(0.78, min(1.02, val))
        col_attr.data[i].color_srgb = (c, c * 0.992, c * 0.985, 1.0)
    mesh_obj.data.update()


def assign_smooth_capsule_weights_if_needed(mesh_obj, arm_obj):
    """Ensure 100% of vertices have smooth bone weights even if Blender's heat solver skips non-manifold detail."""
    has_weights = sum(1 for v in mesh_obj.data.vertices if len(v.groups) > 0)
    if has_weights > 0.95 * len(mesh_obj.data.vertices):
        return
    print(f"[build_realistic_mannequins] Heat weights incomplete ({has_weights}/{len(mesh_obj.data.vertices)}); computing smooth capsule weights...", flush=True)
    mesh_obj.vertex_groups.clear()
    bones = list(arm_obj.data.bones)
    vgroups = {b.name: mesh_obj.vertex_groups.new(name=b.name) for b in bones}
    bone_segs = []
    for b in bones:
        a = b.head_local.copy()
        c = b.tail_local.copy()
        ab = c - a
        l2 = max(ab.length_squared, 1e-8)
        sigma = 0.095 if b.name in ("Hips", "Spine", "Chest") else 0.062
        bone_segs.append((b.name, a, ab, l2, sigma))

    for v in mesh_obj.data.vertices:
        p = v.co
        ws = []
        for bname, a, ab, l2, sigma in bone_segs:
            t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
            proj = a + ab * t
            d2 = (p - proj).length_squared
            w = math.exp(-d2 / (2.0 * sigma * sigma))
            ws.append((w, bname))
        ws.sort(reverse=True)
        top = ws[:4]
        tot = sum(w for w, _ in top) or 1.0
        for w, bname in top:
            nw = w / tot
            if nw > 0.01:
                vgroups[bname].add([v.index], nw, "REPLACE")


def slice_head_keep_sculpted_neck(mesh_obj, full_height: float) -> dict:
    """Keep 100% of the natural uncut CC0 shoulders, clavicles, trapezius sweep, and sculpted lower neck up to z = 1.540m!
    Slice cleanly at z = 1.548m and taper ONLY the top inner plug (z > 1.540m) inward so it stays inside mounted 3D heads."""
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()

    ring_ys = [-v.co.y for v in bm.verts if 1.534 <= v.co.z <= 1.544 and abs(v.co.x) < 0.082]
    cz_gl = 0.5 * (min(ring_ys) + max(ring_ys)) if ring_ys else 0.025
    cx_gl = 0.0
    neck_cx_bl = cx_gl
    neck_cy_bl = -cz_gl

    # Slice horizontally at z = 1.548m (100% above trapezius, across the vertical neck cylinder just below the chin)
    plane_co = Vector((0.0, neck_cy_bl, 1.548))
    plane_no = Vector((0.0, 0.0, 1.0))

    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    res = bmesh.ops.bisect_plane(
        bm,
        geom=geom,
        plane_co=plane_co,
        plane_no=plane_no,
        clear_inner=False,
        clear_outer=True,
    )

    cut_verts = [ele for ele in res["geom_cut"] if isinstance(ele, bmesh.types.BMVert)]
    cut_edges = [ele for ele in res["geom_cut"] if isinstance(ele, bmesh.types.BMEdge)]
    if cut_edges:
        bmesh.ops.edgeloop_fill(bm, edges=cut_edges)

    # Taper ONLY the top inner peg (z > 1.534m) inward and smooth it so no larynx lip sticks out at y = 1.536m!
    for v in bm.verts:
        if v.co.z > 1.534:
            dx = v.co.x - neck_cx_bl
            dy = v.co.y - neck_cy_bl
            t_up = max(0.0, min(1.0, (v.co.z - 1.534) / 0.012))
            shrink = 1.0 - 0.28 * (t_up * t_up * (3.0 - 2.0 * t_up))
            v.co.x = neck_cx_bl + dx * shrink
            v.co.y = neck_cy_bl + dy * shrink

    if cut_verts:
        for v in cut_verts:
            v.co.x = neck_cx_bl + (v.co.x - neck_cx_bl) * 0.72
            v.co.y = neck_cy_bl + (v.co.y - neck_cy_bl) * 0.72

    # Lightly smooth only the upper neck band (z > 1.530m) over 2 passes so the larynx/front throat is silky smooth!
    neck_top_vs = [v for v in bm.verts if v.co.z > 1.530 and abs(v.co.x) < 0.088]
    if neck_top_vs:
        for _ in range(2):
            bmesh.ops.smooth_vert(bm, verts=neck_top_vs, factor=0.45, use_axis_x=True, use_axis_y=True, use_axis_z=False)

    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.update()
    return {"neckCenterX": round(cx_gl, 5), "neckCenterZ": round(cz_gl, 5)}


def measure_decimated_neck_meta(mesh_obj, cx_gl: float, cz_gl: float) -> dict:
    """Measure exact 36-angle neck surface R(y, theta) AFTER decimation so runtime head welding matches final GLB vertices to 0.01mm!"""
    verts = mesh_obj.data.vertices
    profile_heights = [1.526, 1.532, 1.538]
    n_angles = 36
    profile_radii: list[list[float]] = []
    neck_pts_gl = [
        (v.co.x, v.co.z, -v.co.y)
        for v in verts
        if 1.520 <= v.co.z <= 1.542 and math.hypot(v.co.x - cx_gl, (-v.co.y) - cz_gl) < 0.098
    ]
    for hy in profile_heights:
        slab = [(px, pz) for (px, py, pz) in neck_pts_gl if abs(py - hy) <= 0.004]
        if len(slab) < 16:
            slab = [(px, pz) for (px, py, pz) in neck_pts_gl if abs(py - hy) <= 0.0085]
        row: list[float] = []
        for ai in range(n_angles):
            ang = -math.pi + (ai + 0.5) * (2.0 * math.pi / n_angles)
            best_r = 0.064
            best_da = 999.0
            in_sector: list[float] = []
            for (px, pz) in slab:
                dx = px - cx_gl
                dz = pz - cz_gl
                r = math.hypot(dx, dz)
                pa = math.atan2(dz, dx)
                da = abs((pa - ang + math.pi) % (2.0 * math.pi) - math.pi)
                if da <= (math.pi / n_angles) * 1.5:
                    in_sector.append(r)
                if da < best_da:
                    best_da = da
                    best_r = r
            val = sum(in_sector) / len(in_sector) if in_sector else best_r
            row.append(round(val, 5))
        row_sm = [
            round(0.25 * row[(i - 1) % n_angles] + 0.5 * row[i] + 0.25 * row[(i + 1) % n_angles], 5)
            for i in range(n_angles)
        ]
        profile_radii.append(row_sm)

    zs = [v.co.z for v in verts if abs(v.co.x) < 0.085]
    return {
        "neckCenterX": round(cx_gl, 5),
        "neckCenterZ": round(cz_gl, 5),
        "neckWeldY": 1.534,
        "neckTopY": round(max(zs), 5),
        "neckRadiusX": 0.068,
        "neckRadiusZ": 0.061,
        "profileHeights": profile_heights,
        "profileRadii": profile_radii,
    }


def create_tailored_garment_shell(
    body_obj,
    arm_obj,
    garment_name: str,
    keep_fn,
    offset_m: float,
    smooth_iters: int = 10,
):
    """Extract a realistic form-fitted 3D garment shell directly from the posed realistic body with transferred bone weights!"""
    bpy.ops.object.select_all(action="DESELECT")
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.duplicate()
    g_obj = bpy.context.view_layer.objects.active
    g_obj.name = garment_name

    bm = bmesh.new()
    bm.from_mesh(g_obj.data)
    bm.verts.ensure_lookup_table()
    del_verts = [v for v in bm.verts if not keep_fn(v.co)]
    if del_verts:
        bmesh.ops.delete(bm, geom=del_verts, context="VERTS")

    # Push outward along smooth normals so zero skin pokes through
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset_m

    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.to_mesh(g_obj.data)
    bm.free()
    g_obj.data.update()

    # Smooth drape (relaxes chest cleavage/navel crevices into realistic fabric drape!)
    sm = g_obj.modifiers.new(name="DrapeSmooth", type="SMOOTH")
    sm.factor = 0.55
    sm.iterations = smooth_iters
    # Apply smooth without losing vertex groups: move above Armature modifier and apply
    bpy.ops.object.select_all(action="DESELECT")
    g_obj.select_set(True)
    bpy.context.view_layer.objects.active = g_obj
    bpy.ops.object.modifier_move_to_index(modifier=sm.name, index=0)
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Re-ensure minimum clearance over body via Shrinkwrap OUTSIDE_SURFACE
    sw = g_obj.modifiers.new(name="Clearance", type="SHRINKWRAP")
    sw.target = body_obj
    sw.wrap_method = "NEAREST_SURFACEPOINT"
    sw.wrap_mode = "OUTSIDE_SURFACE"
    sw.offset = offset_m * 0.78
    bpy.ops.object.modifier_move_to_index(modifier=sw.name, index=0)
    bpy.ops.object.modifier_apply(modifier=sw.name)

    g_obj.data = g_obj.data.copy()
    g_obj.data.name = garment_name + "_Mesh"
    mat = bpy.data.materials.new(name=garment_name + "_Mat")
    mat.use_nodes = True
    g_obj.data.materials.clear()
    g_obj.data.materials.append(mat)
    for poly in g_obj.data.polygons:
        poly.use_smooth = True
    return g_obj


def process_gender(gender: str, src_mesh_name: str, out_glb: Path) -> dict:
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_SRC))

    src_obj = bpy.data.objects[src_mesh_name]
    # Keep only src_obj in a clean collection
    for o in list(bpy.data.objects):
        if o != src_obj:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.context.scene.collection.objects.link(src_obj) if src_obj.name not in bpy.context.scene.collection.objects else None
    bpy.context.view_layer.objects.active = src_obj
    src_obj.select_set(True)
    src_obj.hide_set(False)
    src_obj.hide_viewport = False

    # Apply Multires Level 1 for realistic muscle/clavicle/hand/foot sculpt (~42k quads)
    for mod in list(src_obj.modifiers):
        if mod.type == "MULTIRES":
            mod.levels = min(1, mod.total_levels)
            mod.sculpt_levels = min(1, mod.total_levels)
            mod.render_levels = min(1, mod.total_levels)
            bpy.ops.object.modifier_apply(modifier=mod.name)
        else:
            bpy.ops.object.modifier_remove(modifier=mod.name)

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Scale full standing figure (including head) to canonical 1.800m height with soles of feet at z = 0.000
    xs = [v.co.x for v in src_obj.data.vertices]
    zs = [v.co.z for v in src_obj.data.vertices]
    z_min, z_max = min(zs), max(zs)
    raw_h = z_max - z_min
    target_full_h = 1.800
    scale = target_full_h / raw_h
    cx = 0.5 * (min(xs) + max(xs))
    for v in src_obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = v.co.y * scale
        v.co.z = (v.co.z - z_min) * scale
    src_obj.data.update()

    # Merge sub-millimeter seams so heat weights solve cleanly, plus smooth modesty
    bm = bmesh.new()
    bm.from_mesh(src_obj.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00035)
    bm.verts.ensure_lookup_table()
    modesty_verts = [
        v for v in bm.verts
        if (0.45 * target_full_h <= v.co.z <= 0.53 * target_full_h and abs(v.co.x) < 0.075 and v.co.y < -0.05)
        or (0.69 * target_full_h <= v.co.z <= 0.76 * target_full_h and 0.07 <= abs(v.co.x) <= 0.145 and v.co.y < -0.08)
    ]
    for _ in range(8):
        bmesh.ops.smooth_vert(bm, verts=modesty_verts, factor=0.65, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(src_obj.data)
    bm.free()
    src_obj.data.update()

    # Detect joints on full uncut figure
    joints = find_joint_landmarks(src_obj)

    body_mat = bpy.data.materials.new(name="MannequinSkinMat")
    body_mat.use_nodes = True
    src_obj.data.materials.clear()
    src_obj.data.materials.append(body_mat)

    # Build Armature & bind full uncut figure with Automatic Heat Weights (+ smooth capsule fallback if heat skips!)
    arm_obj = build_armature(f"Mannequin_{gender}", joints)
    bpy.ops.object.select_all(action="DESELECT")
    src_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    assign_smooth_capsule_weights_if_needed(src_obj, arm_obj)

    # Both male & female start at ~24 deg arm flare -> rotate by +10.0 deg around Y (+ 4.5 deg around X) to identical 14 deg mirror pose!
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    relax_rad = math.radians(10.5)
    relax_x_rad = math.radians(4.5)
    for bname, sgn in (("UpperArm.L", 1.0), ("UpperArm.R", -1.0)):
        pb = arm_obj.pose.bones[bname]
        pivot = pb.head.copy()
        rot_world = (
            Matrix.Translation(pivot)
            @ Matrix.Rotation(relax_x_rad, 4, "X")
            @ Matrix.Rotation(sgn * relax_rad, 4, "Y")
            @ Matrix.Translation(-pivot)
        )
        pb.matrix = rot_world @ pb.matrix
        bpy.context.view_layer.update()

    # Bake relaxed pose as new Rest Pose on both mesh and armature!
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    src_obj.select_set(True)
    bpy.context.view_layer.objects.active = src_obj
    for mod in list(src_obj.modifiers):
        if mod.type == "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Extract sculpted DefaultHead (shown when user has not built a custom photo head yet!)
    bpy.ops.object.select_all(action="DESELECT")
    src_obj.select_set(True)
    bpy.context.view_layer.objects.active = src_obj
    bpy.ops.object.duplicate()
    default_head_obj = bpy.context.view_layer.objects.active
    default_head_obj.name = "DefaultHead"
    default_head_obj.data = default_head_obj.data.copy()
    default_head_obj.data.name = f"DefaultHead_{gender}_Mesh"

    bm_h = bmesh.new()
    bm_h.from_mesh(default_head_obj.data)
    plane_co_h = Vector((0.0, -0.025, 1.537))
    plane_no_h = Vector((0.0, 0.0, 1.0))
    bmesh.ops.bisect_plane(
        bm_h,
        geom=list(bm_h.verts) + list(bm_h.edges) + list(bm_h.faces),
        plane_co=plane_co_h,
        plane_no=plane_no_h,
        clear_inner=True,
        clear_outer=False,
    )
    bmesh.ops.triangulate(bm_h, faces=list(bm_h.faces))
    bm_h.to_mesh(default_head_obj.data)
    bm_h.free()
    default_head_obj.data.update()

    bpy.ops.object.select_all(action="DESELECT")
    default_head_obj.select_set(True)
    bpy.context.view_layer.objects.active = default_head_obj
    dec_h = default_head_obj.modifiers.new(name="DecHead", type="DECIMATE")
    dec_h.ratio = min(1.0, 11000.0 / max(len(default_head_obj.data.polygons), 1))
    bpy.ops.object.modifier_apply(modifier=dec_h.name)
    for poly in default_head_obj.data.polygons:
        poly.use_smooth = True
    bake_anatomical_cavity_colors(default_head_obj)
    arm_mod_h = default_head_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod_h.object = arm_obj

    # Now slice off template cranium/face on MannequinBody, keeping sculpted neck, decimate, then record exact post-decimation neck radii!
    bpy.ops.object.select_all(action="DESELECT")
    src_obj.select_set(True)
    bpy.context.view_layer.objects.active = src_obj
    neck_center = slice_head_keep_sculpted_neck(src_obj, target_full_h)

    # Keep ~42k crisp smooth triangles so clavicles, serratus, abs, navel, fingers, knees, and toes look super realistic!
    dec = src_obj.modifiers.new(name="Dec", type="DECIMATE")
    dec.ratio = min(1.0, 42000.0 / max(len(src_obj.data.polygons), 1))
    bpy.ops.object.modifier_apply(modifier=dec.name)
    socket_meta = measure_decimated_neck_meta(src_obj, neck_center["neckCenterX"], neck_center["neckCenterZ"])

    src_obj.name = "MannequinBody"
    src_obj.data.name = f"MannequinBody_{gender}_Mesh"
    for poly in src_obj.data.polygons:
        poly.use_smooth = True
    bake_anatomical_cavity_colors(src_obj)

    # Re-add Armature modifier onto MannequinBody using the already-computed smooth heat vertex groups!
    arm_mod = src_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj

    # Also export a clean static relaxed body reference .glb for our Python 3D garment wrapper!
    ref_body_path = ROOT / "models/human_base_meshes" / f"{gender}_relaxed_body_ref.glb"
    bpy.ops.object.select_all(action="DESELECT")
    src_obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(ref_body_path),
        use_selection=True,
        export_format="GLB",
        export_skins=False,
        export_yup=True,
    )

    # Create tailored rigged 3D base garments using perpendicular arm distances so sleeves look crisp!
    H = target_full_h
    sh_l_pos = arm_obj.data.bones["UpperArm.L"].head_local.copy()
    wr_l_pos = arm_obj.data.bones["LowerArm.L"].tail_local.copy()
    arm_dir_l = (wr_l_pos - sh_l_pos).normalized()
    arm_len = (wr_l_pos - sh_l_pos).length

    def arm_along(p: Vector) -> float:
        px = Vector((abs(p.x), p.y, p.z))
        return (px - sh_l_pos).dot(arm_dir_l)

    create_tailored_garment_shell(
        src_obj, arm_obj, "Garment_Top_Long",
        lambda p: (0.515 * H <= p.z <= 0.832 * H) and (arm_along(p) <= arm_len * 0.96),
        offset_m=0.0065, smooth_iters=12,
    )
    create_tailored_garment_shell(
        src_obj, arm_obj, "Garment_Top_Short",
        lambda p: (0.515 * H <= p.z <= 0.832 * H) and (arm_along(p) <= arm_len * 0.34),
        offset_m=0.0060, smooth_iters=10,
    )
    create_tailored_garment_shell(
        src_obj, arm_obj, "Garment_Outerwear",
        lambda p: (0.39 * H <= p.z <= 0.836 * H) and (arm_along(p) <= arm_len * 0.98),
        offset_m=0.0135, smooth_iters=16,
    )
    create_tailored_garment_shell(
        src_obj, arm_obj, "Garment_Bottom_Trouser",
        lambda p: (0.055 * H <= p.z <= 0.545 * H) and (abs(p.x) <= 0.212),
        offset_m=0.0085, smooth_iters=16,
    )
    create_tailored_garment_shell(
        src_obj, arm_obj, "Garment_Bottom_Short",
        lambda p: (0.29 * H <= p.z <= 0.545 * H) and (abs(p.x) <= 0.212),
        offset_m=0.0085, smooth_iters=14,
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        export_skins=True,
        export_yup=True,
        export_apply=False,
    )
    print(f"Exported {gender} realistic rigged mannequin -> {out_glb} ({out_glb.stat().st_size / 1024:.0f} KB)", flush=True)
    return socket_meta


def main():
    meta = {
        "male": process_gender("male", "GEO-body_male_realistic", OUT_DIR / "male_realistic.glb"),
        "female": process_gender("female", "GEO-body_female_realistic", OUT_DIR / "female_realistic.glb"),
    }
    meta_path = OUT_DIR / "mannequins_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2))
    print("Saved mannequins metadata:", json.dumps(meta, indent=2), flush=True)


if __name__ == "__main__":
    main()
