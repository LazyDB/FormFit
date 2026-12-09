"""Exercise-specific load, stance and accessory changes on retargeted clips."""
from pathlib import Path

from mathutils import Matrix, Vector

from checkpoint import TO_APP, TO_BLENDER, cable, joint, source_objects, translate
from reference_motion import ReferenceMotion

import bpy


class LoadedReference(ReferenceMotion):
    def __init__(self,key,profile,source,material):
        super().__init__(key,profile,source,material)
        self.variant = profile["variant"]
        if self.variant in ("hand-weights","contralateral","goblet","wide-sumo","heel-wedge"):
            self.add_model("Dumbbell A", Path(__file__).parent/"external"/"kimorel-dumbbell.glb")
            if self.variant=="hand-weights":
                self.equipment.duplicate("Dumbbell A","Dumbbell B")
        if self.variant=="bar-hinge":
            self.exclude_props(("dumbbell",))
            self.add_model("Olympic bar", source.parent/"olympic-bar.glb")
        if self.variant in ("bridge-band","clam-band","squat-band","hinge-band","press-band"):
            self.exclude_props(("dumbbell","barbell","bar_grip"))
            for i in range(4):
                self.equipment.add_cable(f"Resistance segment {i}",.013)
        if self.variant=="box-squat":
            self.add_model("Squat box",source.parent/"plyo-box.glb")
        if self.variant=="heel-wedge":
            for sign in (-1,1):
                name="Heel wedge "+str(sign)
                bpy.ops.mesh.primitive_cube_add(size=2)
                obj=bpy.context.object
                obj.name=name
                obj.data.materials.append(self.equipment.palette["rubber"])
                # Move rubber to material index 2 in the consistent exported palette.
                obj.data.materials.clear()
                for mat in self.equipment.palette.values():
                    obj.data.materials.append(mat)
                for face in obj.data.polygons:
                    face.material_index=2
                self.equipment.objects[name]=obj

    def exclude_props(self,terms):
        for key in tuple(self.replacements):
            if any(term in key.lower() for term in terms):
                bpy.data.objects.remove(self.equipment.objects.pop(key),do_unlink=True)
                self.replacements.pop(key)

    def add_model(self,name,filename):
        imported=source_objects(filename)
        groups=[]
        from checkpoint import color, faces_by_part, finish_mesh
        for obj in imported:
            if obj.type=="MESH":
                for _,points,faces in faces_by_part(obj,lambda *_:name,Matrix.Identity(4)):
                    groups.append((points,faces,color(obj)))
        for obj in imported:
            bpy.data.objects.remove(obj,do_unlink=True)
        self.equipment.objects[name]=finish_mesh(name,groups,self.equipment.palette,min(1,950/sum(len(faces) for _,faces,_ in groups)))

    @staticmethod
    def wrist(side, grip, pole, approach=(0,0,-.045)):
        hand=Vector(grip)
        wrist=hand+Vector(approach)
        shoulder=side["shoulder"]
        delta=wrist-shoulder
        if delta.length>.570:
            wrist=shoulder+delta.normalized()*.570
            hand=wrist-Vector(approach)
        side.update(wrist=wrist,hand=hand,elbow=joint(shoulder,wrist,.307,.266,pole))
        return hand

    def sample(self,time):
        p,gear=super().sample(time)
        variant=self.variant
        s=p["sides"]
        if variant in ("hand-weights","contralateral"):
            if variant=="hand-weights":
                active=(0,1)
            else:
                active=(1 if s[0]["ankle"].y <= s[1]["ankle"].y else 0,)
            for index in active:
                side=s[index]
                sign=-1 if index==0 else 1
                shoulder=side["shoulder"]
                grip=Vector((shoulder.x+sign*.062,shoulder.y-.592,shoulder.z+.050))
                hand=self.wrist(side,grip,(sign,0,-1),approach=(0,.045,0))
                name=("Dumbbell A" if index==0 else "Dumbbell B") if len(active)==2 else "Dumbbell A"
                gear[name]=translate(*hand) @ Matrix.Rotation(sign * .12,4,"Y")
        elif variant in ("goblet","wide-sumo","heel-wedge"):
            low=variant=="wide-sumo"
            center=p["hip"]+Vector((0,-.28,.242)) if low else p["chest"]+Vector((0,-.026,.173))
            for i,side in enumerate(s):
                sign=-1 if i==0 else 1
                if low:
                    side["ankle"].x=sign*.264
                    side["toe"].x=sign*.312
                    side["knee"]=joint(side["hip"],side["ankle"],.436,.42,(sign*.45,.1,1))
                if variant=="heel-wedge":
                    side["ankle"].y+=.048
                    side["knee"]=joint(side["hip"],side["ankle"],.43,.425,(sign*.25,0,1))
                    base=side["ankle"]
                    gear["Heel wedge "+str(sign)] = translate(base.x,.021,base.z+.025) @ Matrix.Rotation(-.15,4,"X") @ Matrix.Diagonal((.09,.020,.13,1))
                self.wrist(side,center+Vector((sign*.057,0,0)),(sign*.40,-1,0))
            gear["Dumbbell A"]=translate(*center) @ Matrix.Rotation(1.5708,4,"Z")
        elif variant=="bar-hinge":
            center=(s[0]["wrist"]+s[1]["wrist"])/2+Vector((0,-.034,.019))
            for i,side in enumerate(s):
                sign=-1 if i==0 else 1
                self.wrist(side,center+Vector((sign*.227,0,0)),(sign,-.15,-1),approach=(0,.043,-.02))
            gear["Olympic bar"]=translate(*center)
        elif variant=="close-bench":
            center=(s[0]["hand"]+s[1]["hand"])/2
            for i,side in enumerate(s):
                sign=-1 if i==0 else 1
                self.wrist(side,center+Vector((sign*.205,0,0)),(sign*.47,-1,.8))
        elif variant=="box-squat":
            # Asset is a full-width stable box; lower its top to the source’s
            # hip-touch height and leave room for the heels.
            gear["Squat box"]=translate(z=-.48) @ Matrix.Diagonal((.73,.72,.70,1))
        elif variant in ("bridge-band","clam-band"):
            level=.75
            a=s[0]["hip"].lerp(s[0]["knee"],level)
            b=s[1]["hip"].lerp(s[1]["knee"],level)
            along=(b-a).normalized()
            cross=along.cross((s[0]["knee"]-s[0]["hip"]).normalized()).normalized()*.085
            band=(a-along*.077+cross,b+along*.077+cross,b+along*.077-cross,a-along*.077-cross)
            for i in range(4):
                gear[f"Resistance segment {i}"]=cable(band[i],band[(i+1)%4])
        elif variant in ("squat-band","hinge-band","press-band"):
            for i,side in enumerate(s):
                sign=-1 if i==0 else 1
                ankle=side["ankle"]
                support=Vector((ankle.x,.027,ankle.z+.065))
                if variant=="squat-band":
                    at=side["shoulder"]+Vector((sign*.07,.032,.05))
                    self.wrist(side,at,(sign*.86,-1,.23))
                elif variant=="hinge-band":
                    at=p["neck"]+Vector((sign*.15,-.07,-.07))
                    self.wrist(side,p["neck"]+Vector((sign*.25,-.042,.032)),(sign*.78,-1,0))
                else:
                    at=side.get("hand",side["wrist"])
                gear[f"Resistance segment {i*2}"]=cable(support+Vector((sign*.054,0,0)),at)
                gear[f"Resistance segment {i*2+1}"]=cable(support+Vector((-sign*.052,0,0)),at)
        return p,gear
