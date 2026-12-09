"""Select one named Desk Break action and retarget its world-space rig."""
import json
import math
import struct
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

from checkpoint import TO_APP, source_objects


class DeskMotion:
    def __init__(self,key,profile,source):
        self.profile=profile
        self.equipment=None
        raw=source.read_bytes()
        length=struct.unpack_from("<I",raw,12)[0]
        doc=json.loads(raw[20:20+length])
        name=profile["deskAction"]
        doc["animations"]=[action for action in doc["animations"] if action["name"]==name]
        if len(doc["animations"])!=1:
            raise ValueError(f"Expected one pinned Desk Break action: {name}")
        data=json.dumps(doc,separators=(",",":")).encode()
        data+=b" "*(-len(data)%4)
        tail=raw[20+length:]
        with tempfile.TemporaryDirectory(prefix="formfit-desk-") as work:
            clip=Path(work)/"desk-action.glb"
            header=struct.pack("<4sIII4s",b"glTF",2,20+len(data)+len(tail),len(data),b"JSON")
            clip.write_bytes(header+data+tail)
            self.sources=source_objects(clip)
        self.rig=next(obj for obj in self.sources if obj.type=="ARMATURE")
        animation=self.rig.animation_data
        self.action=animation.action or next(strip.action for track in animation.nla_tracks for strip in track.strips)

    def sample(self,time):
        start,end=self.action.frame_range
        real=start+(end-start)*(time if time<1 else 0)
        bpy.context.scene.frame_set(math.floor(real),subframe=real%1)

        def point(name):
            return TO_APP @ (self.rig.matrix_world @ self.rig.pose.bones[name].head)

        hip=point("hips")
        neck=point("neck")
        spine=point("spine")
        up=(neck-spine).normalized()
        p={"hip":hip,"chest":spine.lerp(neck,.72),"neck":neck,
           "head":neck+up*.115,"orientTorso":True,"sides":[]}
        for letter in ("R","L"):
            side={joint:point(bone+letter) for joint,bone in (
              ("shoulder","arm"),("elbow","elbow"),("wrist","hand"),
              ("hip","leg"),("knee","knee"),("ankle","foot"))}
            foot=self.rig.pose.bones["foot"+letter]
            spin=foot.matrix.to_quaternion() @ foot.bone.matrix_local.to_quaternion().inverted()
            side["toe"]=side["ankle"] + TO_APP.to_3x3() @ (spin @ Vector((0,-.141,-.025)))
            p["sides"].append(side)
        return p,{}

    def remove_reference(self):
        for obj in self.sources:
            bpy.data.objects.remove(obj,do_unlink=True)
