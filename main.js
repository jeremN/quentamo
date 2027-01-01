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
  ScanFace,
  PersonStanding,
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
  ScanFace,
  PersonStanding,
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
const base = {
  name: "Silas",
  frame: 100,
  age: 28,
  style: 64,
  form: 4,
  muscle: 40,
  mass: 0,
  jaw: 20,
  chin: 0,
  nose: 0,
  bridge: 12,
  mouth: 0,
  lips: 0,
  eyes: 5,
  cheek: 14,
  full: 0,
  width: 0,
  length: 0,
  square: 26,
  brow: -20,
  shoulder: 15,
  height: 182,
  skin: 1,
  hair: "short04",
  brows: "eyebrow001",
  hairTint: "#ecd3be",
  iris: "green",
  tone: "#ffe6d4",
  outfit: "male_casualsuit05",
  fabric: "#ffffff",
  nod: 5,
  turn: 0,
  tilt: 0,
  arms: 24,
  bend: 8,
  twist: 0,
};
const presets = [
  base,
  {
    ...base,
    name: "Mira",
    frame: 0,
    age: 10,
    style: 44,
    form: -36,
    skin: 0,
    height: 169,
    hair: "bob01",
    brows: "eyebrow005",
    iris: "deepblue",
    outfit: "male_casualsuit01",
    jaw: -23,
    square: -25,
    lips: 25,
    muscle: 5,
  },
  {
    ...base,
    name: "Idris",
    skin: 3,
    form: 87,
    hair: "afro01",
    style: 12,
    hairTint: "#958379",
    tone: "#ffffff",
    age: 15,
    iris: "brown",
    outfit: "male_elegantsuit01",
    height: 188,
  },
  {
    ...base,
    name: "Ren",
    skin: 4,
    form: -84,
    hair: "ponytail01",
    frame: 0,
    age: 12,
    style: 26,
    jaw: -20,
    height: 172,
    hairTint: "#70656a",
    iris: "brown",
    outfit: "male_casualsuit06",
  },
  {
    ...base,
    name: "Viktor",
    skin: 5,
    age: 70,
    form: 0,
    hair: "short02",
    style: 76,
    full: -15,
    iris: "grey",
    outfit: "male_elegantsuit01",
    height: 178,
  },
];
const panels = {
  Face: [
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
  ],
  Body: [
    [
      "Proportions",
      ["frame", "Build", 0, 100, "Feminine", "Masculine"],
      ["height", "Height · cm", 150, 205],
      ["age", "Maturity", 0, 100],
      ["mass", "Body mass", -70, 75],
      ["muscle", "Muscle", 0, 85],
      ["shoulder", "Torso taper", -75, 75],
    ],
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
      [
        "iris",
        "Iris",
        { green: "Green", brown: "Brown", deepblue: "Blue", grey: "Grey" },
      ],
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
  Pose: [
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
    ],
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
    if (k === "Body" || k === "Face") setView(k.toLowerCase());
  };
  $("tabs").append(b);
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
    for (const [k, label, min = -100, max = 100, left, right] of rows) {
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
          k +
          '">' +
          label +
          '</label><output></output></div><input id="' +
          k +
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
        if (tab === "Pose") dirty = true;
        else update(k === "height");
      };
      input.onchange = commit;
    }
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
scene.add(key, fill, rim, sky);
key.position.set(-4, 3, 3);
fill.position.set(4, 1, 1);
rim.position.set(2, 2, -3);
$("light").onclick = () => {
  lighting = (lighting + 1) % 3;
  key.position.x = lighting === 1 ? 4 : -4;
  key.color.set(["#fff0dd", "#ffb788", "#b9ceff"][lighting]);
  rim.color.set(["#ffe3c8", "#6aaaff", "#ff869b"][lighting]);
  sky.intensity = lighting === 0 ? 0.95 : 0.65;
  dirty = true;
};
function setView(v) {
  view = v;
  for (const k of ["face", "body"]) $(k).classList.toggle("active", k === v);
  if (!current) return;
  const target = current.rig["eye.L"].origin;
  const portrait = v === "face",
    h = p.height / 100;
  controls.target.set(
    0,
    portrait ? target.y - 0.044 : h * 0.5,
    portrait ? target.z * 0.6 : 0,
  );
  const d = portrait ? 0.975 : (4.65 * h) / 1.82;
  camera.position
    .copy(controls.target)
    .add(
      new T.Vector3(portrait ? 0.44 : 0.16, 0.04, 1)
        .normalize()
        .multiplyScalar(
          d * Math.max(1, (portrait ? 0.72 : 0.69) / camera.aspect),
        ),
    );
  controls.update();
  dirty = true;
}
for (const v of ["face", "body"]) $(v).onclick = () => setView(v);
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
$("play").onclick = () => {
  playing = !playing;
  $("play").classList.toggle("active", playing);
  $("play").innerHTML =
    '<i data-lucide="' + (playing ? "Pause" : "Play") + '"></i> Idle';
  drawIcons();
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
  current.pose(p, playing ? performance.now() / 1000 : 0);
  helper.visible = bones;
  current.group.children
    .filter((x) => x.isMesh)
    .forEach((m) => {
      m.material.wireframe = wire;
    });
  renderer.render(scene, camera);
  dirty = false;
}
function loop() {
  if (playing || dirty) render();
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
  helper = new T.SkeletonHelper(current.group);
  helper.material.depthTest = false;
  helper.renderOrder = 10;
  scene.add(current.group, helper);
  if (reset) setView(view);
  $("status").hidden = true;
  render();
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
    const next = JSON.parse(await e.target.files[0].text());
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
const dialog = document.querySelector("dialog");
$("export").onclick = () => dialog.showModal();
$("cancel").onclick = () => dialog.close();
$("download").onclick = async () => {
  const b = $("download");
  b.disabled = true;
  let snapshot;
  try {
    snapshot = await build(p);
    save(await snapshot.exportGLB($("anim").checked), "glb");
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
  if (navigator.gpu && (await navigator.gpu.requestAdapter())) {
    try {
      const { WebGPURenderer } = await import("three/webgpu");
      renderer = new WebGPURenderer({ alpha: true, antialias: true });
      await renderer.init();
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
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  stage.prepend(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 0.32;
  controls.maxDistance = 8;
  controls.addEventListener("change", () => (dirty = true));
  resize();
  new ResizeObserver(resize).observe(stage);
  build = await core;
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
