"""Build and animate an original FormFit costume over the licensed MPFB body."""
import base64
import json
import math
import struct
import sys
from pathlib import Path

import bpy
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from checkpoint import CheckpointScene
from production import ProductionScene
from landmark_scene import LandmarkScene
from mathutils import Matrix, Quaternion, Vector

input_path, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
source = Path(__file__).parent / "source"
inputs = json.loads(input_path.read_text())
output.mkdir(parents=True, exist_ok=True)
manifest_path = output / "index.json"
manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.use_file_compression = True
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def save_json(path, value):
    pending = path.with_suffix(path.suffix + ".tmp")
    pending.write_text(json.dumps(value, separators=(",", ":")) + "\n")
    pending.replace(path)


def from_scene(vector):
    return Vector((vector[0], -vector[2], vector[1]))


def material(name, color):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*color, 1)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = item.diffuse_color
    shader.inputs["Roughness"].default_value = .68
    return item


palette = [
    material("warm-neutral", (.65, .48, .39)),
    material("graphite training top", (.11, .19, .19)),
    material("carbon training tights", (.07, .10, .12)),
    material("neutral shoes", (.56, .61, .60)),
]


def make_body():
    vertices, faces = [], []
    group = None
    for line in (source / "base.obj").open():
        if line.startswith("v "):
            x, y, z = map(float, line.split()[1:])
            vertices.append((x * .1, -z * .1, y * .1))
        elif line.startswith("g "):
            group = line.strip().split()[1]
        elif line.startswith("f ") and group == "body":
            faces.append([int(value.split("/")[0]) - 1 for value in line.split()[1:]])
    kept = sorted(set(i for face in faces for i in face))
    remap = {old: new for new, old in enumerate(kept)}
    mesh = bpy.data.meshes.new("MPFB body, mobile topology")
    mesh.from_pydata([vertices[i] for i in kept], [], [[remap[i] for i in face] for face in faces])
    mesh.update()
    obj = bpy.data.objects.new("Shared FormFit athlete", mesh)
    scene.collection.objects.link(obj)
    for mat in palette:
        mesh.materials.append(mat)
    for face in mesh.polygons:
        center = face.center
        face.material_index = (3 if center.z < -.724 else 2 if center.z < .22 else
                               1 if center.z < .59 and abs(center.x) < .245 else 0)
        face.use_smooth = True
    weights = json.loads((source / "weights.game_engine.json").read_text())["weights"]
    for name, vertices_weights in weights.items():
        group = obj.vertex_groups.new(name=name)
        for old, weight in vertices_weights:
            if old in remap and weight > .003:
                group.add([remap[old]], weight, "REPLACE")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    decimate = obj.modifiers.new("Mobile triangle budget", "DECIMATE")
    decimate.ratio = .032
    decimate.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    for vertex in obj.data.vertices:
        dominant = sorted(((g.group,g.weight) for g in vertex.groups), key=lambda g: g[1], reverse=True)
        active = dominant[:4]
        for group in dominant[4:]:
            obj.vertex_groups[group[0]].remove([vertex.index])
        total = sum(group[1] for group in active)
        if not active:
            obj.vertex_groups["pelvis"].add([vertex.index], 1.0, "REPLACE")
        elif total:
            snapshot = [(group, weight / total) for group, weight in active]
            for group, weight in snapshot:
                obj.vertex_groups[group].add([vertex.index], weight, "REPLACE")
    return obj


def make_armature(body):
    spec = json.loads((source / "rig.game_engine.json").read_text())
    arm = bpy.data.armatures.new("MPFB Game Engine deform skeleton")
    obj = bpy.data.objects.new("FormFit skeleton", arm)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, value in spec.items():
        bone = arm.edit_bones.new(name)
        bone.head = value["head"]["default_position"]
        bone.tail = value["tail"]["default_position"]
        if bone.length < .004:
            bone.tail = bone.head + Vector((0, 0, .02))
        bone.roll = value["roll"]
    for name, value in spec.items():
        if value["parent"]:
            arm.edit_bones[name].parent = arm.edit_bones[value["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    modifier = body.modifiers.new("Weighted deformation", "ARMATURE")
    modifier.object = obj
    body.parent = obj
    return obj


body = make_body()
rig = make_armature(body)
mesh = body.data
mesh.calc_loop_triangles()
topology = {"faces": [[*tri.vertices,mesh.polygons[tri.polygon_index].material_index] for tri in mesh.loop_triangles],
            "vertices": len(mesh.vertices)}
previous_topology = output / "body.json"
if previous_topology.exists() and json.loads(previous_topology.read_text())!=topology:
    remaining=set(manifest)-set(inputs)
    if remaining:
        raise ValueError("Shared body changed. Rebuild the entire batch: " + ", ".join(sorted(remaining)))
save_json(previous_topology, topology)
rest = {bone.name: bone.matrix_local.copy() for bone in rig.data.bones}
chain = [(name, rig.data.bones[name].parent.name if rig.data.bones[name].parent else None) for name in rest]


def align(name, a, b):
    origin = rest[name]
    raw = origin.to_3x3().col[1].normalized()
    vector = b - a
    if vector.length < .004:
        vector = raw * .004
    rotation = raw.rotation_difference(vector.normalized())
    transform = rotation.to_matrix().to_4x4() @ origin
    transform.translation = a
    factor = min(1.32, max(.74, vector.length / rig.data.bones[name].length))
    return transform @ Matrix.Diagonal((1, factor, 1, 1))


def flat_hand(tag, wrist):
    name = f"hand_{tag}"
    origin = rest[name].translation
    index = rest[f"index_01_{tag}"].translation
    pinky = rest[f"pinky_01_{tag}"].translation
    across = (pinky - index).normalized()
    forward = (index + pinky) / 2 - origin
    forward = (forward - across * forward.dot(across)).normalized()
    normal = across.cross(forward)
    local = Matrix((across, forward, normal)).transposed()
    side = 1 if tag == "l" else -1
    world = Matrix(((side, 0, 0), (0, -1, 0), (0, 0, -side)))
    transform = (world @ local.transposed()).to_4x4() @ rest[name]
    transform.translation = wrist
    return transform


def pose(p, key, use_grip=False):
    hip, chest, neck, head = [from_scene(p[key]) for key in ("hip", "chest", "neck", "head")]
    up = (neck - hip).normalized()
    if p.get("orientTorso"):
        lateral = from_scene(p["sides"][1]["shoulder"]) - from_scene(p["sides"][0]["shoulder"])
        lateral = (lateral-up*up.dot(lateral)).normalized()
        rotate = Matrix((lateral, up.cross(lateral), up)).transposed().to_quaternion()
    else:
        rotate = Vector((0,0,1)).rotation_difference(up)
    center = rest["pelvis"].translation
    targets = {}
    for name in ("pelvis","spine_01","spine_02","spine_03","neck_01","head","clavicle_l","clavicle_r"):
        matrix = rotate.to_matrix().to_4x4() @ rest[name]
        matrix.translation = hip + rotate @ (rest[name].translation-center)
        targets[name]=matrix
    targets["head"].translation = head - up*.058
    for tag, side in zip(("r","l"), p["sides"]):
        points={key:from_scene(side[key]) for key in ("shoulder","elbow","wrist","hip","knee","ankle","toe")}
        if key=="wallpush":
            points["wrist"].y += .032
        for bone,start,end in (("upperarm","shoulder","elbow"),("lowerarm","elbow","wrist"),
                               ("thigh","hip","knee"),("calf","knee","ankle"),("foot","ankle","toe")):
            name=f"{bone}_{tag}"
            targets[name]=align(name,points[start],points[end])
        hand=points["wrist"]
        grip=side.get("hand")
        direction=(from_scene(grip)-hand) if grip else (hand-points["elbow"])
        if key=="wallpush":
            direction=Vector((0,-.06,1))
        if direction.length < .004:
            direction=hand-points["elbow"]
        hand_matrix = (flat_hand(tag, hand) if key == "pushup" else
                       align(f"hand_{tag}", hand, hand + direction.normalized() * .065))
        if side.get("pronated"):
            hand_matrix = hand_matrix @ Matrix.Rotation(math.pi, 4, "Y")
        targets[f"hand_{tag}"] = hand_matrix
    grips = {}
    if use_grip and key != "pushup":
        for tag in ("l", "r"):
            hand = rest[f"hand_{tag}"].translation
            index = rest[f"index_01_{tag}"].translation
            pinky = rest[f"pinky_01_{tag}"].translation
            across = pinky - index
            palm = across.cross((index + pinky) / 2 - hand).normalized()
            if palm.x * hand.x > 0:
                palm.negate()
            for digit in ("index", "middle", "ring", "pinky"):
                for segment, angle in enumerate((.73, .96, .59), 1):
                    name = f"{digit}_{segment:02d}_{tag}"
                    basis = rest[name].to_3x3()
                    axis = basis.col[1].cross(palm).normalized()
                    grips[name] = Matrix.Rotation(angle, 4, basis.inverted() @ axis)
    resolved={}
    def solve(name):
        if name in resolved:
            return resolved[name]
        parent=rig.data.bones[name].parent
        base = solve(parent.name) @ rest[parent.name].inverted() @ rest[name] if parent else rest[name]
        actual=targets.get(name,base @ grips[name] if name in grips else base)
        bone=rig.pose.bones[name]
        bone.matrix_basis=base.inverted() @ actual
        bone.rotation_mode="QUATERNION"
        resolved[name]=actual
        return actual
    for name, _ in chain:
        solve(name)


def mobile_frame():
    evaluated=body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    data=evaluated.to_mesh()
    try:
        frame = [round(v*1000) for vertex in data.vertices for v in (vertex.co.x,vertex.co.z,-vertex.co.y)]
    finally:
        evaluated.to_mesh_clear()
    if max(abs(v) for v in frame)>3600:
        raise ValueError("Retargeted body escaped exercise bounds")
    return frame


equipment_materials = {name:material(name,color) for name,color in {
    "equipment":(.19,.23,.25), "plate":(.08,.11,.13), "upholstery":(.09,.13,.14),
    "moving":(.74,.38,.16), "cable":(.31,.34,.34), "mat":(.10,.15,.15),
}.items()}


def make_equipment(parts):
    objects=[]
    for i, part in enumerate(parts):
        if "from" in part:
            bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=1,depth=2)
        else:
            bpy.ops.mesh.primitive_cube_add(size=2)
        obj=bpy.context.object
        obj.name=f"Equipment {i+1:02d}"
        obj.data.materials.append(equipment_materials[part.get("material","equipment")])
        if "from" not in part:
            bevel=obj.modifiers.new("Rounded edges","BEVEL")
            bevel.width=.05
            bevel.segments=2
        objects.append(obj)
    return objects


def position_equipment(objects, parts, frame):
    if len(objects)!=len(parts):
        raise ValueError("Equipment topology changed during animation")
    for obj, part in zip(objects,parts):
        obj.rotation_mode="QUATERNION"
        if "from" in part:
            a,b=from_scene(part["from"]),from_scene(part["to"])
            delta=b-a
            obj.location=(a+b)*.5
            obj.scale=(part["radius"],part["radius"],max(.001,delta.length/2))
            obj.rotation_quaternion=Vector((0,0,1)).rotation_difference(delta.normalized())
        else:
            obj.location=from_scene(part["center"])
            x,y,z=part["size"]
            obj.scale=(x/2,z/2,y/2)
            obj.rotation_quaternion=Quaternion((1,0,0),part.get("pitch",0))
        for channel in ("location","rotation_quaternion","scale"):
            obj.keyframe_insert(channel,frame=frame)


def muscle_regions(key, profile=None):
    # Approximate rest-space territories based on the strongest MPFB weights.
    # Colour helps locate the region and does not represent measured activation.
    primary, secondary = {
        "pushup": (("spine_03",), ("upperarm",)),
        "curl": (("upperarm",), ("lowerarm",)),
        "chestpress": (("spine_03",), ("upperarm",)),
        "pulldown": (("spine_02", "spine_03"), ("upperarm",)),
        "legpress": (("thigh",), ("pelvis", "calf")),
    }[key] if profile is None else (tuple(profile["primary"]), tuple(profile["secondary"]))
    result = []
    for triangle in mesh.loop_triangles:
        weights = {}
        for index in triangle.vertices:
            for group in mesh.vertices[index].groups:
                name = body.vertex_groups[group.group].name
                weights[name] = weights.get(name, 0) + group.weight
        dominant = max(weights, key=weights.get)
        front = mesh.polygons[triangle.polygon_index].center.y < 0
        side = not front if key == "pulldown" or (profile and profile.get("posterior")) else front
        result.append(1 if dominant.startswith(primary) and side else 2 if dominant.startswith(secondary) else 0)
    return result


def encode_deltas(values, stride):
    packed = bytearray()
    for index, value in enumerate(values):
        delta = value - (values[index-stride] if index >= stride else 0)
        unsigned = (delta << 1) ^ (delta >> 31)
        while unsigned >= 128:
            packed.append((unsigned & 127) | 128)
            unsigned >>= 7
        packed.append(unsigned)
    return base64.b64encode(packed).decode()


def glb(path):
    bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",export_animations=True,
                             export_animation_mode="SCENE",export_force_sampling=True,
                             export_materials="EXPORT",export_texcoords=False,export_normals=True)


glbs=output / "authoring"
glbs.mkdir(exist_ok=True)
for key, spec in inputs.items():
    destination=glbs / (key+".glb")
    if (manifest.get(key,{}).get("hash")==spec["hash"] and destination.is_file()
            and (output / (key+".json")).is_file()
            and (not spec.get("sourceOut") or (Path(spec["sourceOut"]) / (key + ".blend")).is_file())):
        print("Reused",key,flush=True)
        continue
    rig.animation_data_clear()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    scene.render.fps=24
    scene.frame_start=1
    scene.frame_end=1 + round(spec["duration"]*.024)
    profile = spec.get("production")
    checkpoint = (LandmarkScene(profile, spec["poses"], material) if profile and profile.get("legacy") else
                  ProductionScene(key, profile, material) if profile else
                  CheckpointScene(key, material) if spec.get("checkpoint") else None)
    if checkpoint:
        sample_count = 25
        samples = [checkpoint.sample(i / (sample_count - 1)) for i in range(sample_count)]
        checkpoint.remove_reference()
        equipment = []
    else:
        samples = [(value, {}) for value in spec["poses"]]
        sample_count = len(samples)
        equipment = make_equipment(spec["poses"][0].get("equipment",[]))
    frames=[]
    for i, (value, transforms) in enumerate(samples):
        frame=1+round(i*(scene.frame_end-1)/(sample_count-1))
        scene.frame_set(frame)
        if profile and profile.get("reference"):
            value["orientTorso"] = True
        pose(value,key,use_grip=bool(checkpoint) and (not profile or not profile.get("reference")
                                                    or any("hand" in side for side in value["sides"])))
        if checkpoint and checkpoint.equipment:
            checkpoint.equipment.keyframe(transforms, frame)
        elif not checkpoint:
            position_equipment(equipment,value.get("equipment",[]),frame)
        bpy.context.view_layer.update()
        frames.extend(mobile_frame())
        for bone in rig.pose.bones:
            for prop in ("location","rotation_quaternion","scale"):
                bone.keyframe_insert(prop, frame=frame, group=bone.name)
    if rig.animation_data and rig.animation_data.action:
        rig.animation_data.action.name=key
    scene.frame_set(1)
    if checkpoint:
        bpy.data.orphans_purge(do_recursive=True)
        source_out = Path(spec["sourceOut"])
        source_out.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(source_out / (key + ".blend")), copy=True)
    intermediate=destination.with_suffix(".tmp.glb")
    glb(intermediate)
    intermediate.replace(destination)
    if profile:
        payload = {"frameCount":sample_count,"data":encode_deltas(frames,topology["vertices"]*3),"codec":"vertex-deltas-v1"}
        if profile.get("deskAction"):
            payload["motionNotice"]=(Path(__file__).parent/"production-sources"/"DESK-BREAK-LICENSE.txt").read_text()
    else:
        payload = {"frameCount":sample_count,
                   "data":base64.b64encode(struct.pack("<"+"h"*len(frames),*frames)).decode()}
    if checkpoint:
        payload.update(checkpoint=not profile, bakedEquipment=True, duration=spec["duration"], regions=muscle_regions(key, profile),
                       equipment=checkpoint.equipment.mobile() if checkpoint.equipment else [])
        if checkpoint.equipment:
            checkpoint.equipment.clear()
    for obj in equipment:
        bpy.data.objects.remove(obj,do_unlink=True)
    save_json(output/(key+".json"), payload)
    manifest[key]={"hash":spec["hash"],"vertices":topology["vertices"],"triangles":len(topology["faces"]),
                   "frames":sample_count,"glbBytes":destination.stat().st_size,
                   "runtimeBytes":(output/(key+".json")).stat().st_size,"techniqueReview":"pending"}
    if checkpoint:
        manifest[key].update(durationMs=spec["duration"],
                             equipmentTriangles=sum(len(part["faces"]) for part in payload["equipment"]))
        if profile:
            manifest[key].update(batch=profile["batch"], bakedEquipment=True, camera=profile["camera"],
                                 elevation=profile.get("elevation", 14), timed=profile.get("hold", False),
                                 model=profile.get("model", key), source=profile.get("source"),
                                 motion=profile.get("motion","FormFit contact-driven animation"))
        else:
            manifest[key]["checkpoint"] = True
    save_json(manifest_path,manifest)
    print("Baked",key,len(topology["faces"]),flush=True)
