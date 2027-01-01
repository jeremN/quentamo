"""Check the skin shader on the reopened backlight showcase."""
import bpy

skin = bpy.data.objects["Skin"]
field = skin.data.attributes["_DERMIS"]
assert field.domain == "POINT" and field.data_type == "FLOAT_VECTOR"
values = [v.vector[:] for v in field.data]
assert len(values) == len(skin.data.vertices)
assert all(0 <= value <= 1 for row in values for value in row)
assert 0 < sum(v[1] > 0 for v in values) < len(values) * .15
assert max(v[1] for v in values) > .10
assert max(v[0] for v in values) > min(v[0] for v in values) + .25
nodes = skin.active_material.node_tree.nodes
assert nodes["Dermis"].attribute_name == field.name
assert nodes["Tissue profile"].inputs[0].links[0].from_node == nodes["Dermis"]
bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
assert bsdf.subsurface_method == "RANDOM_WALK"
for socket, name in (("Subsurface Weight", "Regional diffusion"),
                     ("Subsurface Scale", "Ear scattering distance")):
    assert bsdf.inputs[socket].links[0].from_node == nodes[name]
    assert nodes[name].inputs[0].links[0].from_node == nodes["Tissue profile"]
assert bsdf.inputs["Normal"].links[0].from_node == nodes["Expression relief"]
print("Skin profile", len(values), "points, peak transmission", max(v[1] for v in values))
