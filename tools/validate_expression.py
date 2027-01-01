"""Reopen the expression reel and check Cycles links and driver evaluation."""
import bpy

skin = bpy.data.objects["Skin"]
nodes = skin.active_material.node_tree.nodes
atlas = nodes["Expression height"].image
assert atlas.packed_file and atlas.colorspace_settings.name == "Non-Color"
assert nodes["Expression relief"].inputs["Normal"].is_linked
bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
assert bsdf.inputs["Normal"].links[0].from_node == nodes["Expression relief"]
keys = skin.data.shape_keys.key_blocks
samples = []
for frame in (0, 34, 144, 265):
    bpy.context.scene.frame_set(frame)
    values = []
    for name, node, index in (
        ("foreheadFold", "Expression weights", 0),
        ("crowFeet", "Expression weights", 1),
        ("smileFoldR", "Smile folds", 2),
        ("smileFoldL", "Smile folds", 3),
    ):
        value = nodes[node].inputs[index].default_value
        assert abs(keys[name].value - value) < 1e-5, (frame, name, value, keys[name].value)
        values.append(value)
    samples.append(values)
    print("Expression", frame, values)
assert samples[0][3] > samples[0][2]
assert samples[2][3] > samples[0][3]
