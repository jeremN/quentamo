import { setupWrinkles } from "./wrinkles.js";
import { setupOptics } from "./surface.js";
import { base, presets } from "./presets.js";
import {
  neutral,
  bodyAnatomy,
  facialAnatomy,
  measurements,
} from "./anatomy.js";
import { defaults, expressionRows } from "./performance.js";
import "@fontsource-variable/inter";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createIcons,
  Undo2,
  Redo2,
  FolderOpen,
  Save,
  Download,
  Dices,
  LayoutGrid,
  ScanFace,
  PersonStanding,
  BicepsFlexed,
  Hand,
  Focus,
  Box,
  Bone,
  SunMedium,
  Columns2,
  Mouse,
  Play,
  Pause,
  RotateCcw,
} from "lucide";
import { initialize } from "./engine.js";
const $ = (id) => document.getElementById(id);
const icons = {
  Undo2,
  Redo2,
  FolderOpen,
  Save,
  Download,
  Dices,
  LayoutGrid,
  ScanFace,
  PersonStanding,
  BicepsFlexed,
  Hand,
  Focus,
  Box,
  Bone,
  SunMedium,
  Columns2,
  Mouse,
  Play,
  Pause,
  RotateCcw,
};
function drawIcons() {
  document
    .querySelectorAll("i[data-lucide]")
    .forEach(
      (i) =>
        (i.dataset.lucide = i.dataset.lucide
          .replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())
          .slice(1)),
    );
  createIcons({ icons });
}
for (const el of document.querySelectorAll("button,.help"))
  el.innerHTML = el.innerHTML.replace(/\[(\w+)\]/g, '<i data-lucide="$1"></i>');
drawIcons();
const panels = {
  Face: [
    [
      "Eyelids",
      ["upperArch", "Upper arch"],
      ["lowerArc", "Lower arc"],
      ["lidPeak", "Arch bias", -100, 100, "Inner", "Outer"],
    ],
    ["Art direction", ["style", "Stylization", 0, 100, "Natural", "Stylized"]],
    [
      "Structure",
      ["form", "Base blend"],
      ["width", "Face width"],
      ["length", "Face length"],
      ["square", "Jaw angle"],
      ["jaw", "Chin width"],
      ["chin", "Chin length"],
    ],
    [
      "Cheeks & eyes",
      ["cheek", "Cheekbones"],
      ["full", "Cheek volume"],
      ["eyes", "Eye size"],
      ["brow", "Brow angle"],
    ],
    [
      "Nose & mouth",
      ["nose", "Nose width"],
      ["bridge", "Projection"],
      ["mouth", "Mouth width"],
      ["lips", "Lip height"],
    ],
    facialAnatomy,
  ],
  Body: [
    [
      "Proportions",
      ["frame", "Build", 0, 100, "Feminine", "Masculine"],
      ["height", "Height · cm", 150, 205],
      ["age", "Maturity", 0, 100],
      ["mass", "Body mass", -70, 75],
      ["muscle", "Muscle", 0, 85],
      ["glide", "Skin glide", 0, 100],
      ["shoulder", "Torso taper", -75, 75],
    ],
    ...bodyAnatomy,
  ],
  Look: [
    [
      "Complexion",
      [
        "skin",
        "Skin texture",
        ["Porcelain", "Sand", "Umber", "Espresso", "Honey", "Weathered"],
      ],
      ["tone", "Skin tint", "color"],
      ["skinMesh", "Skin mesh", { base: "Standard", fine: "Fine · 4×" }],
      ["surfaceQuality", "Skin detail", { standard: "2K", portrait: "4K" }],
      ["pores", "Microrelief", 0, 100],
      ["gloss", "Skin sheen", 0, 100],
      ["diffusion", "Skin diffusion", 0, 100],
      ["translucency", "Thin skin transmission", 0, 100],
      ["perfusion", "Blood tint", 0, 100],
      ["flush", "Cheek warmth", 0, 100],
      ["freckles", "Freckles", 0, 100],
      [
        "iris",
        "Iris",
        { green: "Green", brown: "Brown", deepblue: "Blue", grey: "Grey" },
      ],
      ["pupil", "Pupil size", 0, 100],
      ["limbus", "Limbal ring", 0, 100],
    ],
    [
      "Facial hair",
      ["beard", "Beard density", 0, 100],
      ["moustache", "Moustache", 0, 100],
      ["beardLength", "Length", 0, 100],
      ["beardTint", "Beard tint", "color"],
      ["stubble", "Beard shadow", 0, 100],
    ],
    [
      "Hair",
      [
        "hair",
        "Style",
        {
          short04: "Swept",
          short02: "Crop",
          afro01: "Curls",
          bob01: "Bob",
          ponytail01: "Ponytail",
          braid01: "Braid",
          none: "Shaved",
        },
      ],
      ["brows", "Eyebrows", { eyebrow001: "Classic", eyebrow005: "Arched" }],
      ["hairTint", "Hair tint", "color"],
      ["strandSheen", "Fibre sheen", 0, 100],
      ["fibres", "Strand density", 0, 100],
      ["hairline", "Hairline · Swept", 0, 100],
      ["hairSoftness", "Hairline softness", 0, 100],
      ["volume", "Lift", 0, 100],
      ["flyaways", "Flyaways", 0, 100],
      ["sway", "Tail motion", 0, 100],
      ["contact", "Garment clearance", 0, 100],
    ],
    [
      "Wardrobe",
      [
        "outfit",
        "Clothes",
        {
          male_casualsuit05: "Field jacket",
          male_casualsuit01: "Casual",
          male_elegantsuit01: "Suit",
          male_casualsuit06: "T-shirt",
        },
      ],
      ["fabric", "Fabric tint", "color"],
    ],
  ],
  Act: expressionRows,
  Pose: [
    [
      "Performance",
      [
        "motion",
        "Clip",
        {
          Idle: "Idle",
          Walk: "Walk in place",
          Wave: "Wave",
          Curl: "Biceps curl",
        },
      ],
      ["secondary", "Hem motion", 0, 100],
      ["effort", "Muscle tension", 0, 100],
      ["jointVolume", "Joint volume", 0, 100],
      ["response", "Muscle response", 0, 100],
    ],
    [
      "Head",
      ["turn", "Turn", -85, 85],
      ["nod", "Nod", -50, 50],
      ["tilt", "Tilt", -50, 50],
    ],
    [
      "Upper body",
      ["twist", "Twist", -60, 60],
      ["arms", "Lower arms", -55, 48],
      ["bend", "Elbow bend", 0, 100],
      ["shoulderLift", "Clavicle lift", 0, 100],
    ],
    [
      "Hands",
      ["knuckles", "Knuckle relief", 0, 100],
      ["grip", "Finger curl", 0, 100],
      ["spread", "Finger spread", -50, 100],
      ["thumb", "Thumb opposition", -100, 100],
    ],
    ["Legs", ["stride", "Stride"], ["knee", "Bend knees", 0, 95]],
  ],
};
let p = { ...base },
  tab = "Face",
  current,
  build,
  version = 0,
  helper,
  view = "face",
  playing = false,
  wire = false,
  bones = false,
  lighting = 0,
  dirty = true;
let history = [p],
  at = 0;
function commit() {
  history.splice(at + 1);
  history.push({ ...p });
  at++;
  sync();
}
function sync() {
  $("play").lastChild.textContent = " " + p.motion;
  $("undo").disabled = !at;
  $("redo").disabled = at === history.length - 1;
  $("name").textContent = p.name;
  document
    .querySelectorAll("#presets button")
    .forEach((b) => b.classList.toggle("active", b.title === p.name));
}
function choose(next, record = true) {
  p = { ...next };
  if (record) commit();
  fields();
  sync();
  update(true);
}
$("undo").onclick = () => choose(history[--at], false);
$("redo").onclick = () => choose(history[++at], false);
$("reset").onclick = () =>
  choose(presets.find((x) => x.name === p.name) || base);
$("random").onclick = () => {
  const r = { ...p };
  for (const k of [
    "jaw",
    "nose",
    "mouth",
    "lips",
    "eyes",
    "cheek",
    "form",
    "width",
    "square",
    "brow",
    "full",
    "bridge",
  ])
    r[k] = Math.round(Math.random() * 130 - 65);
  choose(r);
};
presets.forEach((v, i) => {
  const b = document.createElement("button");
  b.title = v.name;
  b.innerHTML = '<img alt="" src="./preset' + i + '.jpg">' + v.name;
  b.onclick = () => choose(v);
  $("presets").append(b);
});
for (const k in panels) {
  const b = document.createElement("button");
  b.textContent = k;
  b.onclick = () => {
    tab = k;
    fields();
    $("fields").scrollTop = 0;
    if (k === "Act" && !isDetail(view)) setView("face");
    if (k === "Pose" && view !== "flexView" && view !== "handView")
      setView(p.motion === "Curl" ? "flexView" : "body");
    if (k === "Body" || (k === "Face" && !isDetail(view)))
      setView(k.toLowerCase());
  };
  $("tabs").append(b);
}
function readout() {
  const box = $("readout");
  if (!box || !current) return;
  box.innerHTML =
    "<h3>Rest measurements</h3>" +
    Object.entries(measurements(current.rig))
      .map(([k, v]) => '<p class="row">' + k + "<output>" + v + "</output></p>")
      .join("");
}
function fields() {
  document
    .querySelectorAll("#tabs button")
    .forEach((b) => b.classList.toggle("active", b.textContent === tab));
  $("fields").replaceChildren();
  for (const [section, ...rows] of panels[tab]) {
    const div = document.createElement("div");
    div.className = "section";
    div.innerHTML = "<h3>" + section + "</h3>";
    $("fields").append(div);
    if (section === "Hair" && p.hair !== "none") {
      const button = document.createElement("button");
      button.id = "hairView";
      button.textContent = "Inspect hairline";
      button.onclick = () => setView("hairView");
      div.prepend(button);
    }
    for (const [k, label, min = -100, max = 100, left, right] of rows) {
      if (["hairline", "hairSoftness"].includes(k) && p.hair !== "short04")
        continue;
      if (
        ["sway", "contact"].includes(k) &&
        !["ponytail01", "braid01"].includes(p.hair)
      )
        continue;
      const row = document.createElement("div");
      div.append(row);
      if (Array.isArray(min)) {
        row.innerHTML =
          '<div class="row">' + label + '</div><div class="swatches"></div>';
        [
          "#edb499",
          "#cc9174",
          "#89513f",
          "#59372a",
          "#dda481",
          "#b97c65",
        ].forEach((c, i) => {
          const b = document.createElement("button");
          b.title = min[i];
          b.style.background = c;
          b.classList.toggle("active", p.skin === i);
          b.onclick = () => choose({ ...p, skin: i });
          row.lastChild.append(b);
        });
        continue;
      }
      const inputId = k === "eyes" ? "eyeSize" : k;
      if (typeof min === "object" || min === "color") {
        row.innerHTML =
          '<label class="row">' +
          label +
          (min === "color"
            ? '<input type="color">'
            : "<select>" +
              Object.entries(min)
                .map(([v, s]) => '<option value="' + v + '">' + s + "</option>")
                .join("") +
              "</select>") +
          "</label>";
      } else
        row.innerHTML =
          '<div class="row"><label for="' +
          inputId +
          '">' +
          label +
          '</label><output></output></div><input id="' +
          inputId +
          '" type="range" min="' +
          min +
          '" max="' +
          max +
          '">' +
          (left
            ? '<div class="row ends">' +
              left +
              "<span>" +
              right +
              "</span></div>"
            : "");
      const input = row.querySelector("input,select");
      input.value = p[k];
      function paint() {
        if (input.type === "range") {
          row.querySelector("output").value = input.value;
          input.style.setProperty(
            "--v",
            ((input.value - min) * 100) / (max - min) + "%",
          );
        }
      }
      paint();
      input.oninput = () => {
        p = { ...p, [k]: input.type === "range" ? +input.value : input.value };
        paint();
        if (tab === "Pose" || tab === "Act") {
          dirty = true;
          if (k === "motion") {
            playLabel();
            setView(p.motion === "Curl" ? "flexView" : "body");
            clock = 0;
            startTime = performance.now();
          }
        } else update(k === "height");
      };
      input.onchange = () => {
        commit();
        if (k === "hair") fields();
      };
    }
  }
  if (tab === "Body") {
    $("fields").insertAdjacentHTML(
      "beforeend",
      '<div class="section" id="readout"></div>',
    );
    readout();
  }
}
fields();
sync();
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(29, 1, 0.01, 15),
  stage = $("stage");
let renderer, controls;
const key = new T.DirectionalLight("#fff0dd", 2.4),
  fill = new T.DirectionalLight("#b6d6ff", 1),
  rim = new T.DirectionalLight("#ffe3c8", 3.3),
  sky = new T.HemisphereLight("#fff7ee", "#d7bfd4", 0.95);
scene.add(key, fill, rim, sky, key.target);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.00015;
key.shadow.normalBias = 0.0015;
key.shadow.radius = 2;
key.shadow.camera.near = 0.1;
key.shadow.camera.far = 12;
function frameLight() {
  if (!current) return;
  const size = ["eyes", "lipsView", "face", "hairView"].includes(view)
    ? 0.46
    : 1.28;
  key.target.position.set(
    0,
    ["eyes", "lipsView", "face", "hairView"].includes(view)
      ? current.rig["eye.L"].origin.y - 0.08
      : p.height / 200,
    0,
  );
  Object.assign(key.shadow.camera, {
    left: -size,
    right: size,
    top: size,
    bottom: -size,
  });
  key.shadow.camera.updateProjectionMatrix();
}

key.position.set(-4, 3, 3);
fill.position.set(4, 1, 1);
const catchLight = new T.DirectionalLight("#f0f7ff", 0.45);
catchLight.position.set(-1.3, 1.35, 4);
scene.add(catchLight);
rim.position.set(2, 2, -3);
$("light").onclick = () => {
  lighting = (lighting + 1) % 3;
  key.position.x = lighting === 1 ? 4 : -4;
  key.color.set(["#fff0dd", "#ffb788", "#b9ceff"][lighting]);
  rim.color.set(["#ffe3c8", "#6aaaff", "#ff869b"][lighting]);
  sky.intensity = lighting === 0 ? 0.95 : 0.65;
  dirty = true;
};
function isDetail(v) {
  return v === "eyes" || v === "lipsView";
}
function detailFocus() {
  if (view === "hairView") {
    const head = current.rig.head;
    const eye = current.rig["eye.L"].origin;
    return head.bone.localToWorld(
      eye
        .clone()
        .addScaledVector(new T.Vector3(-0.25, 1.9, -0.35), eye.x)
        .sub(head.origin)
        .applyQuaternion(head.rot.clone().invert()),
    );
  }
  if (view === "handView")
    return current.rig["finger3-1.L"].bone
      .getWorldPosition(new T.Vector3())
      .lerp(
        current.rig["finger3-3.L"].bone.getWorldPosition(new T.Vector3()),
        0.34,
      );
  if (view === "lipsView") return current.mouthFocus();
  return current.rig["eye.L"].bone
    .getWorldPosition(new T.Vector3())
    .lerp(current.rig["eye.R"].bone.getWorldPosition(new T.Vector3()), 0.5);
}
function setView(v) {
  view = v;
  for (const k of [
    "face",
    "eyes",
    "lipsView",
    "body",
    "rear",
    "flexView",
    "handView",
  ])
    $(k).classList.toggle("active", k === v);
  if (!current) return;
  frameLight();
  const target = current.rig["eye.L"].origin;
  if (v === "hairView") {
    current.pose(p, scrubbing ? clock : null);
    const focus = detailFocus();
    controls.target.copy(focus);
    camera.position
      .copy(focus)
      .add(
        new T.Vector3(0.26, 0.22, 1).multiplyScalar(
          target.x * 9.6 * Math.max(1, 1.16 / camera.aspect),
        ),
      );
    controls.update();
    dirty = true;
    return;
  }
  if (v === "handView") {
    current.pose(p, scrubbing ? clock : null);
    const focus = detailFocus();
    controls.target.copy(focus);
    const span = current.rig["wrist.L"].origin.distanceTo(
      current.rig["finger3-1.L"].origin,
    );
    camera.position
      .copy(focus)
      .add(
        new T.Vector3(2, 0.8, 4.7).multiplyScalar(
          span * Math.max(1, 1.15 / camera.aspect),
        ),
      );
    controls.update();
    dirty = true;
    return;
  }
  if (isDetail(v)) {
    current.pose(p, scrubbing ? clock : null);
    const focus = detailFocus();
    controls.target.copy(focus);
    camera.position
      .copy(focus)
      .add(
        new T.Vector3(
          0,
          0,
          (v === "eyes" ? 0.205 : 0.158) * Math.max(1, 1.42 / camera.aspect),
        ),
      );
    controls.update();
    dirty = true;
    return;
  }
  if (v === "flexView") {
    const scale = p.height / 182;
    controls.target.set(
      0,
      current.rig["upperarm01.L"].origin.y - 0.095 * scale,
      0.08 * scale,
    );
    camera.position
      .copy(controls.target)
      .add(
        new T.Vector3(1, 0.14, 2.1).multiplyScalar(
          scale * Math.max(1, 1.15 / camera.aspect),
        ),
      );
    controls.update();
    dirty = true;
    return;
  }
  const rear = v === "rear",
    portrait = v === "face",
    h = p.height / 100;
  controls.target.set(
    0,
    rear
      ? target.y - 0.19
      : portrait
        ? target.y - 0.044
        : h * (p.motion === "Wave" ? 0.56 : 0.5),
    portrait ? target.z * 0.6 : 0,
  );
  const d = rear
    ? 1.65
    : portrait
      ? 0.975
      : ((p.motion === "Wave" ? 5.55 : 4.85) * h) / 1.82;
  camera.position
    .copy(controls.target)
    .add(
      new T.Vector3(rear ? 0.67 : portrait ? 0.44 : 0.16, 0.04, rear ? -1 : 1)
        .normalize()
        .multiplyScalar(
          d * Math.max(1, (portrait ? 0.72 : 0.69) / camera.aspect),
        ),
    );
  controls.update();
  dirty = true;
}
for (const v of [
  "face",
  "eyes",
  "lipsView",
  "body",
  "rear",
  "flexView",
  "handView",
])
  $(v).onclick = () => setView(v);
$("resetCam").onclick = () => setView(view);
$("wire").onclick = () => {
  wire = !wire;
  $("wire").classList.toggle("active", wire);
  dirty = true;
};
$("bones").onclick = () => {
  bones = !bones;
  $("bones").classList.toggle("active", bones);
  dirty = true;
};
let startTime = 0,
  clock = 0,
  scrubbing = false;
function playLabel() {
  $("play").classList.toggle("active", playing);
  $("play").innerHTML =
    '<i data-lucide="' + (playing ? "Pause" : "Play") + '"></i> ' + p.motion;
  drawIcons();
}
$("play").onclick = () => {
  playing = !playing;
  scrubbing = true;
  startTime = performance.now() - clock * 1000;
  playLabel();
  dirty = true;
};
$("timeline").oninput = (e) => {
  playing = false;
  scrubbing = true;
  clock = +e.target.value;
  playLabel();
  dirty = true;
};
$("rest").onclick = () => {
  playing = scrubbing = false;
  clock = 0;
  playLabel();
  dirty = true;
};
$("pin").onclick = () => {
  const on = $("pin").classList.toggle("active");
  if (on) {
    render();
    $("compare").firstChild.src = renderer.domElement.toDataURL();
  }
  $("compare").style.display = on ? "block" : "none";
  $("pin").querySelector("b").textContent = on
    ? "Clear reference"
    : "Pin reference";
};
function render() {
  if (!current) return;
  if (playing) clock = ((performance.now() - startTime) / 1000) % 4;
  $("timeline").value = clock;
  $("stamp").textContent = clock.toFixed(2) + " s";
  current.pose(p, scrubbing ? clock : null);
  if (isDetail(view) || view === "handView" || view === "hairView") {
    const shift = detailFocus().sub(controls.target);
    camera.position.add(shift);
    controls.target.add(shift);
  }
  helper.visible = bones;
  current.group.children
    .filter((x) => x.isMesh)
    .forEach((m) => {
      m.material.wireframe = wire;
    });
  current.setLighting(key, rim, camera);
  renderer.render(scene, camera);
  dirty = false;
}
function loop() {
  if (!gallery.open && (playing || dirty)) render();
  requestAnimationFrame(loop);
}
function resize() {
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  dirty = true;
}
async function update(reset) {
  if (!build) return;
  const rev = ++version;
  const next = await build(p);
  if (rev !== version) {
    next.dispose();
    return;
  }
  if (current) {
    scene.remove(current.group, helper);
    current.dispose();
    helper.dispose();
  }
  current = next;
  readout();
  helper = new T.SkeletonHelper(current.group);
  helper.material.depthTest = false;
  helper.renderOrder = 10;
  scene.add(current.group, helper);
  if (reset) setView(view);
  render();
  // WebGPU submits asynchronously. Signal readiness only after the new
  // character's first frame, without stalling continuous slider updates.
  if (reset && renderer.backend?.isWebGPUBackend) {
    await renderer.waitForGPU();
    if (rev !== version) return;
  }
  $("status").hidden = true;
  stage.dataset.model = p.name;
}
function save(data, ext) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = p.name + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$("save").onclick = () => save(JSON.stringify(p, null, 2), "json");
$("open").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  try {
    const next = {
      ...defaults,
      ...neutral,
      ...JSON.parse(await e.target.files[0].text()),
    };
    if (!presets.some((x) => x.name === next.name)) throw Error();
    for (const panel of Object.values(panels))
      for (const [, ...rows] of panel)
        for (const [k, , lo = -100, hi = 100] of rows) {
          const v = next[k];
          if (
            Array.isArray(lo)
              ? !Number.isInteger(v) || !lo[v]
              : typeof lo === "object"
                ? !Object.hasOwn(lo, v)
                : lo === "color"
                  ? !/^#[\da-f]{6}$/i.test(v)
                  : !Number.isFinite(v) || v < lo || v > hi
          )
            throw Error();
        }
    choose(next);
  } catch {
    alert("Choose a valid Forma character JSON.");
  }
  e.target.value = "";
};
$("anim").onchange = () => {
  $("reel").disabled = !$("anim").checked;
};
const dialog = document.querySelector("dialog");
$("export").onclick = () => dialog.showModal();
$("cancel").onclick = () => dialog.close();
$("download").onclick = async () => {
  const b = $("download");
  b.disabled = true;
  let snapshot;
  try {
    snapshot = await build(p);
    save(await snapshot.exportGLB($("anim").checked, $("reel").checked), "glb");
    dialog.close();
  } catch (e) {
    alert("Export failed: " + e.message);
  } finally {
    snapshot?.dispose();
    b.disabled = false;
  }
};
async function start() {
  const core = initialize();
  for (const b of document.querySelectorAll("button,input,select"))
    b.disabled = true;
  // SwiftShader can lose the WebGPU device while compiling the portrait.
  // Choose WebGL before either backend claims the canvas.
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  if (
    adapter &&
    !adapter.info?.isFallbackAdapter &&
    adapter.info?.architecture !== "swiftshader"
  ) {
    try {
      const { WebGPURenderer } = await import("three/webgpu");
      renderer = new WebGPURenderer({ alpha: true, antialias: true });
      await renderer.init();
      await setupOptics();
      await setupWrinkles();
    } catch {
      renderer = null;
    }
  }
  renderer ??= new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  $("gpu").textContent = renderer.backend?.isWebGPUBackend
    ? "WebGPU"
    : "WebGL 2";
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  stage.prepend(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 0.14;
  controls.maxDistance = 8;
  controls.addEventListener("change", () => (dirty = true));
  resize();
  new ResizeObserver(resize).observe(stage);
  build = await core;
  const preset = new URLSearchParams(location.search).get("preset");
  if (
    [
      "portrait",
      "braid",
      "natural",
      "eyes",
      "mouth",
      "expression",
      "backlight",
      "beard",
      "flex",
      "cinema",
      "swept",
    ].includes(preset)
  ) {
    const response = await fetch("./" + preset + ".json");
    if (!response.ok) throw new Error("Cannot load preset");
    p = { ...base, ...(await response.json()) };
    history = [p];
    if (preset === "flex" || preset === "cinema") {
      view = "flexView";
      tab = "Pose";
      clock = 2;
      scrubbing = true;
    }
    fields();
  }
  if (
    preset === "eyes" ||
    new URLSearchParams(location.search).get("view") === "eyes"
  )
    view = "eyes";
  else if (
    preset === "mouth" ||
    new URLSearchParams(location.search).get("view") === "mouth"
  )
    view = "lipsView";
  else if (preset === "braid") view = "rear";
  if (new URLSearchParams(location.search).get("view") === "hand")
    view = "handView";
  if (
    preset === "swept" ||
    new URLSearchParams(location.search).get("view") === "hair"
  ) {
    tab = "Look";
    view = "hairView";
    fields();
    const button = $("hairView");
    if (button)
      $("fields").scrollTop =
        button.parentElement.offsetTop - $("fields").offsetTop;
  }
  await update(true);
  for (const b of document.querySelectorAll("button,input,select"))
    b.disabled = false;
  sync();
  loop();
}
start().catch((e) => {
  console.error(e);
  $("status").textContent = "Studio failed to load. " + e.message;
});

// A seed reproduces the same exploration around a saved character.
const gallery = $("gallery");
let batch = 0;
function variants(source, seed) {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return [0, 45, 95, 0, 45, 95].map((style, i) => {
    const next = { ...source, style };
    if (i >= 3)
      for (const k of [
        "width",
        "length",
        "jaw",
        "nose",
        "mouth",
        "lips",
        "cheek",
        "eyes",
        "full",
        "square",
        "brow",
        "bridge",
      ]) {
        next[k] = Math.max(
          -100,
          Math.min(100, Math.round(source[k] + (random() - 0.5) * 140)),
        );
      }
    return next;
  });
}
async function explore() {
  const ticket = ++batch;
  const cards = $("variants");
  cards.replaceChildren();
  const candidates = variants(p, Number($("seed").value));
  const buttons = candidates.map((candidate, i) => {
    const b = document.createElement("button");
    b.disabled = true;
    b.innerHTML =
      "<span>Rendering…</span><strong>" +
      (i < 3 ? "Original" : "Variation " + (i - 2)) +
      " · " +
      candidate.style +
      "%</strong>";
    b.onclick = () => {
      gallery.close();
      choose(candidate);
      setView("face");
    };
    cards.append(b);
    return b;
  });
  const camera2 = camera.clone();
  for (const [i, candidate] of candidates.entries()) {
    const model = await build(candidate);
    if (ticket !== batch || !gallery.open) {
      model.dispose();
      return;
    }
    model.pose(candidate);
    const eye = model.rig["eye.L"].origin;
    const focus = new T.Vector3(0, eye.y - 0.035, eye.z * 0.6);
    camera2.position
      .copy(focus)
      .add(
        new T.Vector3(0.26, 0.018, 0.85).multiplyScalar(
          Math.max(1, 1 / camera.aspect),
        ),
      );
    camera2.lookAt(focus);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 300;
    const surface = renderer.domElement;
    const side = Math.min(surface.height, surface.width);
    const visible = helper.visible;
    try {
      current.group.visible = helper.visible = false;
      scene.add(model.group);
      model.setLighting(key, rim, camera2);
      renderer.render(scene, camera2);
      canvas
        .getContext("2d")
        .drawImage(
          surface,
          (surface.width - side) / 2,
          (surface.height - side) / 2,
          side,
          side,
          0,
          0,
          300,
          300,
        );
      buttons[i].firstChild.replaceWith(canvas);
      buttons[i].disabled = false;
    } finally {
      scene.remove(model.group);
      model.dispose();
      current.group.visible = true;
      helper.visible = visible;
      dirty = true;
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}
$("explore").onclick = () => {
  gallery.showModal();
  explore();
};
$("exitGallery").onclick = () => gallery.close();
$("make").onclick = () => {
  if ($("seed").reportValidity()) explore();
};
gallery.onclose = () => {
  batch++;
  dirty = true;
};
