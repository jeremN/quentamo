"""Reopen the 12-second Blender example and check the cameras and cloth solver."""
import bpy
import math

scene = bpy.context.scene
assert scene.frame_end == 288
assert scene.render.fps == 24
skin = bpy.data.objects["Skin"]
lashes = bpy.data.objects["Lashes"]
for frame in (0, 34, 120, 240, 288):
    scene.frame_set(frame)
    assert scene.camera.name == ("Portrait" if frame < 96 else "Full body")
    blink = skin.data.shape_keys.key_blocks["blinkRight"].value
    if frame == 34:
        assert blink > 0.5
    assert abs(lashes.data.shape_keys.key_blocks["blinkRight"].value - blink) < .001
    print(frame, scene.camera.name, blink)

for obj in scene.objects:
    if obj.type != "MESH":
        continue
    for node in obj.active_material.node_tree.nodes:
        if node.type == "TEX_IMAGE":
            assert node.image.packed_file

outfit = bpy.data.objects["Outfit"]
cloth = next(m for m in outfit.modifiers if m.type == "CLOTH")
assert not cloth.show_render and not cloth.show_viewport
def sample(frame):
    scene.frame_set(frame)
    mesh = outfit.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    return [v.co.copy() for v in mesh.vertices]

reference = sample(12)
cloth.show_viewport = True
for frame in range(1,13):
    vertices = sample(frame)
    assert all(math.isfinite(x) and abs(x) < 3 for v in vertices for x in v)
movement = max((x-y).length for x,y in zip(reference,vertices))
print("Peak cloth displacement", movement)
assert .00001 < movement < .35
cloth.show_viewport=False
rig=next(o for o in scene.objects if o.type=='ARMATURE')
assert 'Cornea' in scene.objects
material=skin.active_material
bsdf=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
assert bsdf.inputs['Roughness'].is_linked and bsdf.inputs['Normal'].is_linked
if 'Groom' in scene.objects:
    hair=scene.objects['Groom']
    assert hair.parent==rig and hair.parent_bone=='head'
    print('Groom',len(hair.data.curves))
    assert len(hair.data.curves)>0
    fringe = int(scene.objects['Fibres'].get('hairline', 0))
    if fringe:
        assert 0 < fringe * 7 < len(hair.data.curves)
        assert 0 < hair.data.attributes['radius'].data[len(hair.data.points)-9].value < .000036
        print('Hairline curves', fringe * 7)
    if 'Rest guide' in hair.data.attributes:
        assert 'Tail dynamics' in hair.modifiers
        source=scene.objects['Fibres']
        error=0
        for frame in (0,50,201,208,215,222):
            scene.frame_set(frame)
            for name in ("ContactUpper","ContactMiddle","ContactLower"):
                cap_keys=scene.objects["Hair"].data.shape_keys.key_blocks
                if name in cap_keys:
                    assert abs(cap_keys[name].value-source.data.shape_keys.key_blocks[name].value)<.0001
            deps=bpy.context.evaluated_depsgraph_get()
            mesh=source.evaluated_get(deps)
            curves=hair.evaluated_get(deps)
            for i in range(0,len(hair.data.points),631):
                j=hair.data.attributes['Ribbon edge 0'].data[i].value
                target=mesh.matrix_world @ ((mesh.data.vertices[j].co+mesh.data.vertices[j+1].co)*.5)
                offset=hair.data.points[i].position-hair.data.attributes['Rest guide'].data[i].vector
                actual=curves.matrix_world @ (curves.data.points[i].position-offset)
                error=max(error,(actual-target).length)
        print('Maximum guide error (m)',error)
        assert error<.0001
    for frame in (0,50,175):
        scene.frame_set(frame)
        for index in (0, len(hair.data.points)-9):
            root=hair.matrix_world @ hair.data.points[index].position
            limit=.7 if "Rest guide" in hair.data.attributes else .4
            assert (root-rig.matrix_world @ rig.pose.bones["head"].head).length<limit
for frame in (0,132,202):
    scene.frame_set(frame)
    for side in ('L','R'):
        for muscle in ('Biceps','Triceps','Forearm','Quads','Hamstrings','Calf'):
            name=muscle+side
            a=skin.data.shape_keys.key_blocks[name].value
            b=outfit.data.shape_keys.key_blocks[name].value
            assert 0<=a<=1 and abs(a-b)<.0001
print('Muscle shapes match between skin and outfit')
