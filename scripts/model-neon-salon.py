"""Build the Prism Salon storefront and cutaway interior in Blender. Dimensions use game axes."""
import math
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
materials = {}
def finish(name, color, metal=0.2, rough=0.4, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = tuple(((int(color[i:i+2],16)/255 + .055)/1.055)**2.4 for i in (0,2,4)) + (1,)
    mat.diffuse_color = rgb
    shader = mat.node_tree.nodes.get('Principled BSDF')
    for key, value in [('Base Color',rgb),('Metallic',metal),('Roughness',rough),('Emission Color',rgb),('Emission Strength',glow)]:
        shader.inputs[key].default_value = value
    materials[name] = mat
finish('Petrol enamel','31545e',.44); finish('Graphite','242b3b',.5)
finish('Brushed alloy','8096a7',.72,.30); finish('Oxide plum','6e405b',.3)
finish('Leather','8d4e6b',.08,.53); finish('Ceramic','c6c5b8',.14)
finish('Smoked glass','647989',.36,.22); finish('Dark tile','697884',.18)
finish('Cyan tube','69ffe1',.1,.24,2); finish('Rose tube','ff83b8',.1,.24,2)
finish('Warm bulb','ffdeb0',.1,.22,1.8)
def group(name):
    o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);return o
def point(x,y,z): return Vector((x,-z,y))
def attach(obj,name,mat):
    obj.name=name; obj.parent=parent;obj.data.materials.append(materials[mat]);return obj
def box(name,x,y,z,w,h,d,mat,bevel=.035):
    bpy.ops.mesh.primitive_cube_add(size=1,location=point(x,y,z));o=bpy.context.object;o.scale=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    m=o.modifiers.new('Rolled edges','BEVEL');m.width=min(bevel,w*.26,h*.26,d*.26);m.segments=3
    bpy.ops.object.modifier_apply(modifier=m.name)
    m=o.modifiers.new('Face normals','WEIGHTED_NORMAL');bpy.ops.object.modifier_apply(modifier=m.name)
    return attach(o,name,mat)
def tube(name,points,r,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=3;c.use_fill_caps=True
    line=c.splines.new('POLY');line.points.add(len(points)-1)
    for v,p in zip(line.points,points):v.co=(*point(*p),1)
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
    return attach(o,name,mat)
def oval(name,x,y,z,rx,ry,mat,r):
    return tube(name,[(x+rx*math.cos(i*math.tau/48),y+ry*math.sin(i*math.tau/48),z) for i in range(49)],r,mat)
def lettering(name, text, x, y, z, size, mat):
    font = bpy.data.curves.new(name, 'FONT')
    font.body = text
    font.align_x = 'CENTER'
    font.align_y = 'CENTER'
    font.size = size
    font.space_character = 1.14
    font.extrude = .003
    obj = bpy.data.objects.new(name, font)
    bpy.context.collection.objects.link(obj)
    obj.location = point(x, y, z)
    obj.rotation_euler.x = math.pi / 2
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return attach(obj, name, mat)
def scissors(x,y,z,scale):
    for sign in [-1,1]:
        oval('Handle',x+sign*.22*scale,y-.17*scale,z,.13*scale,.16*scale,'Rose tube',.028*scale)
        tube('Blade',[(x+sign*.15*scale,y-.05*scale,z),(x,y+.1*scale,z),(x-sign*.24*scale,y+.53*scale,z)],.031*scale,'Warm bulb')
def frame(x,z,w,h,mat):
    tube('Door jamb',[(x-w/2,.04,z),(x-w/2,h-.20,z),(x-w/2+.2,h,z),(x+w/2-.2,h,z),(x+w/2,h-.2,z),(x+w/2,.04,z)],.043,mat)
def merge_parts(parent):
    for mat in materials.values():
        parts=[o for o in parent.children if o.data.materials[0]==mat]
        if not parts:continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts:o.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        if len(parts)>1:bpy.ops.object.join()
        parts[0].name=parent.name+' '+mat.name
parent=group('SalonFront')
box('Foundation',0,.09,0,3.8,.18,2.8,'Graphite')
box('Enamel shell',0,1.52,0,3.65,2.9,2.65,'Petrol enamel',.15)
box('Cornice',0,3.03,0,3.8,.28,2.8,'Graphite',.12)
box('Rose seam',0,3.02,1.415,3.57,.044,.036,'Rose tube')
box('Dark vestibule',-.02,1.13,1.347,1.46,2.25,.08,'Graphite')
frame(0,1.405,1.55,2.32,'Cyan tube')
box('Steel threshold',0,.065,1.66,1.68,.13,.65,'Brushed alloy')
box('Weather hood',0,2.49,1.49,2.3,.15,.72,'Oxide plum')
box('Backlit fascia',0,2.76,1.355,1.8,.35,.09,'Smoked glass')
lettering('Prism marquee','PRISM',0,2.76,1.415,.32,'Cyan tube')
for x in [-1.04,1.04]:box('Rain light',x,2.39,1.81,.19,.046,.08,'Rose tube')
box('Enamel blade sign',-1.38,1.94,1.43,.65,1.53,.21,'Graphite')
scissors(-1.38,1.85,1.56,.94)
for i in range(6):box('Service grille',1.34,.64+i*.13,1.38,.45,.046,.08,'Brushed alloy')
for x in [-1.67,1.67]:box('Facade trim',x,1.52,1.35,.07,2.68,.09,'Brushed alloy')
merge_parts(parent)
parent=group('SalonRoom')
box('Raised chassis',0,-.13,0,9.5,.23,8.3,'Graphite',.09)
for ix in range(9):
    for iz in range(8):box('Terrazzo panel',ix-4,-.017,iz-3.5,.986,.032,.986,'Dark tile' if (ix+iz)%4 else 'Petrol enamel',.009)
box('Back wall',0,1.9,-3.87,9.35,3.8,.25,'Graphite')
for x in [-4.43,4.43]:
    box('Side return',x,1.45,-2.23,.24,2.9,3.35,'Petrol enamel')
    box('Cutaway parapet',x,.29,1.28,.24,.58,3.7,'Petrol enamel')
    tube('Cove light',[(x,2.83,-3.7),(x,2.83,-.61)],.038,'Rose tube')
for x in [-3.9,-3.18,-2.46,2.46,3.18,3.9]:
    box('Ribbed lining',x,1.85,-3.60,.62,3.52,.14,'Petrol enamel')
box('Mirror surround',0,2.00,-3.54,3.80,2.72,.22,'Brushed alloy',.16)
box('Mirror backing',0,2.00,-3.405,3.47,2.43,.10,'Smoked glass')
for x in [-1.82,1.82]:
    box('Vanity lamp',x,2.0,-3.395,.078,2.46,.09,'Warm bulb')
tube('Glass crown',[(-1.68,3.35,-3.48),(-1.4,3.46,-3.48),(1.4,3.46,-3.48),(1.68,3.35,-3.48)],.034,'Cyan tube')
for x in [-3.7,-3.0,2.65,3.65]:
    box('Vertical reveal',x,1.72,-3.51,.028,2.95,.04,'Cyan tube' if x<0 else 'Rose tube')
for y in [1.18,1.94,2.68]:
    box('Display ledge',-3.02,y,-3.25,1.52,.10,.48,'Oxide plum')
    for idx,h in enumerate([.19,.29,.24]):
        x=-3.51+idx*.42
        box('Tint bottle',x,y+.05+h/2,-3.18,.19,h,.18,'Ceramic' if idx==0 else 'Leather',.045)
        box('Tint cap',x,y+h+.08,-3.18,.11,.06,.12,'Brushed alloy')
box('Counter reveal',0,.83,-2.66,3.57,.035,.03,'Rose tube')
box('Floating counter',0,.91,-3.03,3.80,.18,.74,'Oxide plum',.08)
for x in [-1.55,1.55]:box('Console mount',x,.47,-3.20,.21,.88,.34,'Graphite')
for x,h in [(1.25,.26),(1.52,.34),(-1.48,.23)]:
    box('Atomizer',x,1+h/2,-3.1,.15,h,.15,'Ceramic');box('Pump',x,1+h+.04,-3.1,.12,.08,.08,'Brushed alloy')
box('Chair base',-2.65,.09,-1.15,.91,.18,.88,'Brushed alloy',.1)
box('Seat lift',-2.65,.43,-1.15,.23,.68,.23,'Graphite')
box('Seat cushion',-2.65,.79,-1.15,.86,.21,.79,'Leather',.12)
box('Chair back',-2.65,1.11,-.82,.84,.65,.17,'Leather',.1)
for x in [-3.08,-2.22]:box('Armrest',x,.99,-1.14,.12,.13,.58,'Brushed alloy')
for x in [2.77,3.28]:box('Storage door',x,1.08,-3.39,.48,2.0,.43,'Oxide plum')
scissors(3.03,2.57,-3.45,1.0)
frame(-3.1,2.73,1.68,2.59,'Cyan tube')
box('Exit sill',-3.1,.025,2.73,1.8,.05,.5,'Brushed alloy')
for i in range(3):box('Wayfinding inset',-3.1,.007,1.22+.34*i,.54,.013,.055,'Cyan tube')
merge_parts(parent)
bpy.ops.export_scene.gltf(filepath=str(root/'public/world/models/neon-salon.glb'),export_format='GLB')
bpy.data.objects['SalonFront'].location.x=-8
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/piano-world/neon-salon.blend'),compress=True)
