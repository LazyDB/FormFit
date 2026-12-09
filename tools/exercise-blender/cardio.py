"""Continuous stance cycles for the acquired cardio machines."""
import math
from mathutils import Matrix, Vector

from checkpoint import Equipment, TURN, cable, joint, translate


def bike_part(name, low, high):
    center=(low+high)/2
    if name.startswith("flywheel"):
        return "Flywheel"
    if name.endswith("_4") and high.y<.20:
        return "Right pedal" if center.x<0 else "Left pedal"
    if name.endswith("_2") and high.y<.40 and high.z<.055 and low.y>.20:
        return None
    return "Bike frame"


def rower_part(name, low, high):
    if name.startswith("row-seat"):
        return "Sliding seat"
    if name.startswith("flywheel"):
        return "Flywheel"
    return "Rower frame"


def treadmill_part(name, low, high):
    if name.endswith("_2"):
        return "Belt"
    return "Treadmill frame"


def bike_cycle(t):
    hip=Vector((0,1.013,-.29))
    chest=hip+Vector((0,.36,.190))
    neck=chest+Vector((0,.133,.047))
    p={"hip":hip,"chest":chest,"neck":neck,"head":neck+Vector((0,.105,.036)),"sides":[]}
    phase=2*math.pi*t
    transform={"Flywheel":around((0,.44,.44),phase*2)}
    for sign in (-1,1):
        angle=phase+(math.pi if sign>0 else 0)
        dy=.19*(1-math.cos(angle))
        dz=.19*math.sin(angle)
        label="Right" if sign<0 else "Left"
        pedal=Vector((sign*.13,.18+dy,-.040+dz))
        transform[label+" pedal"]=translate(y=dy,z=dz)
        transform[label+" crank"]=cable((sign*.107,.37,-.04),pedal)
        ankle=pedal+Vector((0,.066,-.047))
        thigh=hip+Vector((sign*.104,-.013,0))
        shoulder=chest+Vector((sign*.211,.016,.018))
        hand=Vector((sign*.206,1.041,.261))
        wrist=hand+Vector((0,.038,-.044))
        p["sides"].append({"hip":thigh,"knee":joint(thigh,ankle,.431,.419,(0,.24,1)),
          "ankle":ankle,"toe":ankle+Vector((0,-.039,.144)),
          "shoulder":shoulder,"elbow":joint(shoulder,wrist,.315,.271,(sign*.57,-1,-.15)),"wrist":wrist,"hand":hand})
    if time_is_seam(t):
        return bike_cycle(0)
    return p,transform


def time_is_seam(time):
    return time>=1


def around(pivot, angle):
    return translate(*pivot) @ Matrix.Rotation(angle,4,"X") @ translate(*(-Vector(pivot)))


def rowing_cycle(t):
    phase=(1-math.cos(2*math.pi*t))/2
    push=min(1,phase*1.32)
    finish=max(0,(phase-.37)/.63)
    seat_z=-.12-.335*push
    hip=Vector((0,.606,seat_z))
    chest=hip+Vector((0,.42,.17-.263*finish))
    neck=chest+Vector((0,.142,.043-.075*finish))
    p={"hip":hip,"chest":chest,"neck":neck,"head":neck+Vector((0,.102,.03)),"sides":[]}
    grip_location=Vector((0,.71+.09*finish,.327-.52*phase))
    moves={"Sliding seat":translate(z=seat_z+.31), "Flywheel":around((0,.36,.9),4*math.pi*t)}
    moves["Chain"]=cable((0,.594,.66),grip_location)
    moves["Row handle"]=cable(grip_location+Vector((-.192,0,0)),grip_location+Vector((.192,0,0)))
    for sign in (-1,1):
        grip=grip_location+Vector((sign*.155,0,0))
        wrist=grip+Vector((0,.021,-.044))
        shoulder=chest+Vector((sign*.212,.036,0))
        thigh=hip+Vector((sign*.111,-.01,0))
        ankle=Vector((sign*.148,.441,.324))
        p["sides"].append({"hip":thigh,"knee":joint(thigh,ankle,.427,.421,(0,1,-.21)),
            "ankle":ankle,"toe":(sign*.148,.528,.457),"shoulder":shoulder,
            "elbow":joint(shoulder,wrist,.315,.271,(sign*.76,-.44,-1)),"wrist":wrist,"hand":grip})
    return (p,moves) if t<1 else rowing_cycle(0)


def walking(t, belt, incline=False, interval=False):
    pace=t*2*math.pi
    running=math.sin(math.pi*t)**4 if interval else 0
    floor=.225 if belt else 0
    slope=.108 if incline else 0
    hip=Vector((.026*math.sin(pace), floor+.827+.020*math.cos(pace*2),.012))
    lean=.055+.13*running+.10*incline
    chest=hip+Vector((0,.449,lean))
    neck=chest+Vector((0,.148,.031))
    p={"hip":hip,"chest":chest,"neck":neck,"head":neck+Vector((0,.105,.017)),"sides":[]}
    for sign in (-1,1):
        angle=pace+(math.pi if sign<0 else 0)
        stride=.222+.124*running
        z=stride*math.cos(angle)
        lift=max(0,-math.sin(angle))*(.135+.151*running)
        ankle=Vector((sign*.107,floor+slope*z+.067+lift,z))
        thigh=hip+Vector((sign*.108,-.01,0))
        shoulder=chest+Vector((sign*.205,.035,-.022*math.cos(angle)))
        swing=.39*math.cos(angle)
        elbow=shoulder+Vector((sign*.022,-.29*math.cos(swing),-.29*math.sin(swing)))
        wrist=elbow+Vector((0,-.256+.145*running,.081+.121*running))
        p["sides"].append({"hip":thigh,"knee":joint(thigh,ankle,.431,.426,(0,.2,1)),
             "ankle":ankle,"toe":ankle+Vector((0,-.034,.143)),"shoulder":shoulder,"elbow":elbow,"wrist":wrist})
    return p, ({"Belt":around((0,.225,0),-math.atan(slope))} if incline else {})


class CardioScene:
    def __init__(self,key,source,material):
        self.key=key
        if key in ("walk","walk-jog"):
            self.equipment=None
            return
        classify={"bike":bike_part,"rower":rower_part}.get(key,treadmill_part)
        self.equipment=Equipment(source,classify,TURN,material,triangle_budget=1800)
        if key=="bike":
            for side in ("Right","Left"):
                self.equipment.add_cable(side+" crank",.018)
        if key=="rower":
            self.equipment.add_cable("Chain",.008)
            self.equipment.add_cable("Row handle",.023)

    def sample(self,t):
        if self.key=="bike":
            return bike_cycle(t)
        if self.key=="rower":
            return rowing_cycle(t)
        if t>=1:
            t=0
        return walking(t,self.equipment is not None,self.key=="incline-treadmill-walk",self.key=="walk-jog")

    def remove_reference(self):
        pass
