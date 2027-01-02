"""Reopen the Swept demonstration and verify native curves against the GLB."""
import bpy
import numpy as np

scene = bpy.context.scene
hair = scene.objects["Groom"]
fibres = scene.objects["Fibres"]
assert scene.objects["Hairline detail"].type == "CAMERA"
count = int(fibres["guides"])
fringe = int(fibres["hairline"])
fine = int(fibres["fineHairs"])
assert 0 < fine < fringe < count
assert len(hair.data.curves) == 7 * count
assert hair.parent_bone == "head"
nodes = hair.active_material.node_tree.nodes
assert nodes["Root to tip"].inputs[0].is_linked
radii = np.empty(len(hair.data.points), dtype=np.float32)
hair.data.attributes["radius"].data.foreach_get("value", radii)
width = radii.reshape(count, 7, 9)
assert np.all(np.diff(width, axis=-1) < 0)
assert width[-fringe:, :, 0].mean() < .55 * width[:-fringe, :, 0].mean()
curves = np.empty(3 * len(hair.data.points), dtype=np.float32)
hair.data.attributes["position"].data.foreach_get("vector", curves)
roots = curves.reshape(count, 7, 9, 3)[-fringe:, :, 0]
verts = np.empty(3 * len(fibres.data.vertices), dtype=np.float32)
for frame in (0, 34, 128, 222, 288):
    scene.frame_set(frame)
    source = fibres.evaluated_get(bpy.context.evaluated_depsgraph_get())
    source.data.vertices.foreach_get("co", verts)
    center = verts.reshape(count, 9, 2, 3)[-fringe:, 0].mean(axis=1)
    local = np.asarray(hair.matrix_world.inverted() @ source.matrix_world)
    expected = center @ local[:3, :3].T + local[:3, 3]
    distance = np.linalg.norm(roots - expected[:, None], axis=-1)
    print("Maximum child offset (mm)", frame, distance.max()*1000)
    assert distance.max() < .00015
print("Swept",count,"guides",fringe,"transition guides",fine,"fine guides")
