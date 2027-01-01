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

# Camera follows the hand in world space while each phalanx has its own rotation.
from bpy_extras.object_utils import world_to_camera_view

rig = next(o for o in scene.objects if o.type == "ARMATURE")
camera = scene.objects["Hand detail"]
bones = rig.pose.bones
fingers = [f"finger{digit}-{joint}.{side}" for side in "LR"
           for digit in range(1, 6) for joint in range(1, 4)]
poses = []
for frame in (0, 24, 48, 72, 96):
    scene.frame_set(frame)
    center = rig.matrix_world @ bones["finger3-1.L"].head
    coords = world_to_camera_view(scene, camera, center)
    assert abs(coords.x-.5) < .001 and abs(coords.y-.5) < .001 and coords.z > 0
    poses.append([bones[name].matrix_basis.to_quaternion() for name in fingers])
    for side in "LR":
        assert abs(keys[0]["Deltoid"+side].value-keys[1]["Deltoid"+side].value) < .0001
        if frame == 48:
            assert keys[0]["Knuckles"+side].value > .65
for start, peak, end in zip(poses[0], poses[2], poses[4]):
    assert abs(start.dot(peak)) < .99999
    assert abs(start.dot(end)) > .99999
print("Verified 30 finger rotations and hand camera")
