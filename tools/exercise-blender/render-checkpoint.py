"""Render the authored Blender scenes with two orthographic views each."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

tool = Path(__file__).parent
paths = json.loads(Path(sys.argv[-1]).read_text())
output = tool / "checkpoint-reports" / "blender-previews"
output.mkdir(parents=True, exist_ok=True)


def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


for exercise, options in paths.items():
    bpy.ops.wm.open_mainfile(filepath=str(tool / "checkpoint-scenes" / (exercise + ".blend")))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 420
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (.22, .27, .34, 1)
    background.inputs["Strength"].default_value = .36
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.015))
    floor = bpy.context.object
    material = bpy.data.materials.new("Slate studio")
    material.diffuse_color = (.10, .14, .17, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Roughness"].default_value = .9
    floor.data.materials.append(material)
    x, y, z = options["target"]
    target = Vector((x, -z, y))
    for name, location, power, size in (
        ("Key", (-2.8, -3, 4.6), 850, 4),
        ("Fill", (2.7, -.8, 3.1), 460, 3),
        ("Rim", (0, 3.3, 4), 550, 3),
    ):
        light = bpy.data.lights.new(name, "AREA")
        light.energy, light.shape, light.size = power, "DISK", size
        obj = bpy.data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = location
        aim(obj, target)
    camera = bpy.data.cameras.new("Review camera")
    camera.type, camera.ortho_scale = "ORTHO", 2.12 / options["framing"]
    scene.camera = bpy.data.objects.new("Review camera", camera)
    scene.collection.objects.link(scene.camera)
    for label, yaw, progress in (("setup", options["camera"], 0), ("peak", options["second"], .5)):
        angle, tilt = math.radians(yaw), math.radians(options["elevation"])
        scene.camera.location = target + 5 * Vector((
            math.sin(angle) * math.cos(tilt), -math.cos(angle) * math.cos(tilt), math.sin(tilt)))
        aim(scene.camera, target)
        scene.frame_set(round(scene.frame_start + (scene.frame_end - scene.frame_start) * progress))
        scene.render.filepath = str(output / f"{exercise}-{label}.png")
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {exercise} {label}", flush=True)
