"""Reopen the Cinema preset to check the skin and its animation."""
import bpy

skin = bpy.data.objects["Skin"]
assert skin.get("refinedSkin")
assert skin.modifiers["Portrait surface"].render_levels == 1
assert len(skin.data.polygons) > 60000
assert len(skin.data.uv_layers.active.data) == 3*len(skin.data.polygons)
assert len(skin.data.attributes["_DERMIS"].data) == len(skin.data.vertices)
keys = skin.data.shape_keys.key_blocks
for name in ("smile", "blinkLeft", "BicepsL", "KnucklesR"):
    assert len(keys[name].data) == len(skin.data.vertices)
print("Refined skin",len(skin.data.vertices),"vertices",len(skin.data.polygons),"triangles",len(keys)-1,"keys")
