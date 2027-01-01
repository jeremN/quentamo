"""Reopen the beard showcase and check attachment in animated and edited poses."""
import bpy
scene = bpy.context.scene
skin = bpy.data.objects["Skin"]
beard = bpy.data.objects["Beard"]
groom = bpy.data.objects["Beard groom"]
assert beard.find_armature() == skin.find_armature()
assert beard.hide_render and not groom.hide_render
assert len(groom.data.curves) == 3 * beard["guides"]
assert len(beard.data.vertices) == 6 * beard["guides"]
controls = skin.data.shape_keys.key_blocks
linked = beard.data.shape_keys.key_blocks
samples = []
for frame in (0, 34, 144, 245):
    scene.frame_set(frame)
    for name in ("jawOpen", "smile", "pucker", "cornerL", "cornerR"):
        assert abs(controls[name].value - linked[name].value) < 1e-5
    samples.append(linked["smile"].value)
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = beard.evaluated_get(graph)
    hair = groom.evaluated_get(graph)
    error = 0
    for i in range(0, len(groom.data.points), 419):
        j = groom.data.attributes["Ribbon edge 0"].data[i].value
        target = mesh.matrix_world @ ((mesh.data.vertices[j].co + mesh.data.vertices[j+1].co) * .5)
        offset = groom.data.points[i].position - groom.data.attributes["Rest guide"].data[i].vector
        actual = hair.matrix_world @ (hair.data.points[i].position - offset)
        error = max(error, (target - actual).length)
    print("Beard guide error", frame, error)
    assert error < .0001
assert max(samples) > min(samples) + .1
# Unsaved local edits must propagate through the shape key drivers too.
skin.data.shape_keys.animation_data_clear()
controls["jawOpen"].value = .86
bpy.context.view_layer.update()
assert abs(linked["jawOpen"].value - .86) < .001
print("Beard controls and guides verified",len(groom.data.curves))
