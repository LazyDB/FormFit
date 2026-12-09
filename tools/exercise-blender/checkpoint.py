"""Fit the approved CC0 motion and equipment sources to the shared MPFB rig."""
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ASSETS = Path(__file__).parent / "external"
TO_APP = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
TO_BLENDER = TO_APP.inverted()
TURN = Matrix.Rotation(math.pi, 4, "Y")
PALETTE = {
    "frame": (.26, .34, .39),
    "metal": (.63, .72, .76),
    "rubber": (.20, .26, .30),
    "pad": (.28, .35, .42),
    "accent": (.85, .43, .25),
}


def translate(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def source_objects(filename):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(ASSETS / filename))
    return sorted(set(bpy.context.scene.objects) - before, key=lambda obj: obj.name)


def faces_by_part(obj, classify, transform, crop=None):
    """Weld UV seams so that a material mesh can be split by connected components."""
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    mesh.transform(transform @ TO_APP @ obj.matrix_world)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=.00002)
    if crop is not None:
        cut = bmesh.ops.bisect_plane(mesh, geom=[*mesh.verts,*mesh.edges,*mesh.faces],
                                    dist=.00001, plane_co=(crop,0,0), plane_no=(1,0,0),
                                    clear_inner=True)
        border = [edge for edge in cut["geom_cut"] if isinstance(edge,bmesh.types.BMEdge) and edge.is_boundary]
        if border:
            bmesh.ops.holes_fill(mesh,edges=border,sides=12)
    bmesh.ops.triangulate(mesh, faces=list(mesh.faces))
    mesh.faces.index_update()
    remaining = set(mesh.verts)
    parts = []
    for seed in mesh.verts:
        if seed not in remaining:
            continue
        remaining.remove(seed)
        component = [seed]
        for vertex in component:
            for edge in vertex.link_edges:
                neighbor = edge.other_vert(vertex)
                if neighbor in remaining:
                    remaining.remove(neighbor)
                    component.append(neighbor)
        points = [vertex.co.copy() for vertex in component]
        low = Vector(tuple(min(p[i] for p in points) for i in range(3)))
        high = Vector(tuple(max(p[i] for p in points) for i in range(3)))
        group = classify(obj.name, low, high)
        if group is None:
            continue
        vertex_indices = {vertex: index for index, vertex in enumerate(component)}
        faces = {face for vertex in component for face in vertex.link_faces}
        faces = sorted(faces, key=lambda face: face.index)
        if group == "Reclined backrest":
            points = [Vector((p.x, p.y, -1.10 - p.z)) for p in points]
            triangles = [tuple(vertex_indices[v] for v in reversed(list(f.verts))) for f in faces]
        else:
            triangles = [tuple(vertex_indices[v] for v in f.verts) for f in faces]
        parts.append((group, points, triangles))
    mesh.free()
    return parts


def finish_mesh(name, parts, palette, ratio):
    points, triangles, materials = [], [], []
    for vertices, faces, material in parts:
        triangles.extend(tuple(len(points) + i for i in face) for face in faces)
        materials.extend([material] * len(faces))
        points.extend(vertices)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([TO_BLENDER @ p for p in points], [], triangles)
    mesh.update()
    for material in palette.values():
        mesh.materials.append(material)
    for polygon, material in zip(mesh.polygons, materials):
        polygon.material_index = list(palette).index(material)
        polygon.use_smooth = True
    mesh.validate(verbose=False)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if ratio < 1:
        bpy.context.view_layer.objects.active = obj
        modifier = obj.modifiers.new("Mobile mesh reduction", "DECIMATE")
        modifier.ratio = ratio
        modifier.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        obj.data.validate(verbose=False)
    return obj


def color(obj):
    item = obj.data.materials[0] if obj.data.materials else None
    name = item.name.lower() if item else obj.name.lower()
    if any(s in name for s in ("accent", "knob")):
        return "accent"
    if any(s in name for s in ("pad", "upholstery", "vinyl")):
        return "pad"
    if any(s in name for s in ("rubber", "grip", "dark", "nylon")):
        return "rubber"
    if any(s in name for s in ("metal", "steel", "chrome")):
        return "metal"
    return "frame"


def chest_part(name, low, high):
    if name.startswith("Cable"):
        return None
    if name.startswith(("Converging", "Handle grips", "Cam")):
        return "Press arms and cam"
    if name.startswith(("Weight stack", "Selector pin")) and high.y >= .358:
        return "Selected plates"
    return "Frame and unselected plates"


def pull_part(name, low, high):
    if name.startswith("weight-stack"):
        return "Selected plates" if high.y > .52 else "Frame"
    if low.y > 1.35 and high.y < 1.49:
        return "Lat bar and grips"
    if low.y > 1.49 and high.y < 1.945:
        return None
    return "Frame"


def leg_part(name, low, high):
    center = (low + high) / 2
    if (name.endswith("_5") or
            (name.endswith("_1") and low.y > .4) or
            (name.endswith("_0") and .7 < high.y < 1 and low.y > .5) or
            (name.endswith("_3") and high.y > .9) or
            (name.endswith("_4") and -.2 < center.z < .2)):
        return "Sled, footplate and plates"
    if ((name.endswith("_2") or name.endswith("_3")) and .57 < high.y < .85):
        return "Reclined backrest"
    return "Frame and pads"


class Equipment:
    def __init__(self, filename, classifier, transform, material, triangle_budget=2000,crop=None):
        self.objects = {}
        self.samples = {}
        self.palette = {key: material("Checkpoint " + key, rgb) for key, rgb in PALETTE.items()}
        objects = source_objects(filename)
        bpy.context.scene.frame_set(1)
        groups = {}
        for obj in objects:
            if obj.type != "MESH":
                continue
            for group, vertices, faces in faces_by_part(obj, classifier, transform, crop):
                groups.setdefault(group, []).append((vertices, faces, color(obj)))
        for obj in objects:
            bpy.data.objects.remove(obj, do_unlink=True)
        total = sum(len(faces) for parts in groups.values() for _, faces, _ in parts)
        ratio = min(1, triangle_budget / total)
        for name, parts in groups.items():
            self.objects[name] = finish_mesh(name, parts, self.palette, ratio)

    def add_cable(self, name, radius=.006, paint="metal"):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius, depth=1)
        obj = bpy.context.object
        obj.name = name
        for mat in self.palette.values():
            obj.data.materials.append(mat)
        for face in obj.data.polygons:
            face.material_index = list(self.palette).index(paint)
        self.objects[name] = obj

    def duplicate(self, src, name):
        obj = self.objects[src].copy()
        obj.name = name
        bpy.context.scene.collection.objects.link(obj)
        self.objects[name] = obj

    def keyframe(self, transforms, frame):
        for name, transform in transforms.items():
            obj = self.objects[name]
            obj.rotation_mode = "QUATERNION"
            obj.matrix_world = TO_BLENDER @ transform @ TO_APP
            for prop in ("location", "rotation_quaternion", "scale"):
                obj.keyframe_insert(prop, frame=frame)
            self.samples.setdefault(name, []).append([
                round(transform[i][j], 6) for i in range(3) for j in range(4)
            ])

    def mobile(self):
        meshes = []
        for name, obj in self.objects.items():
            mesh = obj.data
            mesh.calc_loop_triangles()
            meshes.append({
                "vertices": [[round(x * 1000) for x in TO_APP @ vertex.co] for vertex in mesh.vertices],
                "faces": [[*tri.vertices, tri.material_index]
                          for tri in mesh.loop_triangles],
                **({"transforms": self.samples[name]} if name in self.samples else {}),
            })
        return meshes

    def clear(self):
        for obj in self.objects.values():
            bpy.data.objects.remove(obj, do_unlink=True)


def cable(a, b):
    a, b = Vector(a), Vector(b)
    delta = b - a
    # Blender cylinders are +Z; their baked mesh is +Y in FormFit coordinates.
    orientation = Vector((0, 1, 0)).rotation_difference(delta.normalized()).to_matrix().to_4x4()
    return translate(*((a + b) / 2)) @ orientation @ Matrix.Diagonal((1, delta.length, 1, 1))


def joint(a, b, length_a, length_b, pole):
    a, b, pole = Vector(a), Vector(b), Vector(pole)
    axis = (b - a).normalized()
    dist = (b - a).length
    if not abs(length_a - length_b) < dist <= length_a + length_b + .0001:
        raise ValueError(f"Joint target outside reach: {tuple(a)} → {tuple(b)} ({dist:.3f} m)")
    along = (length_a**2 - length_b**2 + dist**2) / (2 * dist)
    perpendicular = (pole - axis * axis.dot(pole)).normalized()
    return a + axis * along + perpendicular * math.sqrt(max(0, length_a**2 - along**2))


def chest_pose(t):
    pivot = (0, 1.65, -.33)
    arms = translate(*pivot) @ Matrix.Rotation(-.30 * t, 4, "X") @ translate(*(-Vector(pivot)))
    shift = .21 * t
    pose = {"hip": (0, .565, .025), "chest": (0, 1.05, -.029), "neck": (0, 1.20, -.026), "head": (0, 1.32, -.010)}
    sides = []
    for sign in (-1, 1):
        shoulder = Vector((sign * .214, 1.114, -.010))
        grip = arms @ Vector((sign * .255, 1.05, .2))
        wrist = grip + Vector((0, -.029, -.049))
        sides.append({"shoulder": shoulder, "elbow": joint(shoulder, wrist, .31, .26, (sign, -.65, 0)),
                      "wrist": wrist, "hand": grip, "hip": (sign * .11, .553, .037),
                      "knee": (sign * .135, .46, .426), "ankle": (sign * .143, .078, .55),
                      "toe": (sign * .145, .038, .70)})
    pose["sides"] = sides
    moving = {"Press arms and cam": arms, "Selected plates": translate(y=shift),
              "Cam cable": cable(arms @ Vector((.285, 1.674, -.33)), (.344, 1.82, -.33)),
              "Overhead cable": cable((.344, 1.82, -.33), (.8, 1.82, -.33)),
              "Stack cable": cable((.8, 1.82, -.33), (.8, .682 + shift, -.33))}
    return pose, moving


def pull_pose(t):
    displacement = .20 - .45 * t
    pose = {"hip": (0, .635, -.358), "chest": (0, 1.052, -.40), "neck": (0, 1.202, -.424),
            "head": (0, 1.305, -.423)}
    sides = []
    for sign in (-1, 1):
        shoulder = Vector((sign * .218, 1.137, -.393))
        grip = Vector((sign * .444, 1.44 + displacement, -.020))
        wrist = grip + Vector((0, -.045, -.037))
        sides.append({"shoulder": shoulder, "elbow": joint(shoulder, wrist, .338, .287, (sign, -1, -.35)),
                      "wrist": wrist, "hand": grip, "hip": (sign * .11, .62, -.348),
                      "knee": (sign * .133, .59, .032), "ankle": (sign * .14, .078, .074),
                      "toe": (sign * .14, .027, .23)})
    pose["sides"] = sides
    moving = {"Lat bar and grips": translate(y=displacement), "Selected plates": translate(y=.30 * t),
              "Lat cable": cable((0, 1.995, -.02), (0, 1.472 + displacement, -.02)),
              "Stack cable": cable((0, 2.15, .86), (0, .886 + .30 * t, .86))}
    return pose, moving


def leg_pose(t):
    # The guide rail rises 1.053 m over a horizontal run of 1.184 m.
    travel = Vector((0, .234 * t, .263 * t))
    pose = {"hip": (0, .529, -.645), "chest": (0, .803, -.867), "neck": (0, .919, -.942),
            "head": (0, 1.022, -.992)}
    sides = []
    for sign in (-1, 1):
        shoulder = Vector((sign * .211, .854, -.899))
        hand = Vector((sign * .338, .659, -.728))
        wrist = hand + Vector((0, .053, .030))
        hip = Vector((sign * .12, .537, -.651))
        ankle = Vector((sign * .15, .762, -.235)) + travel
        sides.append({"shoulder": shoulder, "elbow": joint(shoulder, wrist, .309, .256, (sign, -1, 0)),
                      "wrist": wrist, "hand": hand, "hip": hip, "ankle": ankle,
                      "knee": joint(hip, ankle, .425, .414, (0, 1, -.23)),
                      "toe": ankle + Vector((0, .104, -.035))})
    pose["sides"] = sides
    return pose, {"Sled, footplate and plates": translate(*travel)}


class CheckpointScene:
    def __init__(self, key, material):
        self.key = key
        self.sources = []
        self.equipment = None
        if key in ("pushup", "curl"):
            self.sources = source_objects("kimorel-push-up.glb" if key == "pushup" else "kimorel-curl.glb")
            self.rig = next(obj for obj in self.sources if obj.type == "ARMATURE")
            self.action = next(strip.action for track in self.rig.animation_data.nla_tracks for strip in track.strips) \
                if not self.rig.animation_data.action else self.rig.animation_data.action
            if key == "curl":
                self.equipment = Equipment("kimorel-dumbbell.glb", lambda *_: "Left dumbbell", Matrix.Identity(4), material)
                self.equipment.duplicate("Left dumbbell", "Right dumbbell")
        elif key == "chestpress":
            self.equipment = Equipment("chestpress.glb", chest_part, Matrix.Identity(4), material)
            for name in ("Cam cable", "Overhead cable", "Stack cable"):
                self.equipment.add_cable(name)
        elif key == "pulldown":
            self.equipment = Equipment("pulldown.glb", pull_part, TURN, material)
            for name in ("Lat cable", "Stack cable"):
                self.equipment.add_cable(name)
        elif key == "legpress":
            self.equipment = Equipment("legpress.glb", leg_part, TURN, material)

    def retarget(self, time):
        # Sample the source rig in world space, then solve its landmarks against MPFB.
        # Lock the last sample to the first to avoid the source's tiny loop drift.
        start, end = self.action.frame_range
        raw_frame = start + (end - start) * (time if time < 1 else 0)
        bpy.context.scene.frame_set(math.floor(raw_frame), subframe=raw_frame % 1)

        def point(name):
            value = TO_APP @ (self.rig.matrix_world @ self.rig.pose.bones[name].head)
            if self.key == "curl":
                value.y -= .023
            return value

        pose = {name: point(name) for name in ("pelvis", "chest", "neck", "head")}
        pose["hip"] = pose.pop("pelvis")
        pose["sides"] = []
        lift = .178 * min(1, max(0, (pose["chest"].y - .215) / .199))
        if self.key == "pushup":
            for key, fraction in (("hip", .64), ("chest", .96), ("neck", 1), ("head", 1)):
                pose[key].y += lift * fraction
        gear = {}
        for side, sign in (("right", -1), ("left", 1)):
            s = {key: point(side + "_" + bone) for key, bone in (
                ("shoulder", "upper_arm"), ("elbow", "forearm"), ("wrist", "hand"),
                ("hip", "thigh"), ("knee", "shin"), ("ankle", "foot"))}
            if self.key == "pushup":
                # Fix the palms and shoe tips to the floor while preserving descent
                # timing and shoulder/pelvis motion from the selected source clip.
                for key, fraction in (("hip", .64), ("shoulder", 1), ("knee", .31)):
                    s[key].y += lift * fraction
                s["wrist"] = Vector((sign * .285, .043, .275))
                s["elbow"] = joint(s["shoulder"], s["wrist"], .315, .275, (sign * .70, -.25, -.8))
                s["hand"] = s["wrist"] + Vector((0, -.032, .075))
                s["toe"] = s["ankle"] + Vector((0, -.091, .075))
            else:
                grip = next(obj for obj in self.sources if obj.name == side + "_hand_grip")
                matrix = translate(y=-.023) @ TO_APP @ grip.matrix_world @ TO_BLENDER
                s["hand"] = matrix.translation.copy()
                s["toe"] = s["ankle"] + Vector((0, -.045, .155))
                gear[side.capitalize() + " dumbbell"] = matrix @ Matrix.Diagonal((1.10, .80, .80, 1))
            pose["sides"].append(s)
        return pose, gear

    def sample(self, time):
        if self.sources:
            return self.retarget(time)
        amount = (1 - math.cos(2 * math.pi * time)) / 2
        return {"chestpress": chest_pose, "pulldown": pull_pose, "legpress": leg_pose}[self.key](amount)

    def remove_reference(self):
        for obj in self.sources:
            bpy.data.objects.remove(obj, do_unlink=True)
