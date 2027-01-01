"""Check the skin shader on the reopened backlight showcase."""
import bpy

skin = bpy.data.objects["Skin"]
field = skin.data.attributes["_DERMIS"]
assert field.domain == "POINT" and field.data_type == "FLOAT_VECTOR"
values = [v.vector[:] for v in field.data]
assert len(values) == len(skin.data.vertices)
assert all(0 <= value <= 1 for row in values for value in row)
# Ear transmission stays localized to the head. All other transmitting
# vertices must be weighted to a middle or terminal phalanx.
ear_count = 0
digits = set()
for vertex, (_, transmission, _) in zip(skin.data.vertices, values):
    if transmission <= 0:
        continue
    groups = [skin.vertex_groups[g.group].name for g in vertex.groups if g.weight > .009]
    finger = next((name for name in groups if name.startswith("finger") and
                   ("-2." in name or "-3." in name)), None)
    if finger:
        digits.add(finger.split("-")[0]+finger[-1])
    else:
        assert "head" in groups or any("ear" in name for name in groups), groups
        ear_count += 1
assert 0 < ear_count < len(values)*.15
assert len(digits) == 10
assert max(v[1] for v in values) > .10
assert max(v[0] for v in values) > min(v[0] for v in values) + .25
nodes = skin.active_material.node_tree.nodes
assert nodes["Dermis"].attribute_name == field.name
assert nodes["Tissue profile"].inputs[0].links[0].from_node == nodes["Dermis"]
bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
assert bsdf.subsurface_method == "RANDOM_WALK"
for socket, name in (("Subsurface Weight", "Regional diffusion"),
                     ("Subsurface Scale", "Tissue scattering distance")):
    assert bsdf.inputs[socket].links[0].from_node == nodes[name]
    assert nodes[name].inputs[0].links[0].from_node == nodes["Tissue profile"]
assert bsdf.inputs["Normal"].links[0].from_node == nodes["Expression relief"]
print("Skin profile", len(values), "points, peak transmission", max(v[1] for v in values))
