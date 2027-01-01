"""Check the mouth preset after importing its animated GLB and reopening the blend."""
import bpy

scene = bpy.context.scene
skin = bpy.data.objects["Skin"]
keys = skin.data.shape_keys.key_blocks
for name in ("Teeth", "Tongue"):
    obj = bpy.data.objects[name]
    colors = obj.data.color_attributes.active_color
    assert colors is not None, name
    intensity = [v.color[0] for v in colors.data]
    assert max(intensity) > 3 * min(intensity), name
    assert obj.find_armature() == skin.find_armature()
    print(name, "occlusion", min(intensity), max(intensity))

for frame in (0, 34, 144, 265):
    scene.frame_set(frame)
    opening = keys["jawOpen"].value
    lift = keys["upperLipRaise"].value
    smile = keys["smile"].value
    assert abs(opening - .34) < .001
    assert abs(lift - min(1, .49 * opening + .58 * smile)) < .002
    print(frame, "jaw", opening, "upper lip", lift)
