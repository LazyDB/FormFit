"""Cable exercise landmarks, attachment paths and moving resistance."""
import math

import bpy
from mathutils import Matrix, Vector

from checkpoint import Equipment, TO_APP, TO_BLENDER, cable, joint, translate

# Grips are positive-side world points. Symmetric grips are reflected.
# Each line also gives pulley height, position (+Z faces the athlete), and stance.
PATHS = {
    "triceps": (1.98,.67,"parallel",(.19,1.297,.28),(.19,.91,.26),"pushdown","bar"),
    "cable-single-row": (.94,.85,"split",(.244,1.00,.485),(.244,1.00,.008),"row","handle"),
    "cable-high-to-low-fly": (1.87,-.54,"split",(.607,1.407,.06),(.095,.894,.49),"fly","two"),
    "cable-low-to-high-fly": (.28,-.54,"split",(.53,.88,.025),(.095,1.44,.45),"fly","two"),
    "cable-standing-press": (1.17,-.58,"split",(.34,1.14,.072),(.192,1.17,.534),"press","two"),
    "cable-face-pull": (1.45,.86,"parallel",(.14,1.38,.54),(.299,1.475,.112),"row","rope"),
    "cable-lateral-raise": (.27,.37,"parallel",(-.08,.94,.14),(.735,1.36,.06),"raise","handle"),
    "cable-straight-pulldown": (1.98,.80,"hinge",(.19,1.54,.62),(.19,.87,.28),"straight","bar"),
    "cable-kneeling-pulldown": (2.0,.73,"half-kneel",(.208,1.45,.275),(.29,.99,.129),"row","handle"),
    "cable-curl": (.27,.76,"parallel",(.19,.85,.19),(.19,1.32,.27),"curl","bar"),
    "cable-rope-hammer": (.25,.76,"parallel",(.19,.855,.20),(.225,1.32,.26),"curl","rope"),
    "cable-overhead-triceps": (.83,-.79,"split",(.185,1.52,-.139),(.185,1.78,.414),"extension","rope"),
    "cable-pull-through": (.27,-.76,"hinge-rise",(.13,.563,.10),(.13,.936,.26),"straight","low-rope"),
    "cable-kickback": (.24,.72,"kickback",(.135,.159,.035),(.135,.421,-.55),"cuff","ankle"),
    "cable-hip-abduction": (.27,-.01,"abduction",(.132,.153,.025),(.577,.254,.035),"cuff","ankle"),
    "cable-pallof": (1.14,-.01,"parallel",(0,1.147,.193),(0,1.147,.51),"press","shared"),
    "cable-wood-chop": (1.94,.10,"turn",(-.385,1.57,.325),(.324,.83,.282),"chop","shared"),
    "cable-crunch": (1.9,.76,"crunch",(.181,1.235,.18),(.17,.877,.468),"crunch","rope"),
    "cable-front-raise": (.25,-.57,"parallel",(.211,.853,.14),(.211,1.392,.535),"raise","handle"),
}


def ball_target(shoulder, requested, maximum):
    delta = requested - shoulder
    return shoulder + delta.normalized()*min(maximum,delta.length)


def stand(stance, t):
    if stance in ("half-kneel","crunch"):
        hip = Vector((0,.522,-.11))
    elif stance == "hinge-rise":
        hip = Vector((0,.83+.075*t,-.237+.14*t))
    else:
        hip = Vector((-.052 if stance=="abduction" else 0,.875 if stance=="split" else .877,-.045))
    lean = {"hinge":.34,"hinge-rise":.80*(1-t), "kickback":.36,"crunch":.9*t}.get(stance,.045)
    chest = hip + Vector((0,.45*math.cos(lean),.45*math.sin(lean)))
    neck = chest + Vector((0,.148*math.cos(lean),.148*math.sin(lean)))
    helpers = {"hip":hip,"chest":chest,"neck":neck,"head":neck+Vector((0,.10,.044*lean)),"sides":[]}
    return helpers


def ankle_pose(stance, hip, sign, t):
    if stance=="crunch" or (stance=="half-kneel" and sign < 0):
        knee = Vector((sign*.123,.072,.092))
        ankle = Vector((sign*.123,.065,-.345))
        toe = ankle + Vector((0,-.036,-.134))
        return knee,ankle,toe
    if stance=="half-kneel":
        knee = Vector((sign*.145,.504,.31))
        ankle = Vector((sign*.146,.081,.318))
    else:
        z = sign*.218 if stance=="split" else .055
        ankle = Vector((sign*.137,.081,z))
        if stance=="kickback" and sign>0:
            ankle = Vector((.135,.092+.24*t,.035-.585*t))
        if stance=="abduction" and sign>0:
            ankle = Vector((.132+.445*t,.083+.176*t,.025+.01*t))
        knee = joint(hip,ankle,.427,.426,(0,.05,1))
    toe = ankle + Vector((0,-.036,.154))
    return knee,ankle,toe


def tower_part(name, low, high):
    center = (low+high)/2
    sign = "R" if center.x < 0 else "L"
    # Preserve the frame and rails, use one of the original sliders on
    # each tower, and position it at the prescribed pulley height.
    if name.endswith("_2") or high.y > 2.10 or high.y < .20:
        return "Station frame"
    if abs(center.x) > 1.55 and 1.48 < low.y < 1.73 and high.y < 1.8:
        return sign+" carriage"
    return None


class CableScene:
    def __init__(self,key,profile,source,material):
        self.path = PATHS[key]
        y,z,stance,start,end,pattern,attachment = self.path
        self.double = attachment == "two"
        self.station_x = -.95 if key in ("cable-pallof","cable-wood-chop","cable-hip-abduction","cable-lateral-raise") else 0
        self.source_x = 1.21
        self.station_z = z
        self.y = y
        self.pattern = pattern
        self.attachment = attachment
        self.gear = Equipment(source,tower_part,Matrix.Identity(4),material,triangle_budget=1280,crop=None if self.double else 1.05)
        for side in ("R","L"):
            # The generic source slider is mounted at 1.62 m.
            self.place_static(side+" carriage",translate(y=y-1.62))
        if self.double:
            self.station_transform = translate(z=z-.16) @ Matrix.Diagonal((.72,1,1,1))
            self.anchors = [Vector((-self.source_x,y,z)),Vector((self.source_x,y,z))]
        else:
            # The clipped original tower is independent; turn its outlet
            # toward the user and preserve the chosen mounting height.
            yaw = math.pi/2 if self.station_x else math.pi if z>0 else 0
            self.station_transform = (translate(x=self.station_x,z=z) @ Matrix.Rotation(yaw,4,"Y")
                                      @ translate(x=-1.68,z=-.16) @ Matrix.Diagonal((1,1,1,1)))
            self.anchors = [Vector((self.station_x,y,z))]
        for name in tuple(self.gear.objects):
            self.place_static(name,self.station_transform)
        self.routes = ("Right","Left") if self.double else ("Working",)
        for route in self.routes:
            self.gear.add_cable(route+" cable")
        if attachment in ("two","handle"):
            for route in self.routes:
                for segment in (" grip"," link A"," link B"):
                    self.gear.add_cable(route+segment,.017 if segment==" grip" else .009)
        elif attachment in ("rope","low-rope"):
            for side in ("Right","Left"):
                self.gear.add_cable(side+" rope",.017)
        elif attachment=="bar":
            self.gear.add_cable("Bar",.018)
        elif attachment=="shared":
            self.gear.add_cable("Shared grip",.022)
        else:
            self.gear.add_cable("Ankle strap",.044)

    def place_static(self,name,transform):
        if name in self.gear.objects:
            self.gear.objects[name].data.transform(TO_BLENDER @ transform @ TO_APP)

    def sample(self,time):
        t = (1 - math.cos(2 * math.pi * time)) / 2
        y,z,stance,start,end,pattern,attachment = self.path
        p = stand(stance,t)
        cuffs = attachment=="ankle"
        bilateral = attachment in ("two","bar","rope","low-rope","shared")
        contacts = []
        for sign in (-1,1):
            shoulder=p["chest"]+Vector((sign*.216,.044,0))
            hip=p["hip"]+Vector((sign*.113,-.010,0))
            knee,ankle,toe=ankle_pose(stance,hip,sign,t)
            active=(bilateral or sign>0) and not cuffs
            requested=Vector(start).lerp(Vector(end),t)
            if attachment=="shared":
                requested.x += sign*.037
            else:
                requested.x *= sign
            if pattern in ("curl","pushdown"):
                elbow=shoulder+Vector((sign*.030,-.300,.056))
                angle=(.10+2.17*t) if pattern=="curl" else (1.55*(1-t)+.18)
                wrist=elbow+Vector((0,-.270*math.cos(angle),.270*math.sin(angle)))
                grip=wrist+Vector((0,-.049*math.cos(angle),.049*math.sin(angle)))
            elif active:
                grip=ball_target(shoulder,requested,.605)
                pull=(grip-shoulder).normalized()
                wrist=ball_target(shoulder,grip-pull*.047,.567)
                grip=wrist+pull*.047
                length2=.265
                if pattern in ("fly","straight","raise"):
                    wrist=ball_target(shoulder,wrist,.558)
                    grip=wrist+pull*.047
                    pole=(sign*.18,-1,-.23)
                elif pattern=="extension":
                    pole=(sign*.23,1,.09)
                else:
                    pole=(sign*.91,-.63,-1)
                elbow=joint(shoulder,wrist,.305,length2,pole)
            else:
                elbow=shoulder+Vector((sign*.022,-.298,.036))
                wrist=elbow+Vector((sign*.014,-.255,.067))
                grip=wrist+Vector((0,-.045,.018))
            if cuffs and sign>0:
                contacts.append(ankle+Vector((0,.071,0)))
            if active:
                contacts.append(grip)
            p["sides"].append({"shoulder":shoulder,"elbow":elbow,"wrist":wrist,
                **({"hand":grip} if active else {}),"hip":hip,"knee":knee,"ankle":ankle,"toe":toe})
        return p,self.attachment_transforms(contacts)

    def attachment_transforms(self,contacts):
        result = {}
        if self.attachment in ("handle","two"):
            for route,anchor,grip in zip(self.routes,self.anchors,contacts):
                tension=(anchor-grip).normalized()
                eye=grip+tension*.115
                cross=tension.cross(Vector((0,1,0))).normalized()*.055
                if cross.length<.01:
                    cross=Vector((.055,0,0))
                result[route+" cable"]=cable(anchor,eye)
                result[route+" grip"]=cable(grip-cross,grip+cross)
                result[route+" link A"]=cable(grip-cross,eye)
                result[route+" link B"]=cable(grip+cross,eye)
            return result
        anchor=self.anchors[0]
        grip=Vector((0,0,0))
        for point in contacts:
            grip+=point
        grip/=len(contacts)
        eye=grip+(anchor-grip).normalized()*(.18 if "rope" in self.attachment else .027)
        result["Working cable"]=cable(anchor,eye)
        if "rope" in self.attachment:
            for side,tip in zip(("Right","Left"),contacts):
                result[side+" rope"]=cable(eye,tip)
        elif self.attachment=="ankle":
            result["Ankle strap"]=cable(grip+Vector((0,-.037,0)),grip+Vector((0,.038,0)))
        else:
            label="Bar" if self.attachment=="bar" else "Shared grip"
            result[label]=cable(contacts[0]-Vector((.042,0,0)),contacts[-1]+Vector((.042,0,0)))
        return result
