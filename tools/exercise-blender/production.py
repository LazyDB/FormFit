"""Exercise-specific motion against the measured pivots of the production assets."""
import math
from pathlib import Path

from mathutils import Matrix, Vector

from checkpoint import Equipment, TURN, cable, joint, translate

from cable_station import CableScene
from reference_motion import ReferenceMotion
from loaded_reference import LoadedReference
from cardio import CardioScene
from desk_motion import DeskMotion

SOURCE = Path(__file__).parent / "production-sources"


def about(pivot, angle, axis="X"):
    return translate(*pivot) @ Matrix.Rotation(angle, 4, axis) @ translate(*(-Vector(pivot)))


def stack_part(name, high, threshold):
    return (name.startswith(("Weight stack", "Selector pin")) and high.y >= threshold)


def leg_part(name, low, high):
    if name.startswith("Cable"):
        return None
    if name.startswith(("Lever arm", "Lower-leg roller")):
        return "Knee lever, cam and roller"
    if stack_part(name, high, .358):
        return "Selected plates"
    return "Station frame"


def row_part(name, low, high):
    if name.startswith("Cable"):
        return None
    if name.startswith("V-handle"):
        return "V-handle"
    if stack_part(name, high, .41):
        return "Selected plates"
    return "Station frame"


def seated_leg(t, curl):
    pivot = (0, .56, .28)
    rotation = about(pivot, (1.23 if curl else -1.27) * t)
    shin = Vector((0, -.085, .412) if curl else (0, -.405, .114))
    foot = Vector((0, -.04, .15) if curl else (0, -.032, .151))
    pose = {"hip": (0, .579, -.037), "chest": (0, 1.013, -.067),
            "neck": (0, 1.153, -.061), "head": (0, 1.27, -.05), "sides": []}
    for sign in (-1, 1):
        shoulder = Vector((sign * .218, 1.044, -.058))
        hip = Vector((sign * .109, .568, -.047))
        knee = Vector((sign * .119, *pivot[1:]))
        ankle = rotation @ (knee + shin)
        hand = Vector((sign * .275, .441, .089))
        wrist = hand + Vector((0, .056, -.023))
        pose["sides"].append({
            "shoulder": shoulder, "hip": hip, "knee": knee, "ankle": ankle,
            "toe": ankle + rotation.to_3x3() @ foot,
            "elbow": joint(shoulder, wrist, .315, .27, (sign * .48, -.2, -1)),
            "hand": hand, "wrist": wrist,
        })
    lift = .24 * t
    return pose, {
        "Knee lever, cam and roller": rotation, "Selected plates": translate(y=lift),
        "Cam cable": cable(rotation @ Vector((.335,.595,.28)), (.392,1.816,.28)),
        "Overhead cable": cable((.392,1.816,.28), (.8,1.816,.28)),
        "Stack cable": cable((.8,1.816,.28), (.8,.63+lift,.28)),
    }


def seated_row(t):
    # The asset faces the opposite longitudinal axis. Keep the tread surfaces
    # and seat in world space after turning it towards the FormFit athlete.
    handle = translate(y=.40+.02*t,z=-.12-.33*t)
    pose = {"hip": (0,.559,-.513), "chest": (0,1.001,-.449-.030*t),
            "neck": (0,1.137,-.439-.032*t), "head": (0,1.237,-.429-.032*t), "sides": []}
    for sign in (-1,1):
        shoulder=Vector((sign*.213,1.024,-.44-.03*t))
        grip=handle @ Vector((sign*.055,.449,.100))
        wrist=grip+Vector((sign*.014,.006,-.055))
        hip=Vector((sign*.109,.549,-.510))
        ankle=Vector((sign*.146,.337,.116))
        toe=Vector((sign*.146,.466,.191))
        pose["sides"].append({
            "shoulder":shoulder,"hip":hip,"ankle":ankle,"toe":toe,
            "knee":joint(hip,ankle,.405,.421,(0,1,-.2)),
            "elbow":joint(shoulder,wrist,.32,.276,(sign*.87,-.45,-1)),
            "wrist":wrist,"hand":grip,
        })
    lift=.23*t
    return pose,{
        "V-handle":handle, "Selected plates":translate(y=lift),
        "Handle cable":cable((0,.411,.825),handle @ Vector((0,.478,.30))),
        "Stack cable":cable((0,1.88,1.173),(0,.682+lift,1.173)),
    }


def arm_machine_part(name, low, high):
    center = (low+high)/2
    pec = name.startswith("Pec deck")
    if "Cable" in name:
        return None
    if ("Weight stack" in name and high.y > .39) or ("Red pin" in name and center.x>.7):
        return "Selected plates"
    arm = .14 < abs(center.x) < .57 and low.y > .99 and high.y < 1.69
    if arm and any(part in name for part in ("Frame","grips","vinyl","Pad base")):
        if pec:
            return "Right swing arm" if center.x < 0 else "Left swing arm"
        return "Press arms"
    if "Top stitching" in name:
        return None
    return "Station frame"


def arm_machine(t, pec):
    seat = .65 if pec else .606
    back = -.086 if pec else -.10
    hip = Vector((0,seat, .028))
    chest = Vector((0,seat+.43,back))
    neck = chest+Vector((0,.14,-.015))
    pose = {"hip":hip,"chest":chest,"neck":neck,"head":neck+Vector((0,.107,.016)),"sides":[]}
    moves = {}
    lift = .23*t
    for sign in (-1,1):
        center = (sign*.131,1.666,-.11) if pec else (0,1.502,-.36)
        rotate = about(center, -sign*(.11+1.11*t), "Y") if pec else about(center, -.62*t)
        grip = rotate @ Vector((sign * (.511 if pec else .30),1.405 if pec else 1.133,-.022 if pec else .174))
        shoulder = chest + Vector((sign*.214,.05,.002))
        wrist = grip + Vector((sign*.017,-.043,-.024))
        elbow = joint(shoulder,wrist,.328,.287,(sign,-.97,-.4))
        # The bent-arm fly stays in the shoulder-height plane.
        if pec:
            elbow = joint(shoulder,wrist,.322,.265,(sign*.58,-1,-.50))
        thigh = hip + Vector((sign*.111,-.008,.02))
        pose["sides"].append({"shoulder":shoulder,"wrist":wrist,"elbow":elbow,"hand":grip,
          "hip":thigh,"knee":thigh+Vector((sign*.022,-.065,.399)),
          "ankle":(sign*.148,.082,.47),"toe":(sign*.148,.039,.627)})
        label = ("Right swing arm" if sign<0 else "Left swing arm") if pec else "Press arms"
        moves[label] = rotate
        anchor=Vector((sign*.13,1.84,-.11)) if pec else Vector((.54,1.46,-.21))
        if pec or sign>0:
            cam=Vector((sign*.13,1.674,-.11)) if pec else Vector((.396,1.60,-.36))
            moves["Right cam cable" if sign<0 else "Cam cable"] = cable(rotate @ cam,anchor)
    x,y,z = (.86,1.88,-.11) if pec else (.80,1.47,-.13)
    moves["Selected plates"] = translate(y=lift)
    moves["Stack cable"] = cable((x,y,z),(x,.653+lift,z))
    return pose,moves


class ProductionScene:
    def __init__(self, key, profile, material):
        self.key = key
        self.profile = profile
        self.cadence = None
        self.reference = None
        self.cable_scene = None
        if profile.get("cadence"):
            self.cadence = CardioScene(key,SOURCE/(profile["source"] or "."),material)
            self.equipment = self.cadence.equipment
            return
        if profile.get("deskAction"):
            self.reference=DeskMotion(key,profile,SOURCE/profile["source"])
            self.equipment=None
            return
        if profile.get("reference"):
            self.reference = (LoadedReference if profile.get("variant") else ReferenceMotion)(key,profile,SOURCE/profile["source"],material)
            self.equipment = self.reference.equipment
            return
        if profile['batch']=="cables":
            self.cable_scene = CableScene(key,profile,SOURCE/profile["source"],material)
            self.equipment = self.cable_scene.gear
            return
        machine_arms = key in ("shoulderpress","pec-deck")
        classifier = arm_machine_part if machine_arms else row_part if key=="row" else leg_part
        self.equipment = Equipment(SOURCE / profile["source"], classifier,
                                   TURN if key=="row" else Matrix.Identity(4), material, triangle_budget=1850)
        if machine_arms:
            names = ("Cam cable","Right cam cable","Stack cable") if key=="pec-deck" else ("Cam cable","Stack cable")
        else:
            names = ("Handle cable","Stack cable") if key=="row" else ("Cam cable","Overhead cable","Stack cable")
        for name in names:
            self.equipment.add_cable(name)

    def sample(self, time):
        if self.cadence:
            return self.cadence.sample(time)
        if self.cable_scene:
            return self.cable_scene.sample(time)
        if self.reference:
            return self.reference.sample(time)
        t = (1 - math.cos(2 * math.pi * time)) / 2
        if self.key in ("shoulderpress","pec-deck"):
            return arm_machine(t,self.key=="pec-deck")
        return seated_row(t) if self.key == "row" else seated_leg(t, self.key == "legcurl")

    def remove_reference(self):
        if self.reference:
            self.reference.remove_reference()
