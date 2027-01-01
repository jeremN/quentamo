// Each morph layer is a Bevy entity. Allocate once and update only its gain during edits.
use bevy_ecs::prelude::*;
use std::cell::RefCell;
#[derive(Component)]
struct Layer {
    gain: f32,
    delta: Vec<f32>,
}
#[derive(Default)]
struct Sculpt {
    world: World,
    layers: Vec<Entity>,
    output: Vec<f32>,
}
thread_local! { static STUDIO:RefCell<Sculpt>=RefCell::default(); }
#[no_mangle]
pub extern "C" fn add_layer(n: usize) -> *mut f32 {
    STUDIO.with_borrow_mut(|s| {
        s.output.resize(n, 0.);
        let mut delta = vec![0.; n];
        let p = delta.as_mut_ptr();
        let e = s.world.spawn(Layer { gain: 0., delta }).id();
        s.layers.push(e);
        p
    })
}
#[no_mangle]
pub extern "C" fn weight(i: usize, value: f32) {
    STUDIO.with_borrow_mut(|s| s.world.get_mut::<Layer>(s.layers[i]).unwrap().gain = value);
}
#[no_mangle]
pub extern "C" fn deform() -> *const f32 {
    STUDIO.with_borrow_mut(|s| {
        s.output.fill(0.);
        for l in s.world.query::<&Layer>().iter(&s.world) {
            if l.gain.abs() < 0.00001 {
                continue;
            }
            for (x, d) in s.output.iter_mut().zip(&l.delta) {
                *x += d * l.gain
            }
        }
        s.output.as_ptr()
    })
}
