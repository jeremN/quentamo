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
