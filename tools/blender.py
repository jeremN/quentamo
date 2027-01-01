"""blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- input.glb output.blend"""
import bpy,sys,os
source,dest=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(source),bone_heuristic='BLENDER',disable_bone_shape=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
print('Bones', len(rig.data.bones))
assert len(rig.data.bones)>=163
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    print(o.name,len(o.data.vertices),len(o.vertex_groups))
    assert o.find_armature()==rig and o.data.uv_layers
    assert all(abs(sum(g.weight for g in v.groups)-1)<.01 for v in o.data.vertices)
    assert any(n.type=='TEX_IMAGE' and n.image and n.image.size[0] for n in o.active_material.node_tree.nodes)
scene=bpy.context.scene
def points(frame):
    scene.frame_set(frame)
    ob=bpy.data.objects['Skin'].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [v.co.copy() for v in ob.data.vertices]
a,b=points(0),points(24)
motion=max((v-w).length for v,w in zip(a,b))
print('Motion',motion)
assert motion>.001
scene.frame_start=0
scene.frame_end=96
scene.frame_set(0)
rig.show_in_front=False
rig.data.display_type='STICK'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=rig
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='TEXTURE'
        space.overlay.show_overlays=False
        space.region_3d.view_distance=3
        space.region_3d.view_location=(0,0,.92)
        space.region_3d.view_rotation=(.696,.696,0.12,0.12)
        space.clip_start=.01
# Keep the sample immediately renderable without external environment maps.
from mathutils import Vector
target = Vector((0,0,1.58))
def aim(o):
    o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
studio=bpy.data.collections.new("Portrait studio")
scene.collection.children.link(studio)
def place(data, location):
    obj=bpy.data.objects.new(data.name,data)
    studio.objects.link(obj)
    obj.location=location
    aim(obj)
    return obj
cam=place(bpy.data.cameras.new('Portrait'),(.47,-1.34,1.68))
cam.data.lens=80
scene.camera=cam
for name,pos,energy,color,size in [('Key',(-1,-1.3,2.4),65,(1,.84,.72),1.0),('Fill',(1.5,-1,1.9),36,(.6,.79,1),1.2),('Edge',(.6,1,2.2),95,(1,.85,.67),.65)]:
    light=bpy.data.lights.new(name,'AREA')
    light.energy,light.color,light.size=energy,color,size
    place(light,pos)
scene.world=bpy.data.worlds.new("Slate")
scene.world.color=(.11,.13,.18)
scene.render.engine='CYCLES'
scene.cycles.use_denoising=False
scene.cycles.samples=32
scene.render.resolution_x=scene.render.resolution_y=1000
bpy.ops.file.pack_all()
assert all(n.image.packed_file for mat in bpy.data.materials if mat.use_nodes for n in mat.node_tree.nodes if n.type=='TEX_IMAGE')

bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(dest))
