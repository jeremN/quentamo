"""Reopen the exported flex preset in background Blender and verify the baked loop."""
import bpy

scene = bpy.context.scene
assert scene.camera.name == "Upper body"
assert scene.frame_end == 96 and scene.render.fps == 24
keys = [bpy.data.objects[name].data.shape_keys.key_blocks for name in ("Skin", "Outfit")]

def sample(frame):
    scene.frame_set(frame)
    result = []
    for side in "LR":
        for muscle in ("Biceps", "Forearm", "Elbow", "Knee"):
            a, b = [blocks[muscle + side].value for blocks in keys]
            assert abs(a-b) < .0001
            result.append(a)
    return result

rest, peak, end = map(sample, (0, 48, 96))
for i, (a, b, c) in enumerate(zip(rest, peak, end)):
    assert abs(a-c) < .0001
    if i % 4 == 3:
        assert a == b == 0
    else:
        assert b > a + .15
print("Flex verified", rest, peak, end)
