"""Render the existing portrait camera at a fixed crop for comparisons.

blender -b portrait.blend -t 4 --python-exit-code 1 -P tools/closeup.py -- portrait.png
"""
import sys
import os
import bpy

scene = bpy.context.scene
scene.frame_set(0)
scene.camera = bpy.data.objects["Portrait"]
scene.camera.data.lens = 216
scene.camera.data.shift_y = .17
scene.cycles.samples = 48
scene.render.resolution_percentage = 100
scene.render.resolution_x = 720
scene.render.resolution_y = 600
scene.render.filepath = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
bpy.ops.render.render(write_still=True)
