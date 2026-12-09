"""Bake existing exercise landmarks and their fitted support geometry."""
import bpy
from mathutils import Matrix, Vector

from pathlib import Path
from checkpoint import Equipment, PALETTE, TO_APP, TO_BLENDER, color, faces_by_part, finish_mesh, source_objects


def prop_transform(part):
    if "from" in part:
        a,b=Vector(part["from"]),Vector(part["to"])
        delta=b-a
        rotation=Vector((0,1,0)).rotation_difference(delta.normalized()).to_matrix().to_4x4()
        return Matrix.Translation((a+b)/2) @ rotation @ Matrix.Diagonal(
            (part["radius"],max(.001,delta.length/2),part["radius"],1))
    return (Matrix.Translation(part["center"]) @ Matrix.Rotation(part.get("yaw",0),4,"Y")
            @ Matrix.Rotation(part.get("pitch",0),4,"X") @ Matrix.Diagonal(
        tuple(size/2 for size in part["size"])+(1,)))


COLOR={"upholstery":"pad","moving":"accent","cable":"metal","plate":"rubber","mat":"rubber"}


class LandmarkScene:
    def __init__(self, profile, samples, material):
        self.poses = samples
        self.profile = profile
        self.equipment = Equipment.__new__(Equipment)
        self.equipment.objects = {}
        self.equipment.samples = {}
        self.equipment.palette = {key:material("Checkpoint " + key,rgb) for key,rgb in PALETTE.items()}
        self.parts = samples[0].get("equipment",[])
        self.names=[]
        assets={}
        for i,part in enumerate(self.parts):
            if part.get("asset"):
                asset=part["asset"]
                if asset not in assets:
                    group=[]
                    source=Path(__file__).parent/"production-sources"/asset
                    imported=source_objects(source)
                    for source_obj in imported:
                        if source_obj.type=="MESH":
                            for _,vertices,faces in faces_by_part(source_obj,lambda *_:asset,Matrix.Identity(4)):
                                group.append((vertices,faces,color(source_obj)))
                    for source_obj in imported:
                        bpy.data.objects.remove(source_obj,do_unlink=True)
                    points=[vertex for verts,_,_ in group for vertex in verts]
                    low=Vector(tuple(min(vertex[i] for vertex in points) for i in range(3)))
                    high=Vector(tuple(max(vertex[i] for vertex in points) for i in range(3)))
                    middle=(low+high)/2
                    normalized=[([Vector(tuple((point[i]-middle[i])*2/max(.001,(high[i]-low[i])) for i in range(3)))
                                  for point in vertices],faces,paint) for vertices,faces,paint in group]
                    assets[asset]=finish_mesh(asset,normalized,self.equipment.palette,min(1,900/sum(len(f) for _,f,_ in group)))
                    obj=assets[asset]
                else:
                    obj=assets[asset].copy()
                    obj.data=obj.data.copy()
                    bpy.context.scene.collection.objects.link(obj)
                obj.name=f"Licensed equipment {i+1:02d}"
                self.equipment.objects[obj.name]=obj
                self.names.append(obj.name)
                if all(pose.get("equipment",[])[i]==part for pose in samples):
                    obj.data.transform(TO_BLENDER @ prop_transform(part) @ TO_APP)
                continue
            if "from" in part:
                bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=1,depth=2)
            else:
                bpy.ops.mesh.primitive_cube_add(size=2)
            obj=bpy.context.object
            obj.name=f"Fitted support {i+1:02d}"
            org=COLOR.get(part.get("material"),"frame")
            for mat in self.equipment.palette.values():
                obj.data.materials.append(mat)
            for face in obj.data.polygons:
                face.material_index=list(self.equipment.palette).index(org)
            if "from" not in part:
                bevel=obj.modifiers.new("Rounded corners","BEVEL")
                bevel.width=.04
                bevel.segments=2 if org=="pad" else 1
                bpy.ops.object.modifier_apply(modifier=bevel.name)
            self.equipment.objects[obj.name]=obj
            self.names.append(obj.name)
            if all(pose.get("equipment",[])[i]==part for pose in samples):
                obj.data.transform(TO_BLENDER @ prop_transform(part) @ TO_APP)

    def sample(self,time):
        pose=self.poses[round(time*(len(self.poses)-1))]
        parts=pose.get("equipment",[])
        if len(parts)!=len(self.parts):
            raise ValueError("Support geometry changed part count during a clip")
        transforms={
          name:prop_transform(part) for i,(name,part) in enumerate(zip(self.names,parts))
          if any(frame.get("equipment",[])[i]!=self.parts[i] for frame in self.poses)
        }
        return pose,transforms

    def remove_reference(self):
        pass
