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

// Periodic muscle response at 120 Hz. Warm up on the preceding loop so seeking
// and offline sampling produce the same weights as continuous playback.
const STEPS: usize = 480;
thread_local! {
    static SIGNAL: RefCell<[[f32; STEPS]; 2]> = const { RefCell::new([[0.; STEPS]; 2]) };
}

#[no_mangle]
pub extern "C" fn excitation() -> *mut f32 {
    SIGNAL.with_borrow_mut(|s| s[0].as_mut_ptr())
}

fn integrate(input: &[f32; STEPS], output: &mut [f32; STEPS]) {
    let (mut activation, mut radius, mut velocity) = (0_f32, 0_f32, 0_f32);
    let dt: f32 = 1. / 120.;
    for i in (0..STEPS).cycle().take(STEPS * 2) {
        let drive = input[i].clamp(0., 1.);
        let tau = if drive > activation { 0.027 } else { 0.073 };
        activation += (drive - activation) * (1. - (-dt / tau).exp());
        // Shortening by up to 28% at constant cylindrical volume gives
        // r/r0 = sqrt(L0/L). Normalize to the maximum authored bulge.
        let goal = ((1. - 0.28 * activation).sqrt().recip() - 1.) / (0.72_f32.sqrt().recip() - 1.);
        let acceleration = 2304. * (goal - radius) - 66. * velocity;
        velocity += dt * acceleration;
        radius += dt * velocity;
        output[i] = radius.clamp(0., 1.);
    }
}
#[no_mangle]
pub extern "C" fn response() -> *const f32 {
    SIGNAL.with_borrow_mut(|s| {
        let [input, output] = s;
        integrate(input, output);
        output.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stable_and_delayed() {
        let mut output = [0.; STEPS];
        let mut input = [1.; STEPS];
        integrate(&input, &mut output);
        assert!(output.iter().all(|v| (*v - 1.).abs() < 1e-4));
        input[120..].fill(0.);
        integrate(&input, &mut output);
        assert!(output[0] < 0.1 && output[119] > 0.99 && output[122] > 0.8 && output[479] < 0.001);
    }
}
