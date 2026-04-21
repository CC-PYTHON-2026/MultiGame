import * as THREE from "three";
import { io } from "socket.io-client";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// --- scene setup ---
const scene = new THREE.Scene();

// 1. Brighter Sky & Fog
const skyColor = 0x3b4d61; // Brighter twilight blue
scene.background = new THREE.Color(skyColor);
scene.fog = new THREE.Fog(skyColor, 30, 120); // Pushed fog further back

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// --- CAMERA CONTROLS ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI / 2 - 0.01; 
controls.minDistance = 3;  
controls.maxDistance = 25; 
controls.enablePan = false; 

// --- lighting ---
// 2. Brighter Ambient Light (lights up the shadows)
scene.add(new THREE.AmbientLight(0x707090, 1.5)); 

// 3. Brighter Directional Light (Moon/Sun)
const moon = new THREE.DirectionalLight(0xfff0dd, 1.2); 
moon.position.set(25, 50, 25);
moon.castShadow = true;
moon.shadow.mapSize.width = 2048; 
moon.shadow.mapSize.height = 2048;
moon.shadow.camera.near = 0.5;
moon.shadow.camera.far = 150;
moon.shadow.camera.left = -50;
moon.shadow.camera.right = 50;
moon.shadow.camera.top = 50;
moon.shadow.camera.bottom = -50;
scene.add(moon);

// --- environment & collision ---
const colliders = []; 
const coins = []; 

const GROUND_SIZE = 120;
const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE),
    new THREE.MeshToonMaterial({ color: 0x2b3a32 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function createSolidBox(w, h, d, x, y, z, color) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshToonMaterial({ color: color })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    mesh.updateMatrixWorld();
    const box = new THREE.Box3().setFromObject(mesh);
    colliders.push(box);
}

function createCoin(x, y, z) {
    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.8, roughness: 0.2 })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.x = Math.PI / 2;
    scene.add(mesh);
    coins.push(mesh);
}

function createStreetLight(x, z) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6), new THREE.MeshToonMaterial({ color: 0x222222 }));
    pole.position.set(x, 3, z);
    pole.castShadow = true;
    scene.add(pole);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.4), new THREE.MeshBasicMaterial({ color: 0xffffee }));
    bulb.position.set(x, 6, z);
    scene.add(bulb);

    const light = new THREE.PointLight(0xffdd88, 1.2, 25);
    light.position.set(x, 5.5, z);
    scene.add(light);
}

// --- PROCEDURAL CITY GENERATOR ---
const buildingColors = [0x3a506b, 0x5bc0be, 0xff9f1c, 0xe71d36, 0x999999, 0x6a0572, 0x415a77];

function generateCity() {
    const spacing = 14; 
    const cityLimit = 45; 
    
    for (let x = -cityLimit; x <= cityLimit; x += spacing) {
        for (let z = -cityLimit; z <= cityLimit; z += spacing) {
            
            if (Math.abs(x) < 15 && Math.abs(z) < 15) continue;

            const bWidth = 6 + Math.random() * 4;
            const bDepth = 6 + Math.random() * 4;
            const bHeight = 8 + Math.random() * 25; 
            const color = buildingColors[Math.floor(Math.random() * buildingColors.length)];

            createSolidBox(bWidth, bHeight, bDepth, x, bHeight / 2, z, color);

            let numSteps = Math.floor(bHeight / 2.5); 
            for (let i = 1; i < numSteps; i++) {
                let stepY = i * 2.5;
                let side = i % 4; 
                let sx = x, sz = z;
                let sw = 2, sd = 2; 

                if (side === 0) { sx = x + bWidth/2; sz = z + bDepth/4; } 
                if (side === 1) { sz = z + bDepth/2; sx = x - bWidth/4; } 
                if (side === 2) { sx = x - bWidth/2; sz = z - bDepth/4; } 
                if (side === 3) { sz = z - bDepth/2; sx = x + bWidth/4; } 

                createSolidBox(sw, 0.5, sd, sx, stepY, sz, 0xdddddd); 
            }
            createCoin(x, bHeight + 1, z);
        }
    }

    // 4. Procedurally Generate Streetlights across the main grid
    // This creates a nice lattice of lights without crashing WebGL
    for (let pos = -40; pos <= 40; pos += 20) {
        // Only place them if they aren't right in the middle spawn point
        if (Math.abs(pos) > 10) {
            createStreetLight(pos, -7);
            createStreetLight(pos, 7);
            createStreetLight(-7, pos);
            createStreetLight(7, pos);
        }
    }
}

generateCity();

// --- player character generator ---
function createHuman(color) {
    const group = new THREE.Group();
    const mat = new THREE.MeshToonMaterial({ color: color || 0xffffff });
    
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat);
    head.position.y = 1.35; head.castShadow = true;
    
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.4), mat);
    torso.position.y = 0.75; torso.castShadow = true;
    
    const createLimb = (x, y, z) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, y, z);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), mat);
        mesh.position.y = -0.3; 
        mesh.castShadow = true;
        pivot.add(mesh);
        return pivot;
    };

    const armL = createLimb(-0.4, 1.0, 0);
    const armR = createLimb(0.4, 1.0, 0);
    const legL = createLimb(-0.15, 0.4, 0);
    const legR = createLimb(0.15, 0.4, 0);

    group.add(head, torso, armL, armR, legL, legR);
    group.userData = { armL, armR, legL, legR, animTime: 0, lastPos: new THREE.Vector3() };
    return group;
}

// --- player state ---
let myId = null;
let spawned = false;
const playersGroup = {}; 

// --- socket ---
const socket = io();

socket.on("connect", () => {
    myId = socket.id;
});

socket.on("players", (players) => {
    if (!myId) myId = socket.id;
    
    for (const [id, p] of Object.entries(players)) {
        if (!playersGroup[id]) {
            const human = createHuman(p.color);
            scene.add(human);
            playersGroup[id] = human;
        }
        
        const human = playersGroup[id];
        
        if (id === myId) {
            if (!spawned) {
                human.position.set(p.x, p.y, p.z);
                spawned = true;
            }
        } else {
            human.position.lerp(new THREE.Vector3(p.x, p.y, p.z), 0.15);
        }
    }
    
    for (const id of Object.keys(playersGroup)) {
        if (!players[id]) {
            scene.remove(playersGroup[id]);
            delete playersGroup[id];
        }
    }
});

let dirty = false;
setInterval(() => {
    if (dirty && myId && playersGroup[myId]) {
        const p = playersGroup[myId].position;
        socket.emit("move", { x: p.x, y: p.y, z: p.z });
        dirty = false;
    }
}, 50);

// --- input ---
const keys = {};
window.addEventListener("keydown", e => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
});
window.addEventListener("keyup", e => keys[e.code] = false);

// --- movement & physics ---
const SPEED = 0.18; 
const BOUNDS = 58;  
let velocityY = 0;
const GRAVITY = -0.015;
const JUMP_FORCE = 0.45; 
let isGrounded = false;

function getPlayerBox(px, py, pz) {
    return new THREE.Box3(
        new THREE.Vector3(px - 0.3, py, pz - 0.3),
        new THREE.Vector3(px + 0.3, py + 1.5, pz + 0.3)
    );
}

function getIntersectingCollider(box) {
    for (let c of colliders) {
        if (box.intersectsBox(c)) return c;
    }
    return null;
}

function movePlayer() {
    if (!myId || !playersGroup[myId] || !spawned) return;

    const me = playersGroup[myId].position;
    let moved = false;

    const angle = controls.getAzimuthalAngle();
    let moveZ = 0;
    let moveX = 0;

    if (keys["KeyW"] || keys["ArrowUp"])    moveZ -= SPEED;
    if (keys["KeyS"] || keys["ArrowDown"])  moveZ += SPEED;
    if (keys["KeyA"] || keys["ArrowLeft"])  moveX -= SPEED;
    if (keys["KeyD"] || keys["ArrowRight"]) moveX += SPEED;

    let nextX = me.x + (moveX * Math.cos(angle) + moveZ * Math.sin(angle));
    let nextZ = me.z + (moveZ * Math.cos(angle) - moveX * Math.sin(angle));

    if (nextX !== me.x) {
        if (!getIntersectingCollider(getPlayerBox(nextX, me.y, me.z))) { me.x = nextX; moved = true; }
    }
    
    if (nextZ !== me.z) {
        if (!getIntersectingCollider(getPlayerBox(me.x, me.y, nextZ))) { me.z = nextZ; moved = true; }
    }

    if (keys["Space"] && isGrounded) {
        velocityY = JUMP_FORCE;
        isGrounded = false;
    }

    me.y += velocityY;
    velocityY += GRAVITY;

    const hitCollider = getIntersectingCollider(getPlayerBox(me.x, me.y, me.z));

    if (hitCollider) {
        if (velocityY < 0) { 
            me.y = hitCollider.max.y;
            velocityY = 0;
            isGrounded = true;
        } else if (velocityY > 0) { 
            me.y = hitCollider.min.y - 1.5;
            velocityY = 0;
        }
    } else {
        isGrounded = false;
    }

    if (me.y <= 0) {
        me.y = 0;
        velocityY = 0;
        isGrounded = true;
    }

    me.x = Math.max(-BOUNDS, Math.min(BOUNDS, me.x));
    me.z = Math.max(-BOUNDS, Math.min(BOUNDS, me.z));

    if (moved || !isGrounded) dirty = true;

    if (moveX !== 0 || moveZ !== 0) {
        playersGroup[myId].rotation.y = Math.atan2(moveX * Math.cos(angle) + moveZ * Math.sin(angle), moveZ * Math.cos(angle) - moveX * Math.sin(angle));
    }
}

function updateEnvironment() {
    if (!myId || !playersGroup[myId] || !spawned) return;

    const mePos = playersGroup[myId].position;
    for (let i = coins.length - 1; i >= 0; i--) {
        let coin = coins[i];
        coin.rotation.z += 0.05;

        const checkPos = mePos.clone();
        checkPos.y += 0.75; 
        
        if (checkPos.distanceTo(coin.position) < 1.5) { 
            scene.remove(coin);
            coins.splice(i, 1);
        }
    }

    for (const [id, human] of Object.entries(playersGroup)) {
        const dist = human.position.distanceTo(human.userData.lastPos);
        
        if (dist > 0.02) {
            human.userData.animTime += 0.6; 
            const swing = Math.sin(human.userData.animTime) * 0.8;
            
            human.userData.armL.rotation.x = swing;
            human.userData.armR.rotation.x = -swing;
            human.userData.legL.rotation.x = -swing;
            human.userData.legR.rotation.x = swing;

            if (id !== myId) {
                const dx = human.position.x - human.userData.lastPos.x;
                const dz = human.position.z - human.userData.lastPos.z;
                human.rotation.y = Math.atan2(dx, dz);
            }
        } else {
            human.userData.armL.rotation.x = 0;
            human.userData.armR.rotation.x = 0;
            human.userData.legL.rotation.x = 0;
            human.userData.legR.rotation.x = 0;
        }
        human.userData.lastPos.copy(human.position);
    }
}

const lastCamTarget = new THREE.Vector3();
let cameraInitialized = false;

function followCamera() {
    if (!myId || !playersGroup[myId]) return;
    
    const pos = playersGroup[myId].position.clone();
    pos.y += 1; 

    if (!cameraInitialized) {
        camera.position.set(pos.x, pos.y + 4, pos.z + 10);
        controls.target.copy(pos);
        lastCamTarget.copy(pos);
        cameraInitialized = true;
    } else {
        const delta = new THREE.Vector3().subVectors(pos, lastCamTarget);
        camera.position.add(delta);
        controls.target.copy(pos);
        lastCamTarget.copy(pos);
    }
    
    controls.update();
}

window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
    requestAnimationFrame(animate);
    movePlayer();
    updateEnvironment();
    followCamera();
    renderer.render(scene, camera);
}
animate();