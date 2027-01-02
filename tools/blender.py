"""blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- input.glb output.blend"""
import bpy,sys,os,json,struct
if not bpy.app.background:
    raise RuntimeError("Run this converter in a fresh Blender background process with -b")
source,dest=sys.argv[sys.argv.index('--')+1:]
# Vertex-coloured materials may retain Blender's grey viewport default.
# Read their linear tint from the source instead of using diffuse_color.
with open(source,'rb') as binary:
    binary.seek(12)
    length,kind=struct.unpack('<I4s',binary.read(8))
    assert kind==b'JSON'
    materials=json.loads(binary.read(length)).get('materials',[])
tints={m.get('name'):m.get('pbrMetallicRoughness',{}).get('baseColorFactor',[1,1,1,1])
       for m in materials}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(source),bone_heuristic='BLENDER',disable_bone_shape=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
print('Bones', len(rig.data.bones))
assert len(rig.data.bones)>=163
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    if o.data.shape_keys:
        name=o.active_material.name
        if name in bpy.data.objects and bpy.data.objects[name].type=='EMPTY':
            channel=bpy.data.objects[name]
            for prop in ('guides','sheen','hairline','fineHairs','refinedSkin'):
                if prop in channel:
                    o[prop]=channel[prop]
            channel.name=name+' channel'
        o.name=name
    print(o.name,len(o.data.vertices),len(o.vertex_groups))
    assert o.find_armature()==rig and o.data.uv_layers
    assert all(abs(sum(g.weight for g in v.groups)-1)<.01 for v in o.data.vertices)
    assert o.name=='Cornea' or (o.name=='Beard' and o.data.color_attributes) or any(n.type=='TEX_IMAGE' and n.image and n.image.size[0] for n in o.active_material.node_tree.nodes)
scene=bpy.context.scene
def points(frame):
    scene.frame_set(frame)
    ob=bpy.data.objects['Skin'].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [v.co.copy() for v in ob.data.vertices]
keys=bpy.data.objects['Skin'].data.shape_keys
assert keys and 'blinkLeft' in keys.key_blocks and 'smile' in keys.key_blocks
print('Skin controls',len(keys.key_blocks)-1)
if rig.animation_data and rig.animation_data.action:
    scene.frame_set(34)
    print('Blink',keys.key_blocks['blinkLeft'].value)
    assert keys.key_blocks['blinkLeft'].value>.5
    a,b=points(0),points(17)
    motion=max((v-w).length for v,w in zip(a,b))
    print('Motion',motion)
    assert motion>.001
    if 'Walk' in rig.animation_data.action.name:
        from math import cos,pi
        for sign,side in [(1,'L'),(-1,'R')]:
            heights=[]
            for frame in range(97):
                scene.frame_set(frame)
                if sign*cos(2*pi*frame/24)<0:
                    foot=rig.pose.bones['foot.'+side]
                    heights.append((rig.matrix_world @ foot.head).z)
            error=max(heights)-min(heights)
            print('Stance height drift',side,error)
            assert error<.002

scene.frame_start=0
showcase=bool(rig.animation_data and rig.animation_data.action and 'Showcase' in rig.animation_data.action.name)
scene.frame_end=288 if showcase else 96
if showcase:
    for frame,label in [(0,'Idle'),(96,'Wave'),(192,'Walk')]:
        scene.timeline_markers.new(label,frame=frame)
scene.frame_set(0)
# Keep attached facial details synchronized when editing shape keys in Blender.
for name in ['Brows','Lashes','Beard']:
    if name not in bpy.data.objects: continue
    key_data=bpy.data.objects[name].data.shape_keys
    if not key_data: continue
    key_data.animation_data_clear()
    for block in list(key_data.key_blocks)[1:]:
        assert block.name in keys.key_blocks
        driver=block.driver_add('value').driver
        driver.type='AVERAGE'
        var=driver.variables.new()
        var.type='SINGLE_PROP'
        var.targets[0].id_type='KEY'
        var.targets[0].id=keys
        var.targets[0].data_path=keys.key_blocks[block.name].path_from_id('value')
scene.frame_set(34)
lash=bpy.data.objects['Lashes'].data.shape_keys
if lash and 'blinkLeft' in lash.key_blocks:
    assert abs(lash.key_blocks['blinkLeft'].value-keys.key_blocks['blinkLeft'].value)<.001
scene.frame_set(0)
outfit=bpy.data.objects['Outfit']
blocks=outfit.data.shape_keys.key_blocks
if 'Hem' in blocks:
    blocks['Hem'].slider_min=-1
    # Use the authored hem region for a soft pin gradient. Keep the lightweight
    # exported animation active unless the animator explicitly opts into cloth.
    pin=outfit.vertex_groups.new(name='Jacket pins')
    free=0
    for v in outfit.data.vertices:
        displacement=(blocks['Hem'].data[v.index].co-v.co).length
        weight=max(0,min(1,1.3-displacement*50))
        pin.add([v.index],weight,'REPLACE')
        if weight<.5: free+=1
    print('Free hem vertices',free)
    cloth=outfit.modifiers.new('Jacket simulation (optional)','CLOTH')
    cloth.show_viewport=cloth.show_render=False
    cloth.settings.vertex_group_mass=pin.name
    cloth.settings.quality=6
    cloth.settings.mass=.24
    cloth.settings.use_dynamic_mesh=True
    cloth.settings.effector_weights.gravity=.25
    cloth.point_cache.frame_start=1
    cloth.point_cache.frame_end=scene.frame_end
    cloth.collision_settings.use_self_collision=False
    cloth.collision_settings.distance_min=.004

# Keep the imported animation intact until an animator raises IK influence.
controls=bpy.data.collections.new("IK targets")
scene.collection.children.link(controls)
for side in ('L','R'):
    for limb,end in [('arm','wrist'),('leg','foot')]:
        owner=rig.pose.bones['lower'+limb+'02.'+side]
        effector=rig.pose.bones[end+'.'+side]
        target=bpy.data.objects.new('IK_'+end+'.'+side,None)
        controls.objects.link(target)
        target.empty_display_type='CUBE'
        target.empty_display_size=.055
        target.show_in_front=True
        target.location=rig.matrix_world @ effector.head
        ik=owner.constraints.new('IK')
        ik.name='Forma IK'
        ik.influence=0
        ik.chain_count=4
        ik.use_stretch=False
        ik.target=target
        # Test the actual evaluated armature before saving it in FK mode.
        before=effector.head.copy()
        target.location.y-=.10
        ik.influence=1
        bpy.context.view_layer.update()
        change=(effector.head-before).length
        print(target.name,'IK displacement',change)
        assert change>.005
        ik.influence=0
        target.location.y+=.10
        bpy.context.view_layer.update()
rig.show_in_front=False
rig.data.display_type='STICK'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=rig
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='TEXTURE'
        space.overlay.show_overlays=False
        space.region_3d.view_distance=3
        space.region_3d.view_location=(0,0,.92)
        space.region_3d.view_rotation=(.696,.696,0.12,0.12)
        space.clip_start=.01
# Keep the sample immediately renderable without external environment maps.
from mathutils import Vector
eye=rig.matrix_world @ rig.pose.bones['eye.L'].head
target = Vector((0,0,eye.z-.075))
def aim(o):
    o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
studio=bpy.data.collections.new("Portrait studio")
scene.collection.children.link(studio)
def place(data, location):
    obj=bpy.data.objects.new(data.name,data)
    studio.objects.link(obj)
    obj.location=location
    aim(obj)
    return obj
cam=place(bpy.data.cameras.new('Portrait'),(.47,-1.34,target.z+.10))
cam.data.lens=80
scene.camera=cam
for name,pos,energy,color,size in [('Key',(-1,-1.3,2.4),65,(1,.84,.72),1.0),('Fill',(1.5,-1,1.9),36,(.6,.79,1),1.2),('Edge',(.6,1,2.2),95,(1,.85,.67),.65)]:
    light=bpy.data.lights.new(name,'AREA')
    light.energy,light.color,light.size=energy,color,size
    place(light,pos)
# Small catchlight near the lens for the wet corneal surface.
catch=bpy.data.lights.new("Eye light","AREA")
catch.energy,catch.size=1.6,.105
place(catch,(-.23,-.76,eye.z+.18))
wide=place(bpy.data.cameras.new('Full body'),(.65,-3.85,1.17))
wide.rotation_euler=(Vector((0,0,eye.z*.55))-wide.location).to_track_quat('-Z','Y').to_euler()
wide.data.lens=53
if showcase:
    scene.camera=wide
    scene.timeline_markers['Idle'].camera=cam
    scene.timeline_markers['Wave'].camera=wide
    scene.timeline_markers['Walk'].camera=wide
    scene.frame_set(0)
elif rig.animation_data and rig.animation_data.action and 'Curl' in rig.animation_data.action.name:
    scale=eye.z/1.7
    target=Vector((0,-.08*scale,eye.z*.81))
    scene.camera=place(bpy.data.cameras.new('Upper body'),target+Vector((1,-2.1,.14))*scale)
    scene.camera.data.lens=60
    scene.timeline_markers.new('Peak contraction',frame=48)
    scene.frame_set(48)
    # Follow the middle knuckle without inheriting the wrist rotation.
    knuckle='finger3-1.L'
    span=(rig.data.bones[knuckle].head_local-rig.data.bones['wrist.L'].head_local).length
    offset=Vector((2,-4.7,.8))*span
    hand=place(bpy.data.cameras.new('Hand detail'),offset)
    hand.rotation_euler=(-offset).to_track_quat('-Z','Y').to_euler()
    hand.data.lens=72
    hand.data.clip_start=.01
    follow=hand.constraints.new('COPY_LOCATION')
    follow.target=rig
    follow.subtarget=knuckle
    follow.use_offset=True
if 'Hair' in bpy.data.objects:
    hair=next(n for n in bpy.data.objects['Hair'].active_material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    hair.inputs['Anisotropic'].default_value=.5
    hair.inputs['Specular IOR Level'].default_value=.095
# The GLB carries skinned tapered ribbons. For Cycles use their centrelines
# to seed editable hair curves with coherent neighbouring strands.
for ribbon in ('Fibres','Beard'):
    if ribbon not in bpy.data.objects: continue
    facial = ribbon == 'Beard'
    steps = 3 if facial else 9
    import numpy as np
    fibres=bpy.data.objects[ribbon]
    mesh=fibres.data
    count=len(mesh.vertices)//(2*steps)
    assert len(mesh.vertices)==count*2*steps
    coords=np.empty(len(mesh.vertices)*3,dtype=np.float32)
    mesh.vertices.foreach_get('co',coords)
    pairs=coords.reshape(count,steps,2,3)
    spine=pairs.mean(axis=2)
    span=pairs[:,:,1]-pairs[:,:,0]
    assert np.linalg.norm(span,axis=-1).max()<.003
    rng=np.random.default_rng(815)
    children=3 if facial else 7
    u=np.linspace(0,1,steps)[None,None,:,None]
    offset=rng.uniform(-1.25,1.25,(count,children,1,1))
    noise=rng.normal(size=(count,children,1,3))
    phase=rng.uniform(0,6.28,(count,children,1,1))
    paths=spine[:,None]+span[:,None]*offset
    paths+=(.00013*u if facial else .00036*(.4+u))*noise*np.sin(5*u+phase)
    fringe=int(fibres.get("hairline",0))
    if 0 < fringe <= count:
        # Keep child roots close to the skin, allowing more separation at the tip.
        guide=spine[-fringe:,None]
        paths[-fringe:]=guide+(paths[-fringe:]-guide)*(.12+.88*u)
    curves=bpy.data.hair_curves.new('Combed strands')
    curves.add_curves([steps]*(count*children))
    curves.attributes['position'].data.foreach_set('vector',paths.astype(np.float32).ravel())
    radius=curves.attributes.new('radius','FLOAT','POINT')
    widths=rng.uniform(.000035,.000068,(count,children,1,1))*(1-.88*u**2)
    # Finer, shorter transition strands along the swept hairline.
    if 0 < fringe <= count:
        # Read actual widths from the exported guide pairs, including the fine hairs.
        guide_width=np.linalg.norm(span[-fringe:,0],axis=1)
        widths[-fringe:] *= np.clip(guide_width/.00034,.20,.52)[:,None,None,None]
        eye_right=rig.matrix_world @ rig.pose.bones['eye.R'].head
        span_eye=(eye-eye_right).length*.5
        focus=eye.lerp(eye_right,.125)+Vector((0,.35,1.9))*span_eye
        offset=Vector((.26,-1,.22))*span_eye*9.6
        detail=place(bpy.data.cameras.new("Hairline detail"),focus+offset)
        detail.rotation_euler=(-offset).to_track_quat('-Z','Y').to_euler()
        detail.data.lens=64
        detail.data.clip_start=.01
    radius.data.foreach_set('value',widths.astype(np.float32).ravel())
    strands=bpy.data.objects.new('Beard groom' if facial else 'Groom',curves)
    scene.collection.objects.link(strands)
    rig.data.pose_position='REST'
    strands.parent=rig
    strands.parent_type='BONE'
    strands.parent_bone='head'
    bpy.context.view_layer.update()
    strands.matrix_world=fibres.matrix_world.copy()
    bpy.context.view_layer.update()
    rig.data.pose_position='POSE'
    bpy.context.view_layer.update()
    # Sample the evaluated GLB ribbon in Groom space. This includes bone
    # deformation, animated shape keys and manual poses made in Blender.
    if facial or (mesh.shape_keys and 'TailLeft' in mesh.shape_keys.key_blocks):
        binding='Facial dynamics' if facial else 'Tail dynamics'
        graph=bpy.data.node_groups.new(binding,'GeometryNodeTree')
        graph.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
        graph.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
        mod=strands.modifiers.new(binding,'NODES')
        mod.node_group=graph
        def node(kind,x,y):
            item=graph.nodes.new(kind)
            item.location=(x,y)
            return item
        link=graph.links.new
        source=node('NodeGroupInput',-40,460)
        info=node('GeometryNodeObjectInfo',-980,280)
        info.transform_space='RELATIVE'
        info.inputs['Object'].default_value=fibres
        position=node('GeometryNodeInputPosition',-980,-10)
        ids=np.repeat(np.arange(count*steps,dtype=np.int32).reshape(count,1,steps),children,axis=1).ravel()*2
        midpoint=node('ShaderNodeVectorMath',-160,140)
        midpoint.operation='ADD'
        for side in range(2):
            key='Ribbon edge '+str(side)
            attr=curves.attributes.new(key,'INT','POINT')
            attr.data.foreach_set('value',ids+side)
            index=node('GeometryNodeInputNamedAttribute',-760,-80-side*300)
            index.data_type='INT'
            index.inputs['Name'].default_value=key
            sample=node('GeometryNodeSampleIndex',-500,210-side*360)
            sample.data_type='FLOAT_VECTOR'
            sample.domain='POINT'
            link(info.outputs['Geometry'],sample.inputs['Geometry'])
            link(position.outputs['Position'],sample.inputs['Value'])
            link(index.outputs['Attribute'],sample.inputs['Index'])
            link(sample.outputs['Value'],midpoint.inputs[side])
        half=node('ShaderNodeVectorMath',40,140)
        half.operation='SCALE'
        half.inputs['Scale'].default_value=.5
        link(midpoint.outputs['Vector'],half.inputs[0])
        rest=curves.attributes.new('Rest guide','FLOAT_VECTOR','POINT')
        rest.data.foreach_set('vector',np.repeat(spine[:,None],children,axis=1).ravel())
        base=node('GeometryNodeInputNamedAttribute',40,-120)
        base.data_type='FLOAT_VECTOR'
        base.inputs['Name'].default_value='Rest guide'
        delta=node('ShaderNodeVectorMath',260,140)
        delta.operation='SUBTRACT'
        link(half.outputs['Vector'],delta.inputs[0])
        link(base.outputs['Attribute'],delta.inputs[1])
        move=node('GeometryNodeSetPosition',490,440)
        link(source.outputs['Geometry'],move.inputs['Geometry'])
        link(delta.outputs['Vector'],move.inputs['Offset'])
        link(move.outputs['Geometry'],node('NodeGroupOutput',720,440).inputs['Geometry'])
    # Leave the original skinned ribbons available for game export.
    fibres.hide_render=True
    fibres.hide_set(True)
    material=bpy.data.materials.new('Beard fibres' if facial else 'Hair fibres')
    material.use_nodes=True
    nodes=material.node_tree.nodes
    surface=nodes.new('ShaderNodeBsdfHairPrincipled')
    surface.parametrization='COLOR'
    tint=tints.get(ribbon,fibres.active_material.diffuse_color)
    if facial:
        # The beard tint is already a hair colour. Scalp tint modulates a dark texture.
        tint=tuple(c*18 for c in tint[:3])
    surface.inputs['Color'].default_value=tuple(max(.008,c*.045) for c in tint[:3])+(1,)
    sheen=fibres.get('sheen', 64)/100
    surface.inputs['Roughness'].default_value=.56-.17*sheen
    surface.inputs['Radial Roughness'].default_value=.59-.24*sheen
    surface.inputs['IOR'].default_value=1.28
    # Keep a pigmented diffuse lobe under the glancing specular highlight.
    pigment=nodes.new('ShaderNodeBsdfDiffuse')
    pigment.inputs['Color'].default_value=tuple(max(.004,c*.026) for c in tint[:3])+(1,)
    pigment.inputs['Roughness'].default_value=.65
    if fringe:
        # Modulate both pigment lobes coherently along each native curve.
        info=nodes.new('ShaderNodeHairInfo')
        info.location=(-840,280)
        variation=nodes.new('ShaderNodeMath')
        variation.operation='MULTIPLY_ADD'
        variation.inputs[1].default_value=.65
        variation.inputs[2].default_value=.56
        variation.location=(-620,280)
        tone=nodes.new('ShaderNodeMath')
        tone.name='Root to tip'
        tone.operation='MULTIPLY_ADD'
        tone.inputs[1].default_value=.36
        tone.location=(-410,190)
        link=material.node_tree.links.new
        link(info.outputs['Random'],variation.inputs[0])
        link(info.outputs['Intercept'],tone.inputs[0])
        link(variation.outputs[0],tone.inputs[2])
        for i,shader in enumerate((surface,pigment)):
            scale=nodes.new('ShaderNodeVectorMath')
            scale.operation='SCALE'
            scale.inputs[0].default_value=shader.inputs['Color'].default_value[:3]
            scale.location=(-210,260-i*240)
            link(tone.outputs[0],scale.inputs['Scale'])
            link(scale.outputs[0],shader.inputs['Color'])
    mix=nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value=.12+.14*sheen
    material.node_tree.links.new(pigment.outputs[0],mix.inputs[1])
    material.node_tree.links.new(surface.outputs[0],mix.inputs[2])
    material.node_tree.links.new(mix.outputs[0],nodes.get('Material Output').inputs[0])
    curves.materials.append(material)
    print(ribbon,'native curves',len(curves.curves))

# Keep the iris under a Fresnel-weighted transparent surface. A transparent
# branch transmits light to the painted iris without a second refraction.
if 'Cornea' in bpy.data.objects:
    lens=bpy.data.objects['Cornea']
    mat=lens.active_material
    tree=mat.node_tree
    tree.nodes.clear()
    def optical_node(kind,x,y):
        node=tree.nodes.new('ShaderNode'+kind)
        node.location=(x,y)
        return node
    out=optical_node('OutputMaterial',440,0)
    fresnel=optical_node('Fresnel',-300,200)
    fresnel.inputs['IOR'].default_value=1.376
    trans=optical_node('BsdfTransparent',-300,0)
    gloss=optical_node('BsdfAnisotropic',-300,-120)
    gloss.inputs['Roughness'].default_value=.06
    mix=optical_node('MixShader',150,0)
    for i,source in enumerate((fresnel,trans,gloss)):
        tree.links.new(source.outputs[0],mix.inputs[i])
    tree.links.new(mix.outputs[0],out.inputs[0])
    lens.visible_shadow=False
    mat.diffuse_color=(.04,.04,.04,.08)
    for name in ('Skin','Eyes','Cornea'):
        obj=bpy.data.objects[name]
        smooth=obj.modifiers.new('Portrait surface','SUBSURF')
        smooth.levels=0
        smooth.quality=2
        smooth.use_limit_surface=False
        # Fine GLBs already carry one level of curved skin triangles.
        smooth.render_levels=1 if obj.get('refinedSkin') else 2
        smooth.boundary_smooth='PRESERVE_CORNERS'
        smooth.uv_smooth='PRESERVE_BOUNDARIES'
        obj.data.polygons.foreach_set("use_smooth",[True]*len(obj.data.polygons))

scene.world=bpy.data.worlds.new("Slate")
scene.world.color=(.11,.13,.18)
scene.render.engine='CYCLES'
scene.cycles.use_denoising=False
scene.cycles.samples=96
scene.cycles.sample_clamp_indirect=3.0
scene.cycles.sample_clamp_direct=8.0
scene.render.resolution_x=scene.render.resolution_y=1000
skin=bpy.data.objects['Skin'].active_material
shader=next(n for n in skin.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
shader.inputs['Subsurface Weight'].default_value=.28
shader.inputs['Subsurface Scale'].default_value=.00135
shader.inputs['Subsurface Radius'].default_value=(1,.44,.25)
def regional_skin(material, principled):
    # The glTF importer preserves custom VEC3 data on the mesh. Keep
    # the uniform setup above for older exports without this attribute.
    if "_DERMIS" not in bpy.data.objects["Skin"].data.attributes:
        return
    tree = material.node_tree
    def node(kind, label, x, y):
        n = tree.nodes.new("ShaderNode"+kind)
        n.name = n.label = label
        n.location = (x, y)
        return n

    link = tree.links.new
    field = node("Attribute", "Dermis", -1680, 650)
    field.attribute_name = "_DERMIS"
    parts = node("SeparateXYZ", "Tissue profile", -1420, 650)
    link(field.outputs["Vector"], parts.inputs[0])
    # Reddening (Z) is already in COLOR_0. Let Cycles trace scattering
    # through ears and fingers with a longer mean free path at thin vertices.
    weight = node("Math", "Regional diffusion", -1140, 750)
    weight.operation = 'MULTIPLY_ADD'
    weight.use_clamp = True
    weight.inputs[1].default_value = 1.65
    link(parts.outputs[1],weight.inputs[0])
    link(parts.outputs[0],weight.inputs[2])
    link(weight.outputs[0],principled.inputs["Subsurface Weight"])
    radius = node("Math", "Tissue scattering distance", -1140, 510)
    radius.operation = 'MULTIPLY_ADD'
    radius.inputs[1].default_value = .018
    radius.inputs[2].default_value = .00135
    link(parts.outputs[1],radius.inputs[0])
    link(radius.outputs[0],principled.inputs["Subsurface Scale"])
    principled.subsurface_method = 'RANDOM_WALK'
    print("Regional subsurface scattering",field.attribute_name)

regional_skin(skin, shader)

def expression_material(material, principled, shape_keys):
    """Reuse the glTF animation channels for the Cycles wrinkle field."""
    tree = material.node_tree
    def node(kind, label, x, y):
        n = tree.nodes.new("ShaderNode"+kind)
        n.name = n.label = label
        n.location = (x, y)
        return n

    link = tree.links.new
    def driven(socket, name):
        driver = socket.driver_add("default_value").driver
        driver.type = 'AVERAGE'
        var = driver.variables.new()
        var.type = 'SINGLE_PROP'
        target = var.targets[0]
        target.id_type = 'KEY'
        target.id = shape_keys
        target.data_path = shape_keys.key_blocks[name].path_from_id("value")

    # Blender's glTF importer inverts V. Transform back into the original
    # facial island, then crop the same 0.2 by 0.2 patch as the studio.
    uv = node("TexCoord","Face UV",-1780,-1320)
    mapping = node("Mapping","Expression UV",-1560,-1320)
    mapping.inputs["Scale"].default_value = (5,-5,1)
    mapping.inputs["Location"].default_value = (-3.73,3.08415,0)
    link(uv.outputs["UV"],mapping.inputs["Vector"])
    atlas = node("TexImage","Expression height",-1280,-1080)
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "expression-height.png")
    atlas.image = bpy.data.images.load(path)
    atlas.image.colorspace_settings.name = "Non-Color"
    atlas.extension = 'EXTEND'
    link(mapping.outputs[0],atlas.inputs[0])
    split = node("SeparateXYZ","Face coordinates",-1270,-1500)
    link(mapping.outputs[0],split.inputs[0])
    side = node("Math","Left side",-1070,-1500)
    side.operation = 'GREATER_THAN'
    side.inputs[1].default_value = .5
    link(split.outputs[1],side.inputs[0])
    smile = node("Mix","Smile folds",-860,-1500)
    smile.data_type = 'FLOAT'
    link(side.outputs[0],smile.inputs[0])
    driven(smile.inputs[2],"smileFoldR")
    driven(smile.inputs[3],"smileFoldL")
    weights = node("CombineXYZ","Expression weights",-610,-1370)
    driven(weights.inputs[0],"foreheadFold")
    driven(weights.inputs[1],"crowFeet")
    link(smile.outputs[0],weights.inputs[2])
    center = node("VectorMath","Neutral height",-870,-1080)
    center.operation = 'SUBTRACT'
    center.inputs[1].default_value = (128/255,)*3
    link(atlas.outputs[0],center.inputs[0])
    dot = node("VectorMath","Active folds",-400,-1160)
    dot.operation = 'DOT_PRODUCT'
    link(center.outputs[0],dot.inputs[0])
    link(weights.outputs[0],dot.inputs[1])
    bump = node("Bump","Expression relief",-170,-1160)
    bump.inputs["Distance"].default_value = .00068
    link(dot.outputs["Value"],bump.inputs["Height"])
    base_normal = principled.inputs["Normal"]
    if base_normal.is_linked:
        link(base_normal.links[0].from_socket,bump.inputs["Normal"])
    link(bump.outputs["Normal"],base_normal)

if all(k in keys.key_blocks for k in ("foreheadFold","crowFeet","smileFoldL","smileFoldR")):
    expression_material(skin, shader, keys)

bpy.ops.file.pack_all()
assert all(n.image.packed_file for mat in bpy.data.materials if mat.use_nodes for n in mat.node_tree.nodes if n.type=='TEX_IMAGE')

bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(dest))
