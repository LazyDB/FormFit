"""Retarget inspected Kimorel clips onto MPFB while retaining their contact props."""
import math

import bpy
from mathutils import Matrix, Vector

from checkpoint import Equipment, PALETTE, TO_APP, TO_BLENDER, cable, color, source_objects, translate


class ReferenceMotion:
    def __init__(self, key, profile, source, material):
        self.key = key
        self.profile = profile
        self.sources = source_objects(source)
        self.rig = next(obj for obj in self.sources if obj.type == "ARMATURE")
        data = self.rig.animation_data
        self.action = data.action or next(strip.action for track in data.nla_tracks for strip in track.strips)
        self.grips = {obj.name:obj for obj in self.sources if "_grip" in obj.name}
        self.replacements = {}
        self.anchors = [name for name in ("band_endpoint_0","band_endpoint_1") if name in self.rig.pose.bones]
        self.equipment = Equipment.__new__(Equipment)
        self.equipment.objects = {}
        self.equipment.samples = {}
        self.equipment.palette = {key:material("Checkpoint "+key,rgb) for key,rgb in PALETTE.items()}
        for obj in self.sources:
            if obj.type!="MESH" or any(mod.type=="ARMATURE" for mod in obj.modifiers):
                continue
            # Blender's glTF importer creates an unrendered bone-shape
            # Icosphere. Only the pinned library's named exercise props belong
            # in the viewport, even if other meshes exist in the import.
            accepted = ("equipment_", "dumbbell", "barbell", "band_strap", "band_handle",
                        "flat-bench", "box", "bench", "band-anchor", "wall", "low-frame")
            if not obj.name.startswith(accepted) and not obj.data.name.startswith(accepted) and "_hand_dumbbell" not in obj.name:
                continue
            mesh = obj.data.copy()
            gear = bpy.data.objects.new(obj.name+" · equipment",mesh)
            bpy.context.scene.collection.objects.link(gear)
            paint = color(obj)
            mesh.materials.clear()
            for mat in self.equipment.palette.values():
                mesh.materials.append(mat)
            for face in mesh.polygons:
                face.material_index=list(self.equipment.palette).index(paint)
            self.equipment.objects[gear.name] = gear
            self.replacements[gear.name] = obj
        if len(self.anchors)==2:
            self.equipment.add_cable("Elastic resistance", .012, "accent")

    def sample(self,time):
        start,end = self.action.frame_range
        if self.profile.get("hold"):
            part = min(1,time*4)
        else:
            part = time if time < 1 else 0
        frame = start+(end-start)*part
        bpy.context.scene.frame_set(math.floor(frame),subframe=frame%1)
        transform = translate(*self.profile.get("offset",(0,0,0)))
        if self.profile.get("turn"):
            transform = transform @ Matrix.Rotation(math.radians(self.profile["turn"]),4,"Y")

        def point(name):
            return transform @ TO_APP @ (self.rig.matrix_world @ self.rig.pose.bones[name].head)

        p = {"hip":point("pelvis"),"chest":point("chest"),"neck":point("neck"),"head":point("head"),"sides":[]}
        gear = {name:transform @ TO_APP @ obj.matrix_world @ TO_BLENDER for name,obj in self.replacements.items()}
        if len(self.anchors)==2:
            gear["Elastic resistance"]=cable(*(point(anchor) for anchor in self.anchors))
        for side in ("right","left"):
            landmarks = {joint:point(side+"_"+bone) for joint,bone in (
              ("shoulder","upper_arm"),("elbow","forearm"),("wrist","hand"),
              ("hip","thigh"),("knee","shin"),("ankle","foot"))}
            foot = self.rig.pose.bones[side+"_foot"]
            spin = foot.matrix.to_quaternion() @ foot.bone.matrix_local.to_quaternion().inverted()
            forward = transform.to_3x3() @ TO_APP.to_3x3() @ (spin @ Vector((0,-.153,-.041)))
            landmarks["toe"] = landmarks["ankle"]+forward
            grip = next((obj for name,obj in self.grips.items() if name.startswith(side)),None)
            if grip:
                landmarks["hand"]=transform @ TO_APP @ grip.matrix_world.translation
            p["sides"].append(landmarks)
        return p, gear

    def remove_reference(self):
        for obj in self.sources:
            bpy.data.objects.remove(obj,do_unlink=True)
